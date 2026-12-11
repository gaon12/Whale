import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import less from 'less';
import { expect, test } from '@playwright/test';
import { skinStyles } from './helpers.mjs';

for (const webFonts of [false, true]) {
	test(`${webFonts ? 'optional Pretendard loads' : 'default typography makes no font requests'}`, async ({
		page,
	}) => {
		const requests = [];
		await page.route('https://whale.test/**', async (route) => {
			const name = new URL(route.request().url()).pathname.split('/').pop();
			if (name.endsWith('.woff2')) {
				requests.push(name);
				await route.fulfill({
					contentType: 'font/woff2',
					body: await readFile(`fonts/pretendard/${name}`),
				});
			} else {
				await route.fulfill({
					contentType: 'text/html',
					body: '<body class="Whale"><h1>가온 Wiki</h1><p>읽을 수 있는 본문입니다.</p></body>',
				});
			}
		});
		await page.goto('https://whale.test/');
		await page.addStyleTag({ content: await skinStyles() });
		if (webFonts) {
			const filename = resolve('less/web-fonts.less');
			const output = await less.render(await readFile(filename, 'utf8'), {
				filename,
			});
			await page.addStyleTag({ content: output.css });
			await page.evaluate(() =>
				document.fonts.load('16px "Pretendard Variable"', '가온 Wiki'),
			);
		}
		await page.evaluate(() => document.fonts.ready);
		await expect(page.locator('p')).toBeVisible();
		const family = await page
			.locator('body')
			.evaluate((node) => getComputedStyle(node).fontFamily);
		if (webFonts) {
			expect(family).toContain('Pretendard');
			expect(requests.length).toBeGreaterThan(0);
			expect(
				await page.evaluate(() =>
					document.fonts.check('16px "Pretendard Variable"', '가온 Wiki'),
				),
			).toBe(true);
		} else {
			expect(family).not.toContain('Pretendard');
			expect(requests).toEqual([]);
		}
	});
}
