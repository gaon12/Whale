import { expect, test } from '@playwright/test';
import { renderSkin, runtime, skinStyles } from './helpers.mjs';

const setup = async (page) => {
	await page.clock.install();
	await page.setContent(`<body class="Whale"><main class="content-wrapper">
		<aside class="whale-sidebar"><div class="live-recent" data-refresh-interval="60000">
			<button role="tab" aria-controls="articles">문서</button>
			<button role="tab" aria-controls="talk">토론</button>
			<div id="articles" class="live-recent-feed" data-namespaces="0">
				<div class="live-recent-progress"><span class="live-recent-progress-bar"></span></div>
				<ul class="live-recent-list"></ul>
			</div>
			<div id="talk" class="live-recent-feed" data-namespaces="1" hidden>
				<div class="live-recent-progress"><span class="live-recent-progress-bar"></span></div>
				<ul class="live-recent-list"></ul>
			</div>
		</div></aside></main></body>`);
	await page.addStyleTag({ content: await skinStyles() });
	await runtime(page);
	await page.evaluate(() => {
		window.requests = [];
		window.whale.getApi = async () => ({
			get: async (params) => {
				window.requests.push(params);
				if (window.failRequest) throw new Error('offline');
				if (window.slowRequest)
					await new Promise((resolve) => {
						window.resolveRequest = resolve;
					});
				return {
					query: {
						recentchanges: window.emptyResult
							? []
							: [
									{
										title: '유지되어야 할 문서',
										timestamp: new Date().toISOString(),
										type: 'edit',
									},
								],
					},
				};
			},
		});
	});
	await page.addScriptTag({ path: 'js/live-recent.js' });
	await expect(page.locator('#articles .recent-item-title')).toHaveText(
		'유지되어야 할 문서',
	);
};

for (const reducedMotion of ['no-preference', 'reduce']) {
	test(`polling uses elapsed time with ${reducedMotion} motion`, async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion });
		await setup(page);
		await page.clock.runFor(3000);
		await expect
			.poll(() => page.evaluate(() => window.requests.length))
			.toBe(1);
		// Even an animation event fired by CSS must have no network side effect.
		await page
			.locator('#articles .live-recent-progress-bar')
			.dispatchEvent('animationend');
		await expect
			.poll(() => page.evaluate(() => window.requests.length))
			.toBe(1);
		await page.clock.runFor(60000);
		await expect
			.poll(() => page.evaluate(() => window.requests.length))
			.toBe(2);
	});
}

test('failed refresh preserves data, backs off and allows an explicit retry', async ({
	page,
}) => {
	await setup(page);
	await page.evaluate(() => {
		window.failRequest = true;
	});
	await page.clock.runFor(61000);
	await expect(page.locator('#articles .live-recent-status')).toBeVisible();
	await expect(page.locator('#articles .recent-item-title')).toHaveText(
		'유지되어야 할 문서',
	);
	await expect(page.locator('#articles')).not.toContainText(
		'표시할 내용이 없습니다',
	);
	await page.clock.runFor(60000);
	await expect.poll(() => page.evaluate(() => window.requests.length)).toBe(2);
	await page.evaluate(() => {
		window.failRequest = false;
		window.slowRequest = true;
	});
	const retry = page.getByRole('button', { name: '다시 시도' });
	await retry.click();
	await expect(retry).toBeDisabled();
	await expect(page.locator('#articles .live-recent-status span')).toHaveText(
		'불러오는 중…',
	);
	await expect(page.locator('#articles .live-recent-list')).toHaveAttribute(
		'aria-busy',
		'true',
	);
	await expect(page.locator('#articles .recent-item-title')).toBeVisible();
	await page.evaluate(() => window.resolveRequest());
	await page.clock.runFor(500);
	await expect(page.locator('#articles .live-recent-status')).toBeHidden();
	await expect.poll(() => page.evaluate(() => window.requests.length)).toBe(3);
});

test('switching tabs during a slow request keeps one request and one timer', async ({
	page,
}) => {
	await setup(page);
	await page.evaluate(() => {
		window.slowRequest = true;
	});
	await page.getByRole('tab', { name: '토론' }).click();
	await page.getByRole('tab', { name: '문서' }).click();
	await page.getByRole('tab', { name: '토론' }).click();
	await expect.poll(() => page.evaluate(() => window.requests.length)).toBe(2);
	await page.evaluate(() => {
		window.slowRequest = false;
		window.resolveRequest();
	});
	await expect(page.locator('#talk .recent-item-title')).toHaveText(
		'유지되어야 할 문서',
	);
	await page.clock.runFor(61000);
	await expect.poll(() => page.evaluate(() => window.requests.length)).toBe(3);
});

test('a truly empty response has a different state from an initial failure', async ({
	page,
}) => {
	await setup(page);
	await page.evaluate(() => {
		window.failRequest = true;
	});
	await page.getByRole('tab', { name: '토론' }).click();
	await expect(page.locator('#talk .live-recent-status')).toBeVisible();
	await expect(page.locator('#talk')).not.toContainText(
		'표시할 내용이 없습니다',
	);
	const retry = page.getByRole('button', { name: '다시 시도' });
	await retry.click();
	await expect(page.locator('#talk .live-recent-empty')).toHaveCount(3);
	await page.clock.runFor(500);
	await expect(retry).toBeEnabled();
	await expect(page.locator('#talk .live-recent-status')).toContainText(
		'불러오지 못했습니다',
	);
	await page.evaluate(() => {
		window.failRequest = false;
		window.emptyResult = true;
	});
	await page.getByRole('button', { name: '다시 시도' }).click();
	await expect(page.locator('#talk .live-recent-no-data')).toHaveText(
		'표시할 내용이 없습니다',
	);
	await expect(page.locator('#talk .live-recent-status')).toBeHidden();
});

for (const count of [0, 1, 10]) {
	test(`reserved feed space stays stable for ${count} results`, async ({
		page,
	}) => {
		const markup = await renderSkin({
			'has-whale-sidebar': true,
			'data-whale-live-recent': {
				'has-live-recent': true,
				classes: 'live-recent live-recent-fixed-height',
				mode: 'desktop',
				limit: 10,
				'refresh-ms': 60000,
				style: '--whale-live-recent-limit: 10;',
				feeds: [
					{
						'panel-id': 'stable-feed',
						'list-id': 'stable-list',
						namespaces: '0',
						heading: 'Recent changes',
					},
				],
			},
		});
		await page.setContent(`<body class="Whale">${markup}</body>`);
		await page.addStyleTag({ content: await skinStyles() });
		const feed = page.locator('#stable-feed');
		const before = (await feed.boundingBox()).height;
		await runtime(page);
		await page.evaluate(() => {
			window.whale.getApi = async () => ({
				get: () =>
					new Promise((resolve) => {
						window.finishFeed = resolve;
					}),
			});
		});
		await page.addScriptTag({ path: 'js/live-recent.js' });
		await expect(
			page.locator('#stable-list .live-recent-empty').first(),
		).toBeVisible();
		expect(Math.abs((await feed.boundingBox()).height - before)).toBeLessThan(
			1,
		);
		await page.evaluate(
			(count) =>
				window.finishFeed({
					query: {
						recentchanges: Array.from({ length: count }, (_, i) => ({
							title: `Article ${i}`,
							timestamp: new Date().toISOString(),
							type: 'edit',
						})),
					},
				}),
			count,
		);
		await expect(page.locator('#stable-list')).toHaveAttribute(
			'aria-busy',
			'false',
		);
		expect(Math.abs((await feed.boundingBox()).height - before)).toBeLessThan(
			1,
		);
	});
}
