import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const blockedScript = async (page, { source, src } = {}) => {
	await page.evaluate(
		({ source, src }) => {
			const script = document.createElement('script');
			script.type = 'text/rocketscript';
			if (src) script.src = src;
			if (source) script.textContent = source;
			document.head.append(script);
		},
		{ source, src },
	);
};

test('slow or failed modules cannot replace an existing runtime or callback queue', async ({
	page,
}) => {
	await page.clock.install();
	await page.setContent('<main>본문</main>');
	await page.evaluate(() => {
		window.originalRuntime = window.mw = {
			loader: { getState: () => 'loading' },
		};
		window.mediaWiki = window.mw;
		window.originalQueue = window.RLQ = [() => {}];
	});
	await blockedScript(page, {
		source: 'window.RLCONF = {}; window.replayed = true;',
	});
	await page.addScriptTag({ path: 'js/recovery.js' });
	await page.clock.runFor(7000);
	await expect
		.poll(() =>
			page.evaluate(
				() =>
					window.mw === window.originalRuntime &&
					window.RLQ === window.originalQueue &&
					!window.replayed,
			),
		)
		.toBe(true);
});

test('ordinary scripts are not replayed merely because startup is slow', async ({
	page,
}) => {
	await page.clock.install();
	await page.setContent(
		'<script>window.RLCONF = {}; window.executions = 1;</script><main>본문</main>',
	);
	await page.addScriptTag({ path: 'js/recovery.js' });
	await page.clock.runFor(7000);
	await expect.poll(() => page.evaluate(() => window.executions)).toBe(1);
	await expect(page.locator('html')).not.toHaveAttribute(
		'data-whale-resource-loader-recovery',
	);
});

test('blocked startup is recovered once while preserving queued callbacks', async ({
	page,
}) => {
	await page.clock.install();
	await page.route('http://whale.test/**', async (route) => {
		if (route.request().url().includes('load.php')) {
			await route.fulfill({
				contentType: 'text/javascript',
				body: `window.startups = (window.startups || 0) + 1;
				window.mw = { loader: { using: async (modules) => { window.requestedModules = modules; } } };
				window.mediaWiki = window.mw;
				window.RLQ.forEach(callback => callback());`,
			});
		} else {
			await route.fulfill({
				body: '<main>본문</main>',
				contentType: 'text/html',
			});
		}
	});
	await page.goto('http://whale.test/');
	await page.evaluate(() => {
		window.RLQ = [
			() => {
				window.callbackRuns = (window.callbackRuns || 0) + 1;
			},
		];
	});
	await blockedScript(page, { source: 'window.RLCONF = {};' });
	await blockedScript(page, {
		src: 'http://whale.test/load.php?modules=startup&only=scripts',
	});
	await page.addScriptTag({ path: 'js/recovery.js' });
	await page.clock.runFor(3500);
	await expect(page.locator('html')).toHaveAttribute(
		'data-whale-resource-loader-recovery',
		'complete',
	);
	await page.clock.runFor(7000);
	await expect
		.poll(() =>
			page.evaluate(() => ({
				startups: window.startups,
				callbacks: window.callbackRuns,
				modules: window.requestedModules,
			})),
		)
		.toEqual({ startups: 1, callbacks: 1, modules: ['skins.whale.layoutjs'] });
});

test('a startup that finishes during a recovery fetch keeps ownership', async ({
	page,
}) => {
	await page.clock.install();
	await page.route('http://whale.test/**', async (route) => {
		if (route.request().url().includes('load.php')) {
			await page.evaluate(() => {
				window.originalRuntime = window.mw = { loader: {} };
			});
			await route.fulfill({
				body: 'window.mw = {}; window.replayed = true;',
				contentType: 'text/javascript',
			});
		} else
			await route.fulfill({
				body: '<main>본문</main>',
				contentType: 'text/html',
			});
	});
	await page.goto('http://whale.test/');
	await blockedScript(page, {
		src: 'http://whale.test/load.php?modules=startup&only=scripts',
	});
	await page.addScriptTag({ path: 'js/recovery.js' });
	await page.clock.runFor(3500);
	await expect(page.locator('html')).toHaveAttribute(
		'data-whale-resource-loader-recovery',
		'runtime-started',
	);
	await expect
		.poll(() =>
			page.evaluate(
				() => window.mw === window.originalRuntime && !window.replayed,
			),
		)
		.toBe(true);
});

test('untrusted origins, other paths, and non-script requests are never replayed', async ({
	page,
}) => {
	await page.clock.install();
	const requests = [];
	await page.route('**/*', async (route) => {
		requests.push(route.request().url());
		await route.fulfill({
			contentType: 'text/html',
			body: '<main>Article</main>',
		});
	});
	await page.goto('http://whale.test/');
	for (const src of [
		'https://untrusted.example/load.php?modules=startup&only=scripts',
		'http://whale.test/other/load.php?modules=startup&only=scripts',
		'http://whale.test/load.php?modules=startup&only=styles',
		'http://whale.test/load.php?only=scripts',
		'data:text/javascript,window.untrustedRecovery=true;//load.php?modules=startup&only=scripts',
	]) {
		await blockedScript(page, { src });
	}
	await page.addScriptTag({ path: 'js/recovery.js' });
	await page.clock.runFor(7000);
	expect(requests).toEqual(['http://whale.test/']);
	expect(await page.evaluate(() => window.untrustedRecovery)).toBeUndefined();
	await expect(page.locator('html')).not.toHaveAttribute(
		'data-whale-resource-loader-recovery',
	);
});

test('ResourceLoader redirects fail without fetching or evaluating their destination', async ({
	page,
}) => {
	await page.clock.install();
	let redirectedRequests = 0;
	await page.route('http://whale.test/**', async (route) => {
		if (route.request().url().includes('/load.php?')) {
			await route.fulfill({
				status: 302,
				headers: { location: 'https://untrusted.example/payload.js' },
			});
		} else {
			await route.fulfill({ body: '<main>Article</main>' });
		}
	});
	await page.route('https://untrusted.example/**', async (route) => {
		redirectedRequests++;
		await route.fulfill({ body: 'window.untrustedRecovery = true;' });
	});
	await page.goto('http://whale.test/');
	await blockedScript(page, {
		src: 'http://whale.test/load.php?modules=startup&only=scripts',
	});
	await page.addScriptTag({ path: 'js/recovery.js' });
	await page.clock.runFor(3500);
	await expect(page.locator('html')).toHaveAttribute(
		'data-whale-resource-loader-recovery',
		'failed',
	);
	expect(redirectedRequests).toBe(0);
	expect(await page.evaluate(() => window.untrustedRecovery)).toBeUndefined();
});

test('a configured CDN endpoint can recover startup', async ({ page }) => {
	await page.clock.install();
	await page.route('http://whale.test/**', async (route) => {
		await route.fulfill({ body: '<main>Article</main>' });
	});
	await page.route(
		'https://cdn.example/assets/loader.php?**',
		async (route) => {
			await route.fulfill({
				headers: { 'access-control-allow-origin': 'http://whale.test' },
				contentType: 'text/javascript',
				body: 'window.mw = { loader: { using: async () => {} } };',
			});
		},
	);
	await page.goto('http://whale.test/');
	await blockedScript(page, {
		src: 'https://cdn.example/assets/loader.php?modules=startup&only=scripts',
	});
	await page.evaluate(
		(source) => {
			const script = document.createElement('script');
			script.dataset.whaleLoadScript = 'https://cdn.example/assets/loader.php';
			script.textContent = source;
			document.head.append(script);
		},
		await readFile('js/recovery.js', 'utf8'),
	);
	await page.clock.runFor(3500);
	await expect(page.locator('html')).toHaveAttribute(
		'data-whale-resource-loader-recovery',
		'complete',
	);
});
