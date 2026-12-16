import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import less from 'less';
import { skinStyles } from './helpers.mjs';

const openArticle = async (page, { width = 1440, dir = 'ltr' } = {}) => {
	await page.setViewportSize({ width, height: 800 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.setContent(
		`<html dir="${dir}"><body class="whale-reading-progress-enabled"><div class="Whale" dir="${dir}"><div class="whale-nav-wrapper whale-navbar-fixed"></div><main style="height:3000px">Article</main></div></body></html>`,
	);
	await page.addStyleTag({ content: await skinStyles() });
	await page.evaluate(() => {
		window.mw = {
			message: () => ({ text: () => 'Reading progress' }),
			cookie: { set: () => {} },
		};
	});
	await page.addScriptTag({ path: 'js/common.js' });
	await page.addScriptTag({ path: 'js/layout.js' });
	return page.locator('.whale-reading-progress');
};

const scrollToRatio = (page, ratio) =>
	page.evaluate((value) => {
		const root = document.documentElement;
		window.scrollTo(0, (root.scrollHeight - window.innerHeight) * value);
	}, ratio);

// Read the bar and viewport together so both use the same layout.
const measure = (progress) =>
	progress.evaluate((bar) => {
		const { left, right, top, bottom, width, height } =
			bar.getBoundingClientRect();
		return {
			left,
			right,
			top,
			bottom,
			width,
			height,
			pageWidth: document.documentElement.clientWidth,
			pageHeight: window.innerHeight,
		};
	});

for (const width of [320, 768, 1440]) {
	for (const dir of ['ltr', 'rtl']) {
		test(`reading progress follows ${dir} scrolling at ${width}px`, async ({
			page,
		}) => {
			const progress = await openArticle(page, { width, dir });
			await expect(progress).toHaveAttribute('aria-valuenow', '0');
			expect((await measure(progress)).width).toBe(0);

			await scrollToRatio(page, 0.5);
			await expect(progress).toHaveAttribute('aria-valuenow', '50');
			await expect
				.poll(async () => {
					const bar = await measure(progress);
					return Math.abs(bar.width - bar.pageWidth / 2);
				})
				.toBeLessThanOrEqual(1);
			const half = await measure(progress);
			// The bar grows from the side where reading starts.
			if (dir === 'ltr') {
				expect(half.left).toBeCloseTo(0, 0);
			} else {
				expect(half.right).toBeCloseTo(half.pageWidth, 0);
			}

			await scrollToRatio(page, 1);
			await expect(progress).toHaveAttribute('aria-valuenow', '100');
			await expect
				.poll(async () => {
					const bar = await measure(progress);
					return Math.abs(bar.width - bar.pageWidth);
				})
				.toBeLessThanOrEqual(1);
			const full = await measure(progress);
			expect(full.height).toBe(4);
			expect(full.bottom).toBe(full.pageHeight);
		});
	}
}

test('reading progress does not block clicks or cover the navbar layer', async ({
	page,
}) => {
	const progress = await openArticle(page);
	await scrollToRatio(page, 1);
	await expect(progress).toHaveAttribute('aria-valuenow', '100');
	const result = await progress.evaluate((bar) => {
		const { top } = bar.getBoundingClientRect();
		const navbar = document.querySelector('.whale-nav-wrapper');
		return {
			blocksClick: document.elementFromPoint(20, top + 2) === bar,
			barLayer: Number(getComputedStyle(bar).zIndex),
			navbarLayer: Number(getComputedStyle(navbar).zIndex),
		};
	});
	expect(result.blocksClick).toBe(false);
	expect(result.barLayer).toBeLessThan(result.navbarLayer);
});

test('reading progress is hidden in print', async ({ page }) => {
	const progress = await openArticle(page);
	const filename = resolve('less/print.less');
	const { css } = await less.render(await readFile(filename, 'utf8'), {
		filename,
	});
	await page.addStyleTag({ content: `@media print { ${css} }` });
	await expect(progress).toHaveCSS('display', 'block');
	await page.emulateMedia({ media: 'print' });
	await expect(progress).toHaveCSS('display', 'none');
});
