import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [320, 768, 1440]) {
	test(`short URL field and copy button stay joined at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		const markup = await renderSkin({
			'html-title': 'Short URL example',
			'data-whale-short-url': {
				'has-short-url': true,
				'modal-title': 'Short URL',
				description: 'Copy this link to share the page.',
				'close-label': 'Close',
				'copy-label': 'Copy',
				url: 'https://wiki.example/s/abc123',
			},
		});
		await page.setContent(
			`<body class="Whale"><button id="open-short-url" style="margin-top:80px" data-whale-toggle="modal" data-whale-target="#whale-short-url-modal">Open short URL</button>${markup}</body>`,
		);
		await page.addStyleTag({ content: await skinStyles() });
		await page.evaluate(() => {
			window.mw = {
				message: (key) => ({ text: () => key }),
				cookie: { set: () => {} },
			};
		});
		await page.addScriptTag({ path: 'js/common.js' });
		await page.addScriptTag({ path: 'js/layout.js' });
		await page.locator('#open-short-url').click();

		const dialog = page.getByRole('dialog', { name: 'Short URL' });
		await expect(dialog).toBeVisible();
		// Read both boxes in one frame because the dialog moves while it opens.
		const [field, button] = await dialog
			.locator('.whale-short-url-value, .whale-short-url-copy')
			.evaluateAll((controls) =>
				controls.map((control) => control.getBoundingClientRect().toJSON()),
			);

		// The controls share one 1px border: side by side on desktop and
		// stacked on smaller screens.
		if (width >= 1024) {
			expect(button.x).toBeCloseTo(field.x + field.width - 1, 0);
			expect(button.y).toBeCloseTo(field.y, 0);
			expect(button.height).toBeCloseTo(field.height, 0);
		} else {
			expect(button.y).toBeCloseTo(field.y + field.height - 1, 0);
			expect(button.x).toBeCloseTo(field.x, 0);
			expect(button.width).toBeCloseTo(field.width, 0);
		}
	});
}
