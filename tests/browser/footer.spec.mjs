import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [320, 390, 1440]) {
	for (const dark of [false, true]) {
		test(`footer badges keep their full width at ${width}px in ${dark ? 'dark' : 'light'} mode`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 844 });
			const image =
				'data:image/svg+xml,' +
				encodeURIComponent(
					'<svg xmlns="http://www.w3.org/2000/svg" width="135" height="31"><rect width="135" height="31" fill="#eee"/><text x="4" y="21" font-size="14">Powered by MediaWiki</text></svg>',
				);
			const markup = await renderSkin({
				'html-title': 'Footer badges',
				'data-whale-footer': {
					'icon-blocks': [
						{
							html: `<a href="https://www.mediawiki.org/"><img src="${image}" width="135" height="31" alt="Powered by MediaWiki"></a>`,
						},
						{
							html: `<a href="https://www.mediawiki.org/"><img class="whale-footer-brand-img" src="${image}" width="135" height="31" alt="Site badge"></a>`,
						},
					],
				},
			});
			await page.setContent(
				`<body class="Whale ${dark ? 'whale-dark' : ''}">${markup}</body>`,
			);
			await page.addStyleTag({ content: await skinStyles() });
			for (const alt of ['Powered by MediaWiki', 'Site badge']) {
				const badge = page.getByAltText(alt, { exact: true });
				await expect(badge).toBeVisible();
				const bounds = await badge.boundingBox();
				expect(bounds.width).toBe(135);
				expect(bounds.height).toBe(31);
				const link = await badge.locator('..').boundingBox();
				expect(link.width).toBeGreaterThanOrEqual(bounds.width);
				expect(link.height).toBeGreaterThanOrEqual(bounds.height);
				expect(bounds.x).toBeGreaterThanOrEqual(0);
				expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
			}
			expect(
				await page.evaluate(
					() =>
						document.body.scrollWidth > document.documentElement.clientWidth,
				),
			).toBe(false);
		});
	}
}
