import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [320, 390, 768, 890, 1023, 1440]) {
	test(`extension player frames keep their container dimensions at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 1000 });
		const markup = await renderSkin({
			'html-title': 'Embedded media',
			'html-body-content':
				'<div id="mw-content-text"><figure class="embedvideo"><div class="embedvideo-wrapper"><iframe class="embedvideo-player" title="Video player" srcdoc="Video player"></iframe></div></figure><p id="after">Text after the video</p><iframe id="ordinary" title="Ordinary frame" width="160" height="90" srcdoc="Ordinary frame"></iframe></div>',
		});
		await page.setContent(`<body class="Whale">${markup}</body>`);
		// The extension owns a responsive wrapper and a frame that fills it.
		await page.addStyleTag({
			content:
				'.embedvideo { width:640px; max-width:100%; margin:0; } .embedvideo-wrapper { position:relative; aspect-ratio:16/9; } .embedvideo-player { position:absolute; inset:0; width:100%; height:100%; border:0; }',
		});
		await page.addStyleTag({ content: await skinStyles() });
		const wrapper = await page.locator('.embedvideo-wrapper').boundingBox();
		const frame = await page.locator('.embedvideo-player').boundingBox();
		for (const key of ['x', 'y', 'width', 'height'])
			expect(Math.abs(frame[key] - wrapper[key])).toBeLessThan(1);
		const after = await page.locator('#after').boundingBox();
		expect(after.y).toBeGreaterThanOrEqual(frame.y + frame.height);
		const ordinary = page.locator('#ordinary');
		await expect(ordinary).toHaveCSS('width', '160px');
		await expect(ordinary).toHaveCSS('height', '90px');
		expect(
			await page.evaluate(
				() => document.body.scrollWidth > document.documentElement.clientWidth,
			),
		).toBe(false);
	});
}
