import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [390, 1440]) {
	for (const dark of [false, true]) {
		test(`all heading levels have one full-width divider in ${dark ? 'dark' : 'light'} mode at ${width}px`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 1000 });
			const sections = [];
			for (const wrapped of [false, true]) {
				for (const decorated of [false, true]) {
					for (let level = 1; level <= 6; level++) {
						const controls = decorated
							? `<span class="whale-heading-number">${level}. </span><button class="whale-section-toggle" type="button" aria-label="문단 접기"></button>`
							: '';
						const heading = `<h${level}${wrapped ? '' : ' data-divider'}${decorated ? ' class="whale-section-heading"' : ''}><span class="mw-headline">${controls}문단 ${level}</span></h${level}>`;
						sections.push(
							wrapped
								? `<div class="mw-heading mw-heading${level}" data-divider>${heading}<span class="mw-editsection"><a href="#edit-${level}">편집</a></span></div>`
								: heading,
						);
					}
				}
			}
			const markup = await renderSkin({
				'html-title': 'Heading dividers',
				'html-body-content': `<div id="mw-content-text"><div class="mw-parser-output">${sections.join('')}</div></div>`,
			});
			await page.setContent(
				`<body class="Whale${dark ? ' whale-dark' : ''}">${markup}</body>`,
			);
			await page.addStyleTag({ content: await skinStyles() });
			const article = page.locator('.mw-parser-output');
			const articleBounds = await article.boundingBox();
			for (const row of await article.locator('[data-divider]').all()) {
				await expect(row).toHaveCSS('border-bottom-width', '1px');
				await expect(row).toHaveCSS('border-bottom-style', 'solid');
				expect(
					await row.evaluate((element) =>
						Number.parseFloat(getComputedStyle(element).paddingBottom),
					),
				).toBeGreaterThan(0);
				await expect(row).toHaveCSS(
					'border-bottom-color',
					dark ? 'rgb(56, 59, 64)' : 'rgb(203, 213, 223)',
				);
				const bounds = await row.boundingBox();
				expect(bounds.width).toBeCloseTo(articleBounds.width, 0);
				for (const heading of await row
					.locator('h1, h2, h3, h4, h5, h6')
					.all()) {
					await expect(heading).toHaveCSS('border-bottom-width', '0px');
					await expect(heading).toHaveCSS('padding-bottom', '0px');
				}
			}
		});
	}
}
