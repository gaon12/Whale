import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [390, 1440]) {
	test(`article text stays outside snippet exclusions at ${width}px`, async ({
		page,
	}) => {
		const errors = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.setViewportSize({ width, height: 1000 });
		const markup = await renderSkin({
			'html-title': 'Article title',
			'html-body-content':
				'<p id="lead">A useful article lead.</p><ol class="references"><li>Original source</li></ol>',
			'has-whale-sidebar': true,
			'has-whale-mobile-live-recent': true,
			'has-whale-site-notice': true,
			'html-whale-site-notice': 'Site notice',
			'data-whale-content-tools': { 'has-content-tools': true },
			'data-whale-login-modal': {
				'show-login-modal': true,
				title: 'Login',
				'close-label': 'Close login',
			},
			'data-whale-short-url': { 'has-short-url': true },
			'data-whale-external-link-warning': { enabled: true },
			'data-whale-reference-modal': { title: 'Reference' },
		});
		await page.setContent(
			`<body class="Whale"><button id="open-login" style="margin-top:80px" data-whale-toggle="modal" data-whale-target="#whale-login-modal">Open login</button>${markup}</body>`,
		);
		await page.addStyleTag({ content: await skinStyles() });
		for (const selector of [
			'.whale-nav-wrapper',
			'.whale-site-notice-bar',
			'.mobile-live-recent-wrapper',
			'.whale-sidebar',
			'.content-tools',
			'#whale-bottombtn',
			'#whale-login-modal',
			'#whale-short-url-modal',
			'#whale-external-link-modal',
			'#whale-reference-modal',
			'#whale-reference-popover',
		]) {
			await expect(page.locator(selector)).toHaveAttribute(
				'data-nosnippet',
				'',
			);
		}
		expect(
			await page
				.locator('#lead, #firstHeading, #whale-article .references')
				.evaluateAll((nodes) =>
					nodes.every((node) => !node.closest('[data-nosnippet]')),
				),
		).toBe(true);
		await page.evaluate(() => {
			window.mw = { cookie: { set: () => {} } };
		});
		await page.addScriptTag({ path: 'js/common.js' });
		await page.addScriptTag({ path: 'js/layout.js' });
		await page.locator('#open-login').click();
		await expect(page.locator('#whale-login-modal')).toBeVisible();
		await page.getByRole('button', { name: 'Close login' }).click();
		await expect(page.locator('#whale-login-modal')).toBeHidden();
		await expect(page.locator('#lead')).toBeVisible();
		expect(errors).toEqual([]);
	});
}
