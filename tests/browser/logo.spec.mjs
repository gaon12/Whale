import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

const artwork = (width, height, padding = 0, src) => ({
	'brand-alt': 'Example Wiki',
	'brand-image': {
		src:
			src ||
			`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect y="${padding}" width="100%" height="${height - padding * 2}" fill="white"/></svg>`)}`,
		width,
		height: height - padding * 2,
		'view-box': `0 ${padding} ${width} ${height - padding * 2}`,
		'source-width': width,
		'source-height': height,
	},
});

for (const width of [390, 1440]) {
	for (const [imageWidth, imageHeight, padding] of [
		[120, 120, 0],
		[240, 48, 0],
		[48, 160, 0],
		[256, 128, 32],
	]) {
		test(`artwork ${imageWidth}x${imageHeight} with padding ${padding} uses its ratio from the first layout at ${width}px`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 900 });
			const markup = await renderSkin({
				'data-whale-nav': artwork(imageWidth, imageHeight, padding),
			});
			await page.setContent(
				`<html class="client-nojs"><body class="Whale">${markup}</body></html>`,
			);
			await page.addStyleTag({ content: await skinStyles() });
			const logo = page.locator('.whale-navbar-brand-logo');
			const brand = page.locator('.whale-navbar-brand');
			const before = await logo.boundingBox();
			const brandBefore = await brand.boundingBox();
			expect(before.width).toBeCloseTo(brandBefore.width);
			expect(before.height).toBe(36);
			expect(before.width).toBeLessThanOrEqual(width * 0.4);
			if (imageWidth / (imageHeight - padding * 2) <= 4) {
				expect(
					Math.abs(
						before.width -
							(before.height * imageWidth) / (imageHeight - padding * 2),
					),
				).toBeLessThanOrEqual(1);
			}
			await page.evaluate(() => {
				document.documentElement.className = 'client-js';
			});
			await page.addScriptTag({ path: 'js/common.js' });
			await page.addScriptTag({ path: 'js/layout.js' });
			expect(await logo.boundingBox()).toEqual(before);
			expect(await brand.boundingBox()).toEqual(brandBefore);
			await expect(logo).toHaveAccessibleName('Example Wiki');
			await page.evaluate(() => {
				document.documentElement.style.fontSize = '18px';
			});
			const enlarged = await logo.boundingBox();
			const row = await brand.boundingBox();
			expect(enlarged.y).toBeGreaterThanOrEqual(row.y);
			expect(enlarged.y + enlarged.height).toBeLessThanOrEqual(
				row.y + row.height,
			);
		});
	}

	test(`a slow image download cannot move navigation at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		let releaseImage;
		await page.route('https://whale.test/logo.svg', async (route) => {
			await new Promise((resolve) => {
				releaseImage = resolve;
			});
			await route.fulfill({
				contentType: 'image/svg+xml',
				body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="128"><rect y="32" width="256" height="64" fill="white"/></svg>',
			});
		});
		const markup = await renderSkin({
			'data-whale-nav': artwork(256, 128, 32, 'https://whale.test/logo.svg'),
		});
		await page.setContent(
			`<html class="client-nojs"><body class="Whale">${markup}</body></html>`,
			{ waitUntil: 'domcontentloaded' },
		);
		await page.addStyleTag({ content: await skinStyles() });
		await expect.poll(() => Boolean(releaseImage)).toBe(true);
		const brandBefore = await page.locator('.whale-navbar-brand').boundingBox();
		const before = await page.locator('.whale-navbar-navigation').boundingBox();
		const response = page.waitForResponse('https://whale.test/logo.svg');
		releaseImage();
		await response;
		expect(await page.locator('.whale-navbar-brand').boundingBox()).toEqual(
			brandBefore,
		);
		expect(
			await page.locator('.whale-navbar-navigation').boundingBox(),
		).toEqual(before);
	});

	test(`an unmeasured external image keeps its natural ratio at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		const markup = await renderSkin({
			'data-whale-nav': {
				'brand-logo':
					'data:image/svg+xml,' +
					encodeURIComponent(
						'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"/>',
					),
				'brand-alt': 'Example Wiki',
			},
		});
		await page.setContent(
			`<html class="client-nojs"><body class="Whale">${markup}</body></html>`,
		);
		await page.addStyleTag({ content: await skinStyles() });
		await page
			.locator('.whale-navbar-brand-logo')
			.evaluate((image) => image.decode());
		const brand = await page.locator('.whale-navbar-brand').boundingBox();
		const image = await page.locator('.whale-navbar-brand-logo').boundingBox();
		expect(image.width / image.height).toBeCloseTo(2);
		expect(brand.width).toBeCloseTo(image.width);
		// A very wide image must shrink inside its box without stretching.
		const logo = page.locator('.whale-navbar-brand-logo');
		await expect(logo).toHaveCSS('object-fit', 'contain');
		await expect(logo).toHaveCSS('object-position', '0% 50%');
	});
}
