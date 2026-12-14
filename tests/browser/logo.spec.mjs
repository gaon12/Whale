import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [390, 412]) {
	test(`mobile logo size stays fixed when startup marks client-js at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 844 });
		const markup = await renderSkin({
			'data-whale-nav': {
				'brand-logo':
					'data:image/svg+xml,' +
					encodeURIComponent(
						'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="128"><rect y="32" width="256" height="64" fill="white"/></svg>',
					),
				'brand-alt': 'Example Wiki',
			},
		});
		await page.setContent(
			`<html class="client-nojs"><body class="Whale">${markup}</body></html>`,
		);
		await page.addStyleTag({ content: await skinStyles() });
		const logo = page.locator('.whale-navbar-brand-logo');
		await logo.evaluate((image) => image.decode());
		const before = await logo.boundingBox();
		expect(before.height).toBe(44);
		await page.evaluate(() => {
			document.documentElement.className = 'client-js';
		});
		const after = await logo.boundingBox();
		expect(after.width).toBe(before.width);
		expect(after.height).toBe(before.height);
	});
}

for (const width of [390, 1440]) {
	for (const [imageWidth, imageHeight, padding = 0] of [
		[120, 120],
		[240, 48],
		[48, 160],
		[256, 128, 32],
	]) {
		for (const enhanced of [false, true]) {
			test(`site logo ${imageWidth}x${imageHeight} with padding ${padding} fits at ${width}px with scripts ${enhanced}`, async ({
				page,
			}) => {
				await page.setViewportSize({ width, height: 900 });
				const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${imageWidth}" height="${imageHeight}"><rect y="${padding}" width="100%" height="${imageHeight - padding * 2}" fill="white"/></svg>`;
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
				const before = await logo.boundingBox();
				const brandBefore = await page
					.locator('.whale-navbar-brand')
					.boundingBox();
				if (enhanced) {
					await page.addScriptTag({ path: 'js/common.js' });
					await page.addScriptTag({ path: 'js/layout.js' });
					await expect.poll(() => logo.boundingBox()).toEqual(before);
					await expect
						.poll(() => page.locator('.whale-navbar-brand').boundingBox())
						.toEqual(brandBefore);
				}
				await expect(logo).toBeVisible();
				const brand = await page.locator('.whale-navbar-brand').boundingBox();
				const image = await logo.boundingBox();
				await page.evaluate(() => {
					document.documentElement.style.fontSize = '18px';
				});
				const resizedText = await logo.boundingBox();
				expect(resizedText.width).toBe(image.width);
				expect(resizedText.height).toBe(image.height);
				await page.evaluate(() => {
					document.documentElement.style.fontSize = '';
				});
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

for (const width of [390, 1440]) {
	test(`loading the logo does not move navigation at ${width}px`, async ({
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
			'data-whale-nav': {
				'brand-logo': 'https://whale.test/logo.svg',
				'brand-alt': 'Example Wiki',
			},
		});
		await page.setContent(
			`<html class="client-js"><body class="Whale">${markup}</body></html>`,
			{ waitUntil: 'domcontentloaded' },
		);
		await page.addStyleTag({ content: await skinStyles() });
		await expect.poll(() => Boolean(releaseImage)).toBe(true);
		const before = await page.locator('.whale-navbar-navigation').boundingBox();
		releaseImage();
		await page
			.locator('.whale-navbar-brand-logo')
			.evaluate((image) => image.decode());
		const after = await page.locator('.whale-navbar-navigation').boundingBox();
		expect(after.x).toBe(before.x);
	});
}
