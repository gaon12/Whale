import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [320, 390, 768, 1440]) {
	for (const decorated of [false, true]) {
		test(`section edit links wrap only when ${decorated ? 'decorated' : 'plain'} headings need space at ${width}px`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 1000 });
			const content = [1, 2, 3, 4, 5, 6]
				.map((level) => {
					const title =
						level === 3
							? '긴 문단 제목이 여러 줄로 자연스럽게 표시되는 경우 '.repeat(4)
							: level === 4
								? 'LongUnbrokenHeading'.repeat(8)
								: `문단 ${level}`;
					const controls = decorated
						? `<span class="whale-heading-number">${level}. </span><button class="whale-section-toggle" type="button" aria-label="문단 접기"></button>`
						: '';
					return `<div class="mw-heading mw-heading${level}"><h${level} id="section-${level}"${decorated ? ' class="whale-section-heading"' : ''}><span class="mw-headline">${controls}${title}</span></h${level}><span class="mw-editsection"><span class="mw-editsection-bracket">[</span><a href="#edit-${level}">편집</a><span class="mw-editsection-divider"> | </span><a href="#source-${level}">원문 편집</a><span class="mw-editsection-bracket">]</span></span></div><p>본문 내용</p>`;
				})
				.join('');
			const markup = await renderSkin({
				'html-title': 'Section edit links',
				'html-body-content': `<div id="mw-content-text"><div class="mw-parser-output">${content}</div></div>`,
			});
			await page.setContent(`<body class="Whale">${markup}</body>`);
			await page.addStyleTag({ content: await skinStyles() });
			for (const row of await page.locator('.mw-heading').all()) {
				const heading = await row
					.locator('h1, h2, h3, h4, h5, h6')
					.boundingBox();
				const edit = await row.locator('.mw-editsection').boundingBox();
				const sameLine = edit.y < heading.y + heading.height - 1;
				if (sameLine) {
					expect(edit.x).toBeGreaterThanOrEqual(heading.x + heading.width - 1);
				} else {
					expect(edit.y).toBeGreaterThanOrEqual(heading.y + heading.height - 1);
				}
				const level = await row.getAttribute('class');
				if (/mw-heading[34]/.test(level)) expect(sameLine).toBe(false);
				if (/mw-heading6/.test(level)) expect(sameLine).toBe(true);
				const rowBounds = await row.boundingBox();
				expect(edit.x + edit.width).toBeLessThanOrEqual(
					rowBounds.x + rowBounds.width + 1,
				);
				expect(heading.x + heading.width).toBeLessThanOrEqual(
					rowBounds.x + rowBounds.width + 1,
				);
				expect(
					await row
						.locator('.mw-editsection')
						.evaluate((element) => element.scrollWidth - element.clientWidth),
				).toBeLessThanOrEqual(1);
				for (const link of await row.locator('.mw-editsection a').all()) {
					await expect(link).toBeVisible();
					await link.focus();
					await expect(link).toBeFocused();
				}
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
