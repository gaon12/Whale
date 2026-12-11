import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [390, 1440]) {
	for (const [imageWidth, imageHeight] of [
		[120, 120],
		[240, 48],
		[48, 160],
	]) {
		for (const enhanced of [false, true]) {
			test(`site logo ${imageWidth}x${imageHeight} fits at ${width}px with scripts ${enhanced}`, async ({
				page,
			}) => {
				await page.setViewportSize({ width, height: 900 });
				const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${imageWidth}" height="${imageHeight}"><rect width="100%" height="100%" fill="white"/></svg>`;
				const markup = await renderSkin({
					'data-whale-nav': {
						'brand-logo': `data:image/svg+xml,${encodeURIComponent(svg)}`,
						'brand-alt': 'Example Wiki',
					},
				});
				await page.setContent(
					`<html class="client-js"><body class="Whale">${markup}</body></html>`,
				);
				await page.addStyleTag({ content: await skinStyles() });
				const logo = page.locator('.whale-navbar-brand-logo');
				await logo.evaluate((image) => image.decode());
				if (enhanced) {
					await page.addScriptTag({ path: 'js/common.js' });
					await page.addScriptTag({ path: 'js/layout.js' });
					await expect(page.locator('.whale-navbar-brand')).toHaveClass(
						/whale-navbar-brand-plain/,
					);
				}
				await expect(logo).toBeVisible();
				const brand = await page.locator('.whale-navbar-brand').boundingBox();
				const image = await logo.boundingBox();
				expect(image.x).toBeGreaterThanOrEqual(brand.x);
				expect(image.y).toBeGreaterThanOrEqual(brand.y);
				expect(image.x + image.width).toBeLessThanOrEqual(
					brand.x + brand.width + 1,
				);
				expect(image.y + image.height).toBeLessThanOrEqual(
					brand.y + brand.height + 1,
				);
				expect(brand.x + brand.width).toBeLessThan(width);
				expect(brand.height).toBeLessThanOrEqual(52);
			});
		}
	}
}
