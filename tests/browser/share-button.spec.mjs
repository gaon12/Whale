import { expect, test } from '@playwright/test';
import { renderSkin, runtime } from './helpers.mjs';

test('the share button keeps its icon before and after copying', async ({
	page,
}) => {
	const markup = await renderSkin({
		'data-whale-content-tools': {
			'has-content-tools': true,
			'show-share': true,
			'share-label': 'Share',
			'html-share-icon': '<svg class="share-icon"></svg>',
		},
	});
	await page.setContent(`<body class="Whale">${markup}</body>`);
	await runtime(page);
	await page.evaluate(() => {
		const settings = {
			wgServer: 'https://wiki.example',
			wgTitle: 'Example',
			wgSiteName: 'Whale',
		};
		mw.config.get = (name) => settings[name];
		mw.msg = (key) => key;
		whale.closest = (target, selector) => target.closest(selector);
		whale.copyText = async () => true;
		// Use the copy action even when this browser has a share window.
		Object.defineProperty(navigator, 'share', { value: undefined });
	});
	await page.addScriptTag({ path: 'js/share-button.js' });

	const button = page.locator('.tools-share');
	await button.click();
	await expect(button).toHaveText('whale-share-copied');
	await expect(button.locator('.share-icon')).toHaveCount(1);
	await expect(button).toHaveText('Share');
	await expect(button.locator('.share-icon')).toHaveCount(1);
});
