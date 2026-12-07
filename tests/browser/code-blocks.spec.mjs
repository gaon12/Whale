import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

// SyntaxHighlight gives its wrapper a background and a block formatting context.
// Load these rules last to also cover extension styles loaded after the skin.
const syntaxHighlightStyles = `
.mw-highlight { background: #f8f8f8; }
div.mw-highlight { position: relative; display: flow-root; margin: 1em 0; }
.mw-highlight pre { margin: 0; tab-size: 4; }
`;

const installCopyControls = async (page) => {
	await page.evaluate(() => {
		const contentHooks = [];
		window.mw = {
			message: (key) => ({ text: () => key }),
			hook: () => ({ add: (callback) => contentHooks.push(callback) }),
		};
		window.updateCodePreview = (content) => {
			for (const callback of contentHooks) {
				callback([content]);
			}
		};
	});
	await page.addScriptTag({ path: 'js/common.js' });
	await page.evaluate(() => {
		window.whale.copyText = async (text) => {
			window.lastCopiedCode = text;
			return true;
		};
	});
	await page.addScriptTag({ path: 'js/code-copy.js' });
};

for (const width of [390, 1440]) {
	for (const dark of [false, true]) {
		for (const enhanced of [false, true]) {
			test(`SyntaxHighlight has no empty strips at ${width}px in ${dark ? 'dark' : 'light'} with copy controls ${enhanced ? 'on' : 'off'}`, async ({
				page,
			}) => {
				await page.setViewportSize({ width, height: 844 });
				const markup = await renderSkin({
					'html-title': 'Code blocks',
					'html-body-content': `<div id="mw-content-text"><div class="mw-parser-output">
						<div class="mw-highlight mw-highlight-lang-javascript" id="highlighted"><pre><span class="kd">const</span> answer = 42;
console.log(answer);</pre></div>
						<div class="mw-highlight mw-highlight-lang-python mw-highlight-lines mw-content-ltr" id="numbered"><pre><span class="linenos" data-line="1"></span>print("hello")
<span class="linenos" data-line="2"></span>print("world")</pre></div>
						<pre id="plain">plain preformatted text</pre>
					</div></div>`,
				});
				await page.setContent(
					`<body class="Whale ${dark ? 'whale-dark' : ''}">${markup}</body>`,
				);
				await page.addStyleTag({ content: await skinStyles() });
				await page.addStyleTag({ content: syntaxHighlightStyles });
				if (enhanced) {
					await installCopyControls(page);
				}
				for (const id of ['highlighted', 'numbered']) {
					const block = page.locator(`#${id}`);
					const gaps = await block.evaluate((node) => {
						const pre = node.querySelector('pre');
						const toolbar = node.querySelector('.whale-code-toolbar');
						const outer = node.getBoundingClientRect();
						const code = pre.getBoundingClientRect();
						const style = getComputedStyle(node);
						return {
							top:
								code.top -
								(toolbar?.getBoundingClientRect().bottom ??
									outer.top + Number.parseFloat(style.borderTopWidth)),
							bottom:
								outer.bottom -
								Number.parseFloat(style.borderBottomWidth) -
								code.bottom,
						};
					});
					expect(Math.abs(gaps.top)).toBeLessThan(1);
					expect(Math.abs(gaps.bottom)).toBeLessThan(1);
					await expect(block.locator('.whale-code-copy')).toHaveCount(
						enhanced ? 1 : 0,
					);
				}
				if (enhanced) {
					const block = page.locator('#highlighted');
					const language = block.locator('.whale-code-language');
					await expect(language).toHaveText('JavaScript');
					await expect(
						page.locator('#numbered .whale-code-language'),
					).toHaveText('Python');
					await expect(page.locator('#plain .whale-code-language')).toHaveCount(
						0,
					);
					const labelBounds = await language.boundingBox();
					const buttonBounds = await block.getByRole('button').boundingBox();
					expect(labelBounds.x + labelBounds.width).toBeLessThanOrEqual(
						buttonBounds.x,
					);
					await block.getByRole('button').click();
					await expect(block.getByRole('button')).toHaveText(
						'whale-code-copied',
					);
					expect(await page.evaluate(() => window.lastCopiedCode)).toBe(
						'const answer = 42;\nconsole.log(answer);',
					);
				} else {
					await expect(page.locator('#plain')).toHaveCSS('margin-top', '16px');
					await expect(page.locator('#plain')).toHaveCSS(
						'margin-bottom',
						'16px',
					);
				}
			});
		}
	}
}

test('viewer and editor previews share copy controls after the split preview updates', async ({
	page,
}) => {
	const code =
		'<div class="mw-highlight mw-highlight-lang-javascript"><pre>const answer = 42;</pre></div>';
	const markup = await renderSkin({
		'html-title': 'Code previews',
		'html-body-content': `<div id="mw-content-text">
			<div id="viewer" class="mw-parser-output">${code}</div>
			<div id="wikiPreview"><div class="mw-parser-output">${code}</div></div>
			<div class="CodeMirror"><pre>const sourceEditorLine = 42;</pre></div>
			<div class="ext-WikiEditor-realtimepreview-preview"><div class="mw-parser-output">${code}</div></div>
		</div>`,
	});
	await page.setContent(`<body class="Whale">${markup}</body>`);
	await page.addStyleTag({ content: await skinStyles() });
	await page.addStyleTag({ content: syntaxHighlightStyles });
	await installCopyControls(page);
	await expect(page.locator('.CodeMirror > pre')).toHaveCount(1);
	await expect(page.locator('.CodeMirror .whale-code-toolbar')).toHaveCount(0);
	const viewer = page.locator('#viewer');
	const full = page.locator('#wikiPreview');
	const split = page.locator('.ext-WikiEditor-realtimepreview-preview');
	for (const surface of [viewer, full, split]) {
		await expect(surface.locator('.whale-code-toolbar')).toHaveCount(1);
		await expect(surface.locator('.whale-code-language')).toHaveText(
			'JavaScript',
		);
		await expect(surface.getByRole('button')).toHaveText('whale-code-copy');
	}
	const toolbarHtml = await viewer.locator('.whale-code-toolbar').innerHTML();
	expect(await full.locator('.whale-code-toolbar').innerHTML()).toBe(
		toolbarHtml,
	);
	expect(await split.locator('.whale-code-toolbar').innerHTML()).toBe(
		toolbarHtml,
	);
	await split.evaluate((node) => {
		node.innerHTML =
			'<div class="mw-parser-output"><div class="mw-highlight mw-highlight-lang-python"><pre>print("updated preview")</pre></div></div>';
		window.updateCodePreview(node);
		window.updateCodePreview(node);
	});
	await expect(split.locator('.whale-code-toolbar')).toHaveCount(1);
	await expect(split.locator('.whale-code-language')).toHaveText('Python');
	await split.getByRole('button').click();
	await expect(split.getByRole('button')).toHaveText('whale-code-copied');
	expect(await page.evaluate(() => window.lastCopiedCode)).toBe(
		'print("updated preview")',
	);
	await expect(viewer.locator('pre')).toHaveText('const answer = 42;');
});
