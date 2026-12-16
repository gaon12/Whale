import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { renderSkin, runtime, skinStyles } from './helpers.mjs';

const run = promisify(execFile);

const openArticle = async (page, width) => {
	await page.setViewportSize({ width, height: 900 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	// Text wrapped in # marks starts collapsed. Use the real PHP output.
	const { stdout } = await run('php', [
		'-r',
		'require "tests/phpstan/mediawiki-stubs.php"; require "WhaleArticleDecorator.php"; echo WhaleArticleDecorator::decorateArticleHtml($argv[1], "all", "default");',
		'<div class="mw-parser-output"><div class="mw-heading mw-heading2"><h2 id="open">Open section</h2></div><p>First body</p><div class="mw-heading mw-heading2"><h2 id="closed"># Closed section #</h2></div><p>Second body</p></div>',
	]);
	const markup = await renderSkin({
		'html-title': 'Section controls',
		'html-body-content': `<div id="mw-content-text">${stdout}</div>`,
	});
	await page.setContent(`<body class="Whale">${markup}</body>`);
	await page.addStyleTag({ content: await skinStyles() });
	await runtime(page);
	// Use the real click helpers instead of the test runtime's short version.
	await page.evaluate(() => {
		delete window.whale;
	});
	await page.addScriptTag({ path: 'js/common.js' });
	await page.addScriptTag({ path: 'js/layout.js' });
};

const getArrow = (toggle) =>
	toggle.evaluate((button) => {
		const style = getComputedStyle(button, '::before');
		return {
			width: style.width,
			height: style.height,
			rightLine: Number.parseFloat(style.borderRightWidth),
			bottomLine: Number.parseFloat(style.borderBottomWidth),
			transform: style.transform,
		};
	});

for (const width of [390, 1440]) {
	test(`section buttons are flat and change their arrow at ${width}px`, async ({
		page,
	}) => {
		await openArticle(page, width);
		const toggle = page.locator('#open .whale-section-toggle');
		const closedToggle = page.locator('#closed .whale-section-toggle');
		const box = await toggle.boundingBox();
		expect(box.width).toBeCloseTo(28, 0);
		expect(box.height).toBeCloseTo(28, 0);
		await expect(toggle).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		await expect(toggle).toHaveCSS('border-radius', '0px');
		await expect(toggle).toHaveCSS('border-top-width', '0px');
		await expect(toggle).toHaveCSS('cursor', 'pointer');

		const openArrow = await getArrow(toggle);
		expect(openArrow.width).toBe('8px');
		expect(openArrow.height).toBe('8px');
		expect(openArrow.rightLine).toBeGreaterThan(0);
		expect(openArrow.bottomLine).toBeGreaterThan(0);
		const closedArrow = await getArrow(closedToggle);
		expect(closedArrow.transform).not.toBe(openArrow.transform);

		await toggle.click();
		await expect(toggle).toHaveAttribute('aria-expanded', 'false');
		await expect
			.poll(async () => (await getArrow(toggle)).transform)
			.toBe(closedArrow.transform);
	});

	test(`section titles and buttons open and close content at ${width}px`, async ({
		page,
	}) => {
		await openArticle(page, width);
		const firstBody = page.getByText('First body');
		const secondBody = page.getByText('Second body');
		await expect(firstBody).toBeVisible();
		await expect(secondBody).toBeHidden();
		await expect(page.locator('#closed')).toHaveCSS('cursor', 'default');

		await page.locator('#closed .mw-headline').click();
		await expect(secondBody).toBeVisible();
		await expect(firstBody).toBeVisible();

		const toggle = page.locator('#open .whale-section-toggle');
		await toggle.focus();
		await page.keyboard.press('Enter');
		await expect(firstBody).toBeHidden();
		await expect(toggle).toBeFocused();

		// Leave clear space between a collapsed title and the next one.
		const row = page.locator('.whale-section-container', {
			has: page.locator('#open'),
		});
		await expect(row).toHaveCSS('margin-bottom', '20px');
	});

	test(`section headings keep one divider and no shadow at ${width}px`, async ({
		page,
	}) => {
		await openArticle(page, width);
		for (const id of ['open', 'closed']) {
			const heading = page.locator(`#${id}`);
			const row = page.locator('.mw-heading', { has: heading });
			await expect(row).toHaveCSS('border-bottom-width', '1px');
			await expect(row).toHaveCSS('box-shadow', 'none');
			await expect(heading).toHaveCSS('display', 'flex');
			await expect(heading).toHaveCSS('border-bottom-width', '0px');
			await expect(heading).toHaveCSS('box-shadow', 'none');
		}
	});
}
