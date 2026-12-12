import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

// SyntaxHighlight gives its wrapper a background and a block formatting context.
// Load these rules last to also cover extension styles loaded after the skin.
const syntaxHighlightStyles = `
.mw-highlight { background: #f8f8f8; }
div.mw-highlight { position: relative; display: flow-root; margin: 1em 0; }
.mw-highlight pre { margin: 0; tab-size: 4; }
.mw-content-ltr.mw-highlight-lines pre { padding-left: 3.5em; box-shadow: inset 2.75em 0 0 #eaecf0; }
.mw-content-rtl.mw-highlight-lines pre { padding-right: 3.5em; box-shadow: inset -2.75em 0 0 #eaecf0; }
.mw-highlight .linenos { position: absolute; box-sizing: border-box; width: 2.75em; padding: 0 5px; white-space: pre; }
.mw-content-ltr.mw-highlight .linenos { left: 0; text-align: right; margin-right: 4px; }
.mw-content-rtl.mw-highlight .linenos { right: 0; text-align: left; margin-left: 4px; }
.mw-highlight .linenos::before { content: attr(data-line); }
.mw-highlight .hll { display: block; background-color: #ffffcc; }
.mw-content-ltr.mw-highlight-lines pre .hll { margin-left: -3.5em; padding-left: 3.5em; }
.mw-content-rtl.mw-highlight-lines pre .hll { margin-right: -3.5em; padding-right: 3.5em; }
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
	for (const direction of ['ltr', 'rtl']) {
		for (const dark of [false, true]) {
			test(`wrap controls keep source text and line numbers at ${width}px, ${direction}, dark ${dark}`, async ({
				page,
			}) => {
				await page.setViewportSize({ width, height: 844 });
				const longLine = `\tconst payload = "${'abcdefgh'.repeat(100)}";`;
				const blocks = ['source', 'article', 'plain']
					.map((id) => {
						const number =
							id === 'plain'
								? ''
								: '<span class="linenos" data-line="100"></span>';
						const linked =
							id === 'source'
								? `<a href="#source-line-100">${number}</a>`
								: number;
						return `<div id="wrap-${id}" class="mw-highlight mw-highlight-lang-javascript ${id === 'plain' ? '' : 'mw-highlight-lines'} mw-content-${direction}" dir="${direction}"><pre><span></span><span id="${id}-line-100" class="hll">${linked}<span class="code-token">${longLine}</span>\n</span></pre></div>`;
					})
					.join('');
				const markup = await renderSkin({
					'html-title': 'Wrapping code',
					'html-body-content': `<div id="mw-content-text">${blocks}</div>`,
				});
				await page.setContent(
					`<body class="Whale ${dark ? 'whale-dark' : ''}">${markup}</body>`,
				);
				await page.addStyleTag({ content: await skinStyles() });
				await page.addStyleTag({ content: syntaxHighlightStyles });
				await installCopyControls(page);
				for (const id of ['source', 'article', 'plain']) {
					const block = page.locator(`#wrap-${id}`);
					const pre = block.locator('pre');
					const original = await pre.textContent();
					const originalHeight = await pre.evaluate(
						(node) => node.clientHeight,
					);
					const wrap = block.getByRole('button', { name: 'whale-code-wrap' });
					await expect(wrap).toHaveAttribute('aria-pressed', 'false');
					await wrap.focus();
					await page.keyboard.press('Enter');
					await expect(wrap).toHaveAttribute('aria-pressed', 'true');
					const wrapped = await pre.evaluate((node) => {
						const hll = node.querySelector('.hll').getBoundingClientRect();
						const code = node
							.querySelector('.code-token')
							.getBoundingClientRect();
						return {
							overflow: node.scrollWidth - node.clientWidth,
							height: node.clientHeight,
							left: code.left - hll.left,
							right: hll.right - code.right,
						};
					});
					expect(wrapped.overflow).toBeLessThanOrEqual(1);
					expect(wrapped.height).toBeGreaterThan(originalHeight);
					expect(wrapped.left).toBeGreaterThanOrEqual(-1);
					expect(wrapped.right).toBeGreaterThanOrEqual(-1);
					await expect(block.locator(`#${id}-line-100`)).toHaveCount(1);
					expect(await pre.textContent()).toBe(original);
					await block.locator('.whale-code-copy').click();
					expect(await page.evaluate(() => window.lastCopiedCode)).toBe(
						original,
					);
					await wrap.click();
					await expect(wrap).toHaveAttribute('aria-pressed', 'false');
					expect(
						await pre.evaluate((node) => node.scrollWidth > node.clientWidth),
					).toBe(true);
					expect(await pre.evaluate((node) => node.clientHeight)).toBe(
						originalHeight,
					);
				}
				await page.locator('#wrap-source .whale-code-wrap').click();
				await expect(
					page.locator('#wrap-article .whale-code-wrap'),
				).toHaveAttribute('aria-pressed', 'false');
				await page.locator('#wrap-source a .linenos').click();
				await expect(page).toHaveURL(/#source-line-100$/);
			});
		}
	}
}

for (const width of [390, 1440]) {
	for (const [theme, osDark, dark] of [
		['', true, false],
		['whale-dark', false, true],
		['whale-auto-dark', false, false],
		['whale-auto-dark', true, true],
	]) {
		test(`compact code design follows ${theme || 'light'} with OS dark ${osDark} at ${width}px`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 844 });
			await page.emulateMedia({ colorScheme: osDark ? 'dark' : 'light' });
			const markup = await renderSkin({
				'html-title': 'Code design',
				'html-body-content': `<div id="mw-content-text"><div class="mw-highlight mw-highlight-lang-typescript mw-highlight-lines mw-content-ltr" dir="ltr">
<pre><span class="hll"><span class="linenos" data-line="1"></span><span class="kd">const</span> value = <span class="s2">"text"</span>;
</span><span class="linenos" data-line="2"></span><span class="c1">// A readable comment.</span></pre></div></div>`,
			});
			await page.setContent(`<body class="Whale ${theme}">${markup}</body>`);
			await page.addStyleTag({ content: await skinStyles() });
			await page.addStyleTag({ content: syntaxHighlightStyles });
			await installCopyControls(page);
			const block = page.locator('.whale-code-block');
			await expect(block).toHaveCSS('border-radius', '10px');
			await expect(block).toHaveCSS(
				'background-color',
				dark ? 'rgb(14, 14, 17)' : 'rgb(255, 255, 255)',
			);
			await expect(block.locator('.whale-code-toolbar')).toHaveCSS(
				'min-height',
				'38px',
			);
			await expect(block.locator('pre')).toHaveCSS('box-shadow', 'none');
			await expect(block.locator('pre')).toHaveCSS('font-size', '13px');
			await expect(block.locator('.kd')).toHaveCSS(
				'color',
				dark ? 'rgb(244, 114, 182)' : 'rgb(190, 24, 93)',
			);
			await expect(block.locator('.hll')).toHaveCSS(
				'background-color',
				dark ? 'rgb(73, 72, 62)' : 'rgb(255, 255, 204)',
			);
			await expect(block.locator('.hll')).toHaveCSS('box-shadow', 'none');
			await expect(block.locator('.linenos').first()).toHaveCSS(
				'font-weight',
				'600',
			);
			const numberContrast = await block.evaluate((node) => {
				const luminance = (color) => {
					const channels = color
						.match(/[\d.]+/g)
						.slice(0, 3)
						.map(Number)
						.map((value) => {
							const channel = value / 255;
							return channel <= 0.04045
								? channel / 12.92
								: ((channel + 0.055) / 1.055) ** 2.4;
						});
					return (
						channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
					);
				};
				return [...node.querySelectorAll('.linenos')].map((number) => {
					const background = number.closest('.hll') || node;
					const values = [
						luminance(getComputedStyle(number).color),
						luminance(getComputedStyle(background).backgroundColor),
					].sort((a, b) => b - a);
					return (values[0] + 0.05) / (values[1] + 0.05);
				});
			});
			for (const contrast of numberContrast)
				expect(contrast).toBeGreaterThanOrEqual(4.5);
			const copy = block.locator('.whale-code-copy');
			await copy.focus();
			await expect(copy).toHaveCSS('outline-style', 'solid');
			const initialIcon = await copy.evaluate(
				(el) => getComputedStyle(el, '::before').maskImage,
			);
			await page.keyboard.press('Space');
			await expect(copy).toHaveAttribute(
				'data-whale-code-copy-state',
				'copied',
			);
			const checkedIcon = await copy.evaluate(
				(el) => getComputedStyle(el, '::before').maskImage,
			);
			expect(checkedIcon).not.toBe('none');
			expect(checkedIcon).not.toBe(initialIcon);
			await expect(copy).not.toHaveAttribute(
				'data-whale-code-copy-state',
				/.+/,
			);
			expect(
				await copy.evaluate((el) => getComputedStyle(el, '::before').maskImage),
			).toBe(initialIcon);
			await page.emulateMedia({ reducedMotion: 'reduce' });
			const motion = await copy.evaluate((el) =>
				getComputedStyle(el)
					.transitionDuration.split(',')
					.map(Number.parseFloat),
			);
			expect(Math.max(...motion)).toBeLessThanOrEqual(0.001);
		});
	}
}

for (const width of [390, 1440]) {
	for (const dark of [false, true]) {
		for (const enhanced of [false, true]) {
			for (const direction of ['ltr', 'rtl']) {
				test(`long highlighted lines stay covered at ${width}px in ${dark ? 'dark' : 'light'}, ${direction}, copy controls ${enhanced}`, async ({
					page,
				}) => {
					await page.setViewportSize({ width, height: 844 });
					const longLine = `const payload = "${'abcdef'.repeat(80)}";`;
					const blocks = ['numbered', 'unnumbered']
						.map((id) => {
							const lines = [longLine, 'short();']
								.map((text, index) => {
									const number =
										id === 'numbered'
											? `<span class="linenos" data-line="${100 + index}"></span>`
											: '';
									return `<span class="hll">${number}<span class="code-token">${text}</span>\n</span>`;
								})
								.join('');
							return `<div id="${id}" class="mw-highlight mw-highlight-lang-javascript ${id === 'numbered' ? 'mw-highlight-lines' : ''} mw-content-${direction}" dir="${direction}"><pre><span></span>${lines}</pre></div>`;
						})
						.join('');
					const markup = await renderSkin({
						'html-title': 'Highlighted code',
						'html-body-content': `<div id="mw-content-text">${blocks}</div>`,
					});
					await page.setContent(
						`<body class="Whale ${dark ? 'whale-dark' : ''}">${markup}</body>`,
					);
					await page.addStyleTag({ content: await skinStyles() });
					await page.addStyleTag({ content: syntaxHighlightStyles });
					if (enhanced) {
						await installCopyControls(page);
					}
					for (const id of ['numbered', 'unnumbered']) {
						const pre = page.locator(`#${id} pre`);
						const coverage = () =>
							pre.evaluate((node) => {
								const highlights = [...node.querySelectorAll('.hll')];
								const long = highlights[0].getBoundingClientRect();
								const code = highlights[0]
									.querySelector('.code-token')
									.getBoundingClientRect();
								const short = highlights[1].getBoundingClientRect();
								const style = getComputedStyle(node);
								return {
									left: code.left - long.left,
									right: long.right - code.right,
									shortWidth: short.width,
									contentWidth:
										node.clientWidth -
										Number.parseFloat(style.paddingLeft) -
										Number.parseFloat(style.paddingRight),
									lineHeight: Number.parseFloat(style.lineHeight),
									height: short.height,
									advance: short.top - long.top,
								};
							});
						for (const scrolled of [false, true]) {
							if (scrolled) {
								await pre.evaluate((node) => {
									node.scrollLeft =
										getComputedStyle(node).direction === 'rtl'
											? -node.scrollWidth
											: node.scrollWidth;
								});
								expect(
									await pre.evaluate((node) => Math.abs(node.scrollLeft)),
								).toBeGreaterThan(0);
							}
							const measured = await coverage();
							expect(measured.left).toBeGreaterThanOrEqual(-1);
							expect(measured.right).toBeGreaterThanOrEqual(-1);
							expect(measured.shortWidth).toBeGreaterThanOrEqual(
								measured.contentWidth - 1,
							);
							expect(
								Math.abs(measured.height - measured.lineHeight),
							).toBeLessThan(1);
							expect(
								Math.abs(measured.advance - measured.lineHeight),
							).toBeLessThan(1);
						}
					}
					expect(
						await page.evaluate(
							() => document.documentElement.scrollWidth > innerWidth,
						),
					).toBe(false);
					if (enhanced) {
						await page.locator('#numbered .whale-code-copy').click();
						expect(await page.evaluate(() => window.lastCopiedCode)).toBe(
							`${longLine}\nshort();\n`,
						);
					}
				});
			}
		}
	}
}

for (const width of [390, 1440]) {
	for (const dark of [false, true]) {
		for (const enhanced of [false, true]) {
			for (const direction of ['ltr', 'rtl']) {
				test(`numbered source and article code stay separate at ${width}px in ${dark ? 'dark' : 'light'}, ${direction}, copy controls ${enhanced}`, async ({
					page,
				}) => {
					await page.setViewportSize({ width, height: 844 });
					const longLine = `const payload = "${'abcdef'.repeat(80)}";`;
					const blocks = ['source', 'article']
						.map((id) => {
							const lines = ['const answer = 42;', longLine]
								.map((text, index) => {
									const number = `<span class="linenos" data-line="${100 + index}"></span>`;
									const code = `<span class="code-token">${text}</span>\n`;
									return id === 'source'
										? `<span id="source-line-${index}"><a href="#source-line-${index}">${number}</a>${code}</span>`
										: number + code;
								})
								.join('');
							return `<div id="${id}" class="mw-highlight mw-highlight-lang-javascript mw-highlight-lines mw-content-${direction}" dir="${direction}"><pre><span></span>${lines}</pre></div>`;
						})
						.join('');
					const markup = await renderSkin({
						'html-title': 'Numbered code',
						'html-body-content': `<div id="mw-content-text">${blocks}</div>`,
					});
					await page.setContent(
						`<body class="Whale ${dark ? 'whale-dark' : ''}">${markup}</body>`,
					);
					await page.addStyleTag({ content: await skinStyles() });
					await page.addStyleTag({ content: syntaxHighlightStyles });
					if (enhanced) {
						await installCopyControls(page);
					}
					await page
						.locator('#source a[href="#source-line-0"] .linenos')
						.click();
					await expect(page).toHaveURL(/#source-line-0$/);
					for (const id of ['source', 'article']) {
						const pre = page.locator(`#${id} pre`);
						const gap = () =>
							pre.evaluate((node) => {
								const number = node
									.querySelector('.linenos')
									.getBoundingClientRect();
								const code = node
									.querySelector('.code-token')
									.getBoundingClientRect();
								return getComputedStyle(node).direction === 'rtl'
									? number.left - code.right
									: code.left - number.right;
							});
						const before = await gap();
						expect(before).toBeGreaterThan(5);
						await pre.evaluate((node) => {
							node.scrollLeft =
								getComputedStyle(node).direction === 'rtl'
									? -node.scrollWidth
									: node.scrollWidth;
						});
						expect(
							await pre.evaluate((node) => Math.abs(node.scrollLeft)),
						).toBeGreaterThan(0);
						expect(await gap()).toBeCloseTo(before, 1);
					}
					expect(
						await page.evaluate(
							() => document.documentElement.scrollWidth > innerWidth,
						),
					).toBe(false);
					if (enhanced) {
						await page.locator('#source .whale-code-copy').click();
						expect(await page.evaluate(() => window.lastCopiedCode)).toBe(
							`const answer = 42;\n${longLine}\n`,
						);
					}
				});
			}
		}
	}
}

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
					const buttonBounds = await block
						.locator('.whale-code-copy')
						.boundingBox();
					expect(labelBounds.x + labelBounds.width).toBeLessThanOrEqual(
						buttonBounds.x,
					);
					await block.locator('.whale-code-copy').click();
					await expect(block.locator('.whale-code-copy')).toHaveText(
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
		await expect(surface.locator('.whale-code-copy')).toHaveText(
			'whale-code-copy',
		);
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
	await split.locator('.whale-code-copy').click();
	await expect(split.locator('.whale-code-copy')).toHaveText(
		'whale-code-copied',
	);
	expect(await page.evaluate(() => window.lastCopiedCode)).toBe(
		'print("updated preview")',
	);
	await expect(viewer.locator('pre')).toHaveText('const answer = 42;');
});
