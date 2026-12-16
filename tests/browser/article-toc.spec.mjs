import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

const openArticle = async (
	page,
	{ width, dark = false, longTitle = false },
) => {
	await page.setViewportSize({ width, height: 900 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const title = longTitle ? 'A long section title '.repeat(12) : 'History';
	// This is the contents box markup that MediaWiki adds to an article.
	const toc = `<div id="toc" class="toc" role="navigation" aria-labelledby="mw-toc-heading"><input type="checkbox" role="button" id="toctogglecheckbox" class="toctogglecheckbox" style="display:none"><div class="toctitle"><h2 id="mw-toc-heading">Contents</h2><span class="toctogglespan"><label class="toctogglelabel" for="toctogglecheckbox"></label></span></div><ul><li class="toclevel-1"><a href="#history"><span class="tocnumber">1</span> <span class="toctext">${title}</span></a><ul><li class="toclevel-2"><a href="#early"><span class="tocnumber">1.1</span> <span class="toctext">Early years</span></a></li></ul></li></ul></div>`;
	const markup = await renderSkin({
		'html-title': 'Article contents',
		'html-body-content': `<div id="mw-content-text"><div class="mw-parser-output">${toc}<p>Body</p></div></div>`,
	});
	await page.setContent(
		`<body class="Whale${dark ? ' whale-dark' : ''}">${markup}</body>`,
	);
	await page.addStyleTag({ content: await skinStyles() });
	return page.locator('#toc');
};

// Resolve the theme variable to the rgb value that the browser displays.
const getThemeColor = (page, name) =>
	page.locator('.mw-parser-output').evaluate((article, variable) => {
		const sample = document.createElement('span');
		sample.style.color = `var(${variable})`;
		article.append(sample);
		const { color } = getComputedStyle(sample);
		sample.remove();
		return color;
	}, name);

const getArrow = (toc) =>
	toc.locator('.toctogglelabel').evaluate((label) => {
		const style = getComputedStyle(label, '::before');
		return {
			rightLine: Number.parseFloat(style.borderRightWidth),
			bottomLine: Number.parseFloat(style.borderBottomWidth),
			transform: style.transform,
		};
	});

for (const width of [320, 1440]) {
	test(`article contents fit their text at ${width}px`, async ({ page }) => {
		const toc = await openArticle(page, { width });
		const box = await toc.boundingBox();
		const article = await page.locator('.mw-parser-output').boundingBox();
		expect(box.width).toBeGreaterThanOrEqual(192);
		expect(box.width).toBeLessThan(article.width);
	});

	test(`long contents stay inside the article at ${width}px`, async ({
		page,
	}) => {
		const toc = await openArticle(page, { width, longTitle: true });
		const box = await toc.boundingBox();
		const article = await page.locator('.mw-parser-output').boundingBox();
		expect(box.x + box.width).toBeLessThanOrEqual(
			article.x + article.width + 1,
		);
		expect(
			await toc.evaluate(
				(element) => element.scrollWidth - element.clientWidth,
			),
		).toBeLessThanOrEqual(1);
	});

	test(`contents arrow hides and shows the list at ${width}px`, async ({
		page,
	}) => {
		const toc = await openArticle(page, { width });
		const list = toc.locator(':scope > ul');
		const toggle = toc.locator('.toctogglelabel');
		await expect(list).toBeVisible();
		const openArrow = await getArrow(toc);
		expect(openArrow.rightLine).toBeGreaterThan(0);
		expect(openArrow.bottomLine).toBeGreaterThan(0);

		await toggle.click();
		await expect(list).toBeHidden();
		await expect(toc.getByRole('heading', { name: 'Contents' })).toBeVisible();
		await expect
			.poll(async () => (await getArrow(toc)).transform)
			.not.toBe(openArrow.transform);

		await toggle.click();
		await expect(list).toBeVisible();
		await expect
			.poll(async () => (await getArrow(toc)).transform)
			.toBe(openArrow.transform);
	});
}

for (const dark of [false, true]) {
	test(`contents use theme colors in ${dark ? 'dark' : 'light'} mode`, async ({
		page,
	}) => {
		const toc = await openArticle(page, { width: 1440, dark });
		await expect(toc).toHaveCSS('border-top-width', '1px');
		await expect(toc).toHaveCSS(
			'border-top-color',
			await getThemeColor(page, '--whale-border-color'),
		);
		await expect(toc.locator('a').first()).toHaveCSS(
			'color',
			await getThemeColor(page, '--whale-link-color'),
		);
	});
}
