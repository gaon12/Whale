import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { renderSkin, runtime, skinStyles } from './helpers.mjs';

const messages = JSON.parse(await readFile('i18n/ko.json', 'utf8'));
const pageName = '아직 작성되지 않은 아주 긴 문서 이름 '.repeat(5).trim();
const createUrl = 'https://whale.test/wiki/New_page?action=edit';
const searchUrl =
	'https://whale.test/wiki/Special:Search?search=New_page&profile=default&fulltext=1';
const mainUrl = 'https://whale.test/wiki/Main_Page';

const missingMarkup = (title = messages['whale-not-found-title']) =>
	renderSkin({
		'html-title': pageName,
		'has-whale-not-found': true,
		'has-whale-sidebar': true,
		'has-whale-mobile-live-recent': true,
		'data-whale-live-recent': {
			'has-live-recent': true,
			feeds: [{ heading: 'Recent changes', 'list-id': 'missing-recent' }],
		},
		'data-whale-mobile-live-recent': {
			'has-live-recent': true,
			classes: 'live-recent',
			feeds: [
				{ heading: 'Recent changes', 'list-id': 'missing-mobile-recent' },
			],
		},
		'data-whale-content-tools': {
			items: [{ 'html-link': '<a>Old edit tools</a>' }],
		},
		'data-whale-not-found': {
			'has-not-found': true,
			title,
			description: messages['whale-not-found-description'],
			hint: messages['whale-not-found-hint'],
			'html-actions': `<a class="whale-btn whale-btn-primary whale-not-found-action" href="${createUrl}">${messages['whale-not-found-create']}</a><a class="whale-btn whale-btn-secondary whale-not-found-action" href="${searchUrl}">${messages['whale-not-found-search']}</a><a class="whale-not-found-home" href="${mainUrl}">${messages['whale-not-found-mainpage']}</a>`,
		},
	});

for (const width of [320, 390, 1440]) {
	for (const [theme, osDark, dark] of [
		['', true, false],
		['whale-dark', false, true],
		['whale-auto-dark', false, false],
		['whale-auto-dark', true, true],
	]) {
		test(`missing-page notice stays outside article sections at ${width}px, ${theme || 'light'}, OS dark ${osDark}`, async ({
			page,
		}) => {
			const errors = [];
			page.on('pageerror', (error) => errors.push(error.message));
			await page.setViewportSize({ width, height: 900 });
			await page.emulateMedia({ colorScheme: osDark ? 'dark' : 'light' });
			await page.setContent(
				`<body class="Whale ${theme} whale-floating-toc-enabled whale-mobile-floating-toc-enabled whale-heading-anchors-enabled">${await missingMarkup()}</body>`,
			);
			await page.addStyleTag({ content: await skinStyles() });
			await runtime(page);
			await page.addScriptTag({ path: 'js/toc-utils.js' });
			await page.addScriptTag({ path: 'js/index-button.js' });
			await page.addScriptTag({ path: 'js/heading-anchors.js' });
			const notice = page.getByRole('region', {
				name: messages['whale-not-found-title'],
			});
			await expect(notice).toBeVisible();
			await expect(page.locator('h1')).toHaveText(pageName);
			await expect(
				page.locator(
					'.whale-content-main h1, .whale-content-main h2, .whale-content-main h3',
				),
			).toHaveCount(0);
			await expect(
				page.locator(
					'.whale-heading-number, .whale-heading-anchor, .whale-section-toggle, .whale-floating-toc, #whale-scrolltoc',
				),
			).toHaveCount(0);
			await expect(
				page.locator(
					'.content-tools, .whale-not-found-icon, .whale-not-found-kicker',
				),
			).toHaveCount(0);
			await expect(page.locator('.whale-sidebar-column')).toHaveCount(1);
			await expect(page.locator('#missing-recent')).toHaveCount(1);
			await expect(page.locator('#missing-mobile-recent')).toHaveCount(1);
			await expect(
				page.locator(
					width >= 992
						? '.whale-sidebar-column'
						: '.mobile-live-recent-wrapper',
				),
			).toBeVisible();
			await expect(notice).toHaveCSS('text-align', 'start');
			await expect(notice).toHaveCSS('border-top-width', '0px');
			await expect(notice.locator('.whale-not-found-title')).toHaveCSS(
				'color',
				dark ? 'rgb(224, 224, 224)' : 'rgb(32, 45, 58)',
			);
			await expect(
				notice.getByRole('link', { name: messages['whale-not-found-create'] }),
			).toHaveAttribute('href', createUrl);
			await expect(
				notice.getByRole('link', { name: messages['whale-not-found-search'] }),
			).toHaveAttribute('href', searchUrl);
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth > innerWidth,
				),
			).toBe(false);
			await page.route(mainUrl, (route) =>
				route.fulfill({ contentType: 'text/html', body: '<h1>Main page</h1>' }),
			);
			await notice
				.getByRole('link', { name: messages['whale-not-found-mainpage'] })
				.click();
			await expect(page).toHaveURL(mainUrl);
			expect(errors).toEqual([]);
		});
	}
}

test('missing-page notice text is escaped', async ({ page }) => {
	const text = '<img src=x onerror=alert(1)> & a title';
	await page.setContent(await missingMarkup(text));
	await expect(page.locator('.whale-not-found-title')).toHaveText(text);
	await expect(page.locator('.whale-not-found img')).toHaveCount(0);
});
