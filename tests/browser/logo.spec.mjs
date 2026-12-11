import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [390, 1440]) {
	test(`small Gaon Wiki logo fits the navbar at ${width}px`, async ({
		page,
	}) => {
		const asset = await readFile('img/gaonwiki-logo-384.webp');
		expect(asset.length).toBeLessThan(20 * 1024);
		await page.setViewportSize({ width, height: 900 });
		await page.route('https://whale.test/logo.webp', (route) =>
			route.fulfill({ contentType: 'image/webp', body: asset }),
		);
		const markup = await renderSkin({
			'data-whale-nav': {
				'brand-logo': 'https://whale.test/logo.webp',
				'brand-alt': '가온 위키',
			},
		});
		await page.setContent(
			`<html class="client-js"><body class="Whale">${markup}</body></html>`,
		);
		await page.addStyleTag({ content: await skinStyles() });
		await page
			.locator('.whale-navbar-brand-logo')
			.evaluate((image) => image.decode());
		const logo = page.locator('.whale-navbar-brand-logo');
		await expect(logo).toBeVisible();
		await expect(logo).toHaveJSProperty('naturalWidth', 384);
		await expect(logo).toHaveJSProperty('naturalHeight', 196);
		const bounds = await page.locator('.whale-navbar-brand').boundingBox();
		expect(bounds.x).toBeGreaterThanOrEqual(0);
		expect(bounds.x + bounds.width).toBeLessThan(width);
		expect(bounds.height).toBeLessThanOrEqual(52);
	});
}
