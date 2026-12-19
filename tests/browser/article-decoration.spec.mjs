import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { runtime, skinStyles } from './helpers.mjs';

const run = promisify(execFile);

for (const parser of ['legacy', 'parsoid']) {
	for (const width of [390, 1440]) {
		test(`${parser} PHP headings preserve links and nested folding at ${width}px`, async ({
			page,
		}) => {
			const source = await readFile(
				`tests/fixtures/headings-${parser}.html`,
				'utf8',
			);
			const { stdout } = await run('php', [
				'-r',
				'require "tests/phpstan/mediawiki-stubs.php"; require "src/WhaleArticleDecorator.php"; echo WhaleArticleDecorator::decorateArticleHtml($argv[1], "all", "default");',
				source,
			]);
			const errors = [];
			page.on('pageerror', (error) => errors.push(error.message));
			await page.setViewportSize({ width, height: 1000 });
			await page.setContent(
				`<body class="Whale"><main id="mw-content-text">${stdout}</main></body>`,
			);
			await page.addStyleTag({ content: await skinStyles() });
			await runtime(page);
			await page.evaluate(() => {
				delete window.whale;
			});
			await page.addScriptTag({ path: 'js/common.js' });
			await page.addScriptTag({ path: 'js/layout.js' });
			const parent = page.locator('#whale-section-body-1');
			const child = page.locator('#whale-section-body-2');
			const parentToggle = page.locator(
				'[aria-controls="whale-section-body-1"]',
			);
			const childToggle = page.locator(
				'[aria-controls="whale-section-body-2"]',
			);
			await expect(parent).toBeHidden();
			await expect(page.locator('#next-text')).toBeVisible();
			await expect(page.locator('#parent a b')).toHaveText('Parent');
			await expect(
				page.locator('button.whale-heading-anchor[data-heading="Parent"]'),
			).toHaveCount(1);
			await parentToggle.click();
			await expect(parent).toBeVisible();
			await expect(child).toBeVisible();
			await childToggle.click();
			await expect(child).toBeHidden();
			await expect(page.locator('#parent-text')).toBeVisible();
			await parentToggle.click();
			await parentToggle.click();
			await expect(child).toBeHidden();
			await childToggle.click();
			await expect(page.locator('#child-text')).toBeVisible();
			await expect(page.locator('.mw-editsection a').first()).toHaveAttribute(
				'href',
				'?action=edit&section=1',
			);
			if (parser === 'parsoid') {
				await expect(page.locator('#Parent_fallback')).toHaveAttribute(
					'typeof',
					'mw:FallbackId',
				);
			}
			expect(errors).toEqual([]);
		});
	}
}
