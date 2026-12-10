import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

const setup = async (
	page,
	{
		width = 1440,
		domains = ['allowed.test', '*.children.test'],
		enabled = true,
		warnInterwiki = false,
		warnWikiDomain = false,
		warnSubdomains = true,
	} = {},
) => {
	await page.setViewportSize({ width, height: 900 });
	const markup = await renderSkin({
		'html-title': 'External link example',
		'html-body-content':
			'<div id="mw-content-text"><a id="destination" href="https://external.test/a%20path">외부 링크</a></div>',
		'data-whale-external-link-warning': enabled
			? {
					enabled: true,
					'trusted-domains': JSON.stringify(domains),
					'trusted-origins': JSON.stringify(['https://origin.test:8443']),
					'warn-interwiki': JSON.stringify(warnInterwiki),
					'warn-wiki-domain': JSON.stringify(warnWikiDomain),
					'warn-subdomains': JSON.stringify(warnSubdomains),
					title: '외부 링크로 이동',
					description: '주소를 확인한 뒤 계속해 주세요.',
					'cancel-label': '취소',
					'continue-label': '계속 이동',
					'close-label': '닫기',
				}
			: false,
	});
	await page.context().route('**/*', (route) =>
		route.fulfill({
			contentType: 'text/html; charset=utf-8',
			body:
				route.request().url() === 'https://wiki.test/wiki/Example'
					? `<body class="Whale">${markup}</body>`
					: 'External destination',
		}),
	);
	await page.goto('https://wiki.test/wiki/Example');
	await page.addStyleTag({ content: await skinStyles() });
	await page.evaluate(() => {
		window.mw = {
			message: (key) => ({ text: () => key }),
			cookie: { set: () => {} },
		};
	});
	await page.addScriptTag({ path: 'js/common.js' });
	await page.addScriptTag({ path: 'js/layout.js' });
	await page.addScriptTag({ path: 'js/external-link-warning.js' });
};

for (const width of [320, 1440]) {
	test(`untrusted links require confirmation and cancel restores focus at ${width}px`, async ({
		page,
	}) => {
		await setup(page, { width });
		await page.locator('#destination').click();
		const modal = page.getByRole('dialog', { name: '외부 링크로 이동' });
		await expect(modal).toBeVisible();
		await expect(page).toHaveURL('https://wiki.test/wiki/Example');
		await expect(modal.locator('[data-whale-external-url]')).toHaveText(
			'https://external.test/a%20path',
		);
		await modal.getByRole('button', { name: '취소', exact: true }).click();
		await expect(modal).toBeHidden();
		await expect(page.locator('#destination')).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(modal).toBeVisible();
		await modal.getByRole('link', { name: '계속 이동' }).click();
		await expect(page).toHaveURL('https://external.test/a%20path');
	});
}

test('trusted hostnames, explicit subdomains and old origin rules navigate directly', async ({
	page,
}) => {
	for (const url of [
		'http://allowed.test:8080/path',
		'https://a.children.test/path',
		'https://origin.test:8443/path',
		'https://wiki.test/wiki/Internal',
	]) {
		await setup(page);
		await page.locator('#destination').evaluate((link, href) => {
			link.href = href;
		}, url);
		await page.locator('#destination').click();
		await expect(page).toHaveURL(url);
	}
});

test('lookalike hosts and malformed trust entries still require confirmation', async ({
	page,
}) => {
	await setup(page, {
		domains: [
			'allowed.test',
			'*.children.test',
			'https://bad.test',
			'bad.test/path',
			'*',
		],
	});
	for (const url of [
		'https://allowed.test.attacker.test',
		'https://notallowed.test',
		'https://children.test',
		'https://allowed.test@attacker.test',
		'https://bad.test',
	]) {
		await page.locator('#destination').evaluate((link, href) => {
			link.href = href;
		}, url);
		await page.locator('#destination').click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await expect(page).toHaveURL('https://wiki.test/wiki/Example');
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toBeHidden();
	}
});

test('a new-tab request opens the modal before creating a popup', async ({
	page,
}) => {
	await setup(page);
	let popups = 0;
	page.on('popup', () => {
		popups++;
	});
	await page.locator('#destination').click({ modifiers: ['Control'] });
	await expect(page.getByRole('dialog')).toBeVisible();
	expect(popups).toBe(0);
	const popupPromise = page.waitForEvent('popup');
	await page.getByRole('link', { name: '계속 이동' }).click();
	const popup = await popupPromise;
	await expect(popup).toHaveURL('https://external.test/a%20path');
	await popup.close();
});

test('disabled warnings keep ordinary external navigation', async ({
	page,
}) => {
	await setup(page, { enabled: false });
	await page.locator('#destination').click();
	await expect(page).toHaveURL('https://external.test/a%20path');
});

test('internal documents, interwiki and the wiki domain skip warnings by default', async ({
	page,
}) => {
	for (const [href, className, rel] of [
		['/wiki/Internal', '', 'mw:WikiLink'],
		['https://other-wiki.test/wiki/Page', 'extiw', 'mw:WikiLink/Interwiki'],
		['http://wiki.test:8080/external', 'external', 'mw:ExtLink'],
	]) {
		await setup(page);
		await page.locator('#destination').evaluate(
			(link, attributes) => {
				[link.href, link.className, link.rel] = attributes;
			},
			[href, className, rel],
		);
		await page.locator('#destination').click();
		await expect(page).toHaveURL(new URL(href, 'https://wiki.test').href);
	}
});

test('wiki subdomains warn by default and can be allowed in preferences', async ({
	page,
}) => {
	await setup(page);
	await page.locator('#destination').evaluate((link) => {
		link.href = 'https://child.wiki.test/page';
	});
	await page.locator('#destination').click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await setup(page, { warnSubdomains: false });
	await page.locator('#destination').evaluate((link) => {
		link.href = 'https://child.wiki.test/page';
	});
	await page.locator('#destination').click();
	await expect(page).toHaveURL('https://child.wiki.test/page');
});

test('interwiki and same-domain external warnings are optional, while internal documents stay exempt', async ({
	page,
}) => {
	for (const [href, className, rel] of [
		['https://other-wiki.test/wiki/Page', 'extiw', 'mw:WikiLink/Interwiki'],
		['https://wiki.test/external', 'external', 'mw:ExtLink'],
	]) {
		await setup(page, { warnInterwiki: true, warnWikiDomain: true });
		await page.locator('#destination').evaluate(
			(link, attributes) => {
				[link.href, link.className, link.rel] = attributes;
			},
			[href, className, rel],
		);
		await page.locator('#destination').click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await expect(page).toHaveURL('https://wiki.test/wiki/Example');
	}
	await setup(page, { warnInterwiki: true, warnWikiDomain: true });
	await page.locator('#destination').evaluate((link) => {
		link.href = '/wiki/Internal';
		link.rel = 'mw:WikiLink';
	});
	await page.locator('#destination').click();
	await expect(page).toHaveURL('https://wiki.test/wiki/Internal');
});

for (const width of [320, 1440]) {
	for (const [theme, scheme, dark] of [
		['', 'light', false],
		['whale-dark', 'light', true],
		['whale-auto-dark', 'light', false],
		['whale-auto-dark', 'dark', true],
	]) {
		test(`external warning colors and close focus work in ${theme || 'light'}/${scheme} at ${width}px`, async ({
			page,
		}) => {
			const errors = [];
			page.on('pageerror', (error) => errors.push(error.message));
			await page.emulateMedia({ colorScheme: scheme });
			await setup(page, { width });
			if (theme)
				await page
					.locator('body')
					.evaluate((body, name) => body.classList.add(name), theme);
			await page.locator('#destination').click();
			const modal = page.getByRole('dialog', { name: '외부 링크로 이동' });
			const close = modal.getByRole('button', { name: '닫기', exact: true });
			await expect(close).toBeFocused();
			await expect(close).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
			const colors = await modal.evaluate((dialog) => {
				const rgb = (value) =>
					value
						.match(/[\d.]+/g)
						.slice(0, 3)
						.map(Number);
				const luminance = (color) =>
					rgb(color).reduce((total, value, index) => {
						const channel = value / 255;
						return (
							total +
							[0.2126, 0.7152, 0.0722][index] *
								(channel <= 0.04045
									? channel / 12.92
									: ((channel + 0.055) / 1.055) ** 2.4)
						);
					}, 0);
				const surface = getComputedStyle(
					dialog.querySelector('.whale-modal-content'),
				).backgroundColor;
				const contrast = (foreground, background) => {
					const a = luminance(foreground);
					const b = luminance(background);
					return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
				};
				const samples = [
					'.whale-modal-title',
					'.whale-external-link-description',
					'.whale-external-link-url',
					'.whale-external-link-continue',
					'.whale-modal-close',
				].map((selector) => {
					const style = getComputedStyle(dialog.querySelector(selector));
					return contrast(
						style.color,
						style.backgroundColor === 'rgba(0, 0, 0, 0)'
							? surface
							: style.backgroundColor,
					);
				});
				return { luminance: luminance(surface), samples };
			});
			expect(colors.luminance < 0.1).toBe(dark);
			for (const contrast of colors.samples)
				expect(contrast).toBeGreaterThanOrEqual(4.5);
			await page.keyboard.press('Tab');
			await page.keyboard.press('Shift+Tab');
			await expect(close).toBeFocused();
			await expect(close).not.toHaveCSS('box-shadow', 'none');
			await expect(close).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
			// Browsers hide visited colors from getComputedStyle. Use the same
			// specificity as a:visited to check the ordinary link color conflict.
			await page.addStyleTag({
				content: 'a:any-link { color: var(--whale-link-color); }',
			});
			const proceed = modal.getByRole('link', { name: '계속 이동' });
			const button = await proceed.boundingBox();
			await page.mouse.move(
				button.x + button.width / 2,
				button.y + button.height / 2,
			);
			await page.mouse.down();
			await page.mouse.move(button.x - 20, button.y - 20, { steps: 8 });
			await page.mouse.up();
			await page.mouse.move(1, 1);
			await page.evaluate(() => {
				window.getSelection().removeAllRanges();
				document.activeElement.blur();
			});
			const labelColor = await proceed.evaluate((link) => {
				const probe = document.createElement('span');
				probe.style.color = 'var(--whale-main-contrast-color)';
				link.append(probe);
				const color = getComputedStyle(probe).color;
				probe.remove();
				return color;
			});
			await expect(proceed).toHaveCSS('color', labelColor);
			await expect(page).toHaveURL('https://wiki.test/wiki/Example');
			await page.keyboard.press('Escape');
			await expect(modal).toBeHidden();
			await expect(page.locator('#destination')).toBeFocused();
			expect(errors).toEqual([]);
		});
	}
}
