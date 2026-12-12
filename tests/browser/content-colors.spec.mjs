import { expect, test } from '@playwright/test';
import { renderSkin, runtime, skinStyles } from './helpers.mjs';

for (const theme of ['', 'whale-dark', 'whale-auto-dark']) {
	for (const nested of [false, true]) {
		test(`authored surfaces keep readable text with ${theme || 'light'} and ${nested ? 'nested' : 'body'} skin markup`, async ({
			page,
		}) => {
			await page.emulateMedia({ colorScheme: 'dark' });
			const errors = [];
			page.on('pageerror', (error) => errors.push(error.message));
			const markup = await renderSkin({
				'html-title': 'Content colors',
				'html-body-content': `<div id="mw-content-text"><div class="mw-parser-output">
				<div id="formula" style="padding:10px;border:1px solid #aaa;background:#f8f9fa;text-align:center"><p><b>이자 = 이월잔액 × 수수료율</b> <a href="#source">출처</a></p>
				<div id="dark-box" style="background:rgb(30,30,30)"><p>Nested dark text</p><a href="#source">Source</a></div></div>
				<div style="background:#fff;color:#8b0000"><p id="warning">Authored warning</p></div>
				<table style="background:#f8f8f8"><tbody><tr><td id="authored-cell" style="color:#707070"><p>Authored cell</p></td></tr></tbody></table>
				<blockquote id="plain"><p>Plain quotation</p></blockquote><p id="plain-text">Plain text</p>
				<div id="transparent" style="background:transparent"><p>Transparent</p></div>
				</div></div>`,
			});
			await page.setContent(
				nested
					? `<body class="${theme}"><div class="Whale">${markup}</div></body>`
					: `<body class="Whale ${theme}">${markup}</body>`,
			);
			await page.addStyleTag({ content: await skinStyles() });
			await runtime(page);
			await page.addScriptTag({ path: 'js/content-colors.js' });
			await expect(page.locator('#formula')).toHaveCSS(
				'background-color',
				'rgb(248, 249, 250)',
			);
			await expect(page.locator('#formula > p')).toHaveCSS(
				'color',
				'rgb(32, 33, 34)',
			);
			await expect(page.locator('#formula > p a')).toHaveCSS(
				'color',
				'rgb(22, 94, 184)',
			);
			await expect(page.locator('#dark-box p')).toHaveCSS(
				'color',
				'rgb(224, 224, 224)',
			);
			await expect(page.locator('#dark-box a')).toHaveCSS(
				'color',
				'rgb(132, 201, 255)',
			);
			await expect(page.locator('#warning')).toHaveCSS(
				'color',
				'rgb(139, 0, 0)',
			);
			await expect(page.locator('#authored-cell p')).toHaveCSS(
				'color',
				'rgb(112, 112, 112)',
			);
			await expect(page.locator('#plain p')).toHaveCSS(
				'color',
				await page
					.locator('#plain-text')
					.evaluate((element) => getComputedStyle(element).color),
			);
			await expect(page.locator('#transparent')).not.toHaveClass(
				/whale-authored/,
			);
			await page.evaluate(() => {
				const formula = document.querySelector('#formula');
				formula.insertAdjacentHTML(
					'beforeend',
					'<div id="preview" style="background:white"><p>Preview</p></div>',
				);
				mw.hook('wikipage.content').fire([formula]);
				mw.hook('wikipage.content').fire([formula]);
			});
			await expect(page.locator('#preview p')).toHaveCSS(
				'color',
				'rgb(32, 33, 34)',
			);
			await page.locator('#formula > p a').click();
			await expect(page).toHaveURL(/#source$/);
			expect(errors).toEqual([]);
		});
	}
}
