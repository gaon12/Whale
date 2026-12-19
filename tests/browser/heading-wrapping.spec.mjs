import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { renderSkin, runtime, skinStyles } from './helpers.mjs';

const run = promisify(execFile);
const title = '약정결제금액과 최소결제금액은 다르다';

for (const parser of ['legacy', 'parsoid']) {
	for (const mode of ['all', 'off']) {
		for (const width of [320, 390, 1440]) {
			test(`${parser} ${mode} headings wrap as one title at ${width}px`, async ({
				page,
			}) => {
				await page.setViewportSize({ width, height: 1000 });
				const label = `약정결제금액과 <a href="#source"><b>최소결제금액은</b></a> 다르다`;
				const headings = [2, 3, 4, 5, 6]
					.map((level) => {
						const content =
							level === 6 ? 'LongUnbrokenHeading'.repeat(8) : label;
						const edit =
							'<span class="mw-editsection"><a href="#edit">편집</a></span>';
						return parser === 'legacy'
							? `<h${level}><span class="mw-headline" id="section-${level}">${content}</span>${edit}</h${level}><p>본문</p>`
							: `<div class="mw-heading mw-heading${level}"><h${level} id="section-${level}"><span id="fallback-${level}" typeof="mw:FallbackId"></span>${content}</h${level}>${edit}</div><p>본문</p>`;
					})
					.join('');
				const { stdout } = await run('php', [
					'-r',
					'require "tests/phpstan/mediawiki-stubs.php"; require "src/WhaleArticleDecorator.php"; echo WhaleArticleDecorator::decorateArticleHtml($argv[1], $argv[2], "default");',
					`<div class="mw-parser-output">${headings}</div>`,
					mode,
				]);
				const markup = await renderSkin({
					'html-title': 'Heading wrapping',
					'html-body-content': `<div id="mw-content-text">${stdout}</div>`,
				});
				await page.setContent(
					`<body class="Whale whale-heading-anchors-enabled">${markup}</body>`,
				);
				await page.addStyleTag({ content: await skinStyles() });
				await runtime(page);
				await page.evaluate(() => {
					delete window.whale;
				});
				await page.addScriptTag({ path: 'js/common.js' });
				await page.addScriptTag({ path: 'js/layout.js' });
				await page.addScriptTag({ path: 'js/heading-anchors.js' });
				for (const heading of await page
					.locator(
						'.mw-parser-output h2, .mw-parser-output h3, .mw-parser-output h4, .mw-parser-output h5, .mw-parser-output h6',
					)
					.all()) {
					await expect(heading.locator('.mw-headline')).toHaveCount(1);
					await expect(heading.locator('.whale-heading-number')).toHaveCount(1);
					await expect(heading.locator('.whale-heading-anchor')).toHaveCount(1);
					const bounds = await heading
						.locator('.whale-heading-number')
						.evaluate((element) => {
							const range = document.createRange();
							range.selectNodeContents(element);
							return {
								lines: range.getClientRects().length,
								width: element.getBoundingClientRect().width,
								required: element.scrollWidth,
							};
						});
					expect(bounds.lines).toBe(1);
					expect(bounds.width).toBeGreaterThanOrEqual(bounds.required - 1);
					if (mode === 'all') {
						const label = await heading.locator('.mw-headline').boundingBox();
						const toggle = await heading
							.locator('.whale-section-toggle')
							.boundingBox();
						const number = await heading
							.locator('.whale-heading-number')
							.boundingBox();
						const box = await heading.boundingBox();
						expect(number.x).toBeCloseTo(box.x, 0);
						expect(toggle.x).toBeGreaterThanOrEqual(
							number.x + number.width - 1,
						);
						expect(toggle.x + toggle.width).toBeLessThanOrEqual(
							label.x + label.width + 1,
						);
						await expect(
							heading.locator(
								'.mw-headline > .whale-heading-number + .whale-section-toggle',
							),
						).toHaveCount(1);
					}
				}
				const first = page.locator('.mw-parser-output h2');
				await expect(first.locator('.whale-heading-anchor')).toHaveAttribute(
					'data-heading',
					title,
				);
				await expect(first.locator('a b')).toHaveText('최소결제금액은');
				const wordLines = await first.locator('a b').evaluate((element) => {
					const range = document.createRange();
					range.selectNodeContents(element);
					return range.getClientRects().length;
				});
				expect(wordLines).toBe(1);
				if (parser === 'parsoid')
					await expect(page.locator('#fallback-2')).toHaveAttribute(
						'typeof',
						'mw:FallbackId',
					);
				if (mode === 'all') {
					const toggle = first.locator('.whale-section-toggle');
					await toggle.click();
					await expect(page.locator('#whale-section-body-1')).toBeHidden();
					await toggle.click();
					await expect(page.locator('#whale-section-body-1')).toBeVisible();
				}
				expect(
					await page.evaluate(
						() =>
							document.body.scrollWidth > document.documentElement.clientWidth,
					),
				).toBe(false);
			});
		}
	}
}
