import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [320, 390, 768, 1024, 1440]) {
	test(`MathJax keeps wide formulas inside the article at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		const markup = await renderSkin({
			'html-title': 'Equations',
			'has-whale-sidebar': true,
			'html-body-content': `<div id="mw-content-text"><div class="mw-parser-output">
				<p>Text <span id="baseline"></span><span class="smj-container" id="short"></span> after</p>
				<dl><dd><span class="smj-container" id="long"></span></dd></dl>
			</div></div>`,
		});
		await page.setContent(`<body class="Whale">${markup}</body>`);
		await page.addStyleTag({ content: await skinStyles() });
		// Match MathJax's fixed formula width and descent without loading a CDN.
		await page.addStyleTag({
			content: `#baseline { display: inline-block; }
				mjx-container { line-height: 0; }
				mjx-math { display: inline-block; height: 18px; width: 24px; vertical-align: -4px; }
				#long mjx-math { width: 784px; }`,
		});
		const article = page.locator('.mw-parser-output');
		const originalWidth = await article.evaluate((el) => el.clientWidth);
		await page.locator('.smj-container').evaluateAll((wrappers) => {
			for (const wrapper of wrappers) {
				const container = document.createElement('mjx-container');
				container.append(document.createElement('mjx-math'));
				wrapper.append(container);
			}
		});

		expect(await article.evaluate((el) => el.scrollWidth)).toBe(originalWidth);
		const root = page.locator('html');
		expect(await root.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
			0,
		);
		const baseline = await page.locator('#baseline').boundingBox();
		const short = await page.locator('#short mjx-math').boundingBox();
		expect(short.y + short.height - 4).toBeCloseTo(baseline.y, 0);

		const wrapper = page.locator('#long');
		await expect(wrapper).toHaveCSS('overflow-y', 'hidden');
		const formula = wrapper.locator('mjx-math');
		const available = await page.locator('dd').evaluate((el) => el.clientWidth);
		expect((await formula.boundingBox()).width).toBe(784);
		if (available < 784) {
			await wrapper.hover();
			await page.mouse.wheel(1000, 0);
			await expect
				.poll(() => wrapper.evaluate((el) => el.scrollLeft))
				.toBe(784 - available);
		}
		const end = await formula.boundingBox();
		const row = await page.locator('dd').boundingBox();
		expect(end.x + end.width).toBeLessThanOrEqual(row.x + row.width + 1);
		expect(await page.evaluate(() => window.scrollX)).toBe(0);
	});
}
