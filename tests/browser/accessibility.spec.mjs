import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const dark of [false, true]) {
	test(`article landmarks and inline links work in ${dark ? 'dark' : 'light'} mode`, async ({
		page,
	}) => {
		const markup = await renderSkin({
			'html-title': 'Article title',
			'has-whale-sidebar': true,
			'has-whale-site-notice': true,
			'html-whale-site-notice':
				'<p>Read the <a class="external" href="https://example.org/notice">notice</a>.</p>',
			'html-body-content':
				'<div id="mw-content-text"><p>Read <a href="/wiki/Help">Help</a> or an <a class="external" href="https://example.org/source">external source</a>.</p><ul><li>Visit <a href="/wiki/More">More</a>.</li></ul></div>',
		});
		await page.setContent(
			`<body class="Whale${dark ? ' whale-dark' : ''}">${markup}</body>`,
		);
		await page.addStyleTag({ content: await skinStyles() });
		await page.addStyleTag({
			content: '.external { color: #33b733 !important; }',
		});
		await expect(page.getByRole('main')).toHaveCount(1);
		await expect(
			page.getByRole('main').getByRole('heading', { level: 1 }),
		).toHaveText('Article title');
		for (const selector of [
			'.whale-sidebar',
			'.whale-site-notice-bar',
			'.whale-footer',
		]) {
			expect(
				await page.locator(selector).evaluate((node) => node.closest('main')),
			).toBeNull();
		}
		for (const link of await page
			.locator('#whale-article p a, #whale-article li a')
			.all()) {
			await expect(link).toHaveCSS('text-decoration-line', 'underline');
		}
		for (const link of await page
			.locator('#whale-article a, .whale-site-notice-bar a')
			.all()) {
			const ratio = await link.evaluate((node) => {
				const luminance = (color) => {
					const rgb = color
						.match(/[\d.]+/g)
						.slice(0, 3)
						.map((v) => {
							const n = Number(v) / 255;
							return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
						});
					return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
				};
				const foreground = luminance(getComputedStyle(node).color);
				const background = luminance(
					getComputedStyle(
						node.closest('.whale-content, .whale-site-notice-bar'),
					).backgroundColor,
				);
				return (
					(Math.max(foreground, background) + 0.05) /
					(Math.min(foreground, background) + 0.05)
				);
			});
			expect(ratio).toBeGreaterThanOrEqual(4.5);
		}
	});
}
