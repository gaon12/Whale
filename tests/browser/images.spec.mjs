import { expect, test } from '@playwright/test';
import { runtime, skinStyles } from './helpers.mjs';

test('direct images, nested images and content-hook roots receive identical preparation', async ({
	page,
}) => {
	await page.setContent(
		'<main id="mw-content-text"></main><aside><img id="outside"></aside>',
	);
	await runtime(page);
	await page.addScriptTag({ path: 'js/lazy-images.js' });
	await page.evaluate(() => {
		const root = document.getElementById('mw-content-text');
		const image = document.createElement('img');
		image.id = 'direct';
		root.append(image);
		const wrapper = document.createElement('div');
		wrapper.innerHTML = '<img id="nested">';
		root.append(wrapper);
		mw.hook('wikipage.content').fire([image]);
	});
	for (const id of ['direct', 'nested']) {
		await expect(page.locator(`#${id}`)).toHaveAttribute('loading', 'lazy');
		await expect(page.locator(`#${id}`)).toHaveAttribute('decoding', 'async');
		await expect(page.locator(`.whale-lazy-image-shell #${id}`)).toHaveCount(1);
	}
	await expect(page.locator('.whale-lazy-image-shell')).toHaveCount(2);
	await expect(page.locator('#outside')).not.toHaveAttribute('loading');
	await page.locator('#direct').dispatchEvent('load');
	await expect(page.locator('.whale-lazy-image-shell.is-loading')).toHaveCount(
		1,
	);
});

test('an image that already failed does not get an endless placeholder', async ({
	page,
}) => {
	await page.setContent(
		'<main id="mw-content-text"><img id="broken" width="100" height="80" src="data:image/png;base64,AAAA"></main>',
	);
	await page.waitForFunction(() => document.getElementById('broken').complete);
	await runtime(page);
	await page.addScriptTag({ path: 'js/lazy-images.js' });
	await expect(page.locator('.whale-lazy-image-shell')).toHaveCount(0);
});

test('explicit eager loading survives repeated content preparation', async ({
	page,
}) => {
	await page.setContent(
		'<main id="mw-content-text"><img id="lead" loading="eager"></main>',
	);
	await runtime(page);
	await page.addScriptTag({ path: 'js/lazy-images.js' });
	await page.evaluate(() =>
		mw.hook('wikipage.content').fire([document.getElementById('lead')]),
	);
	await expect(page.locator('#lead')).toHaveAttribute('loading', 'eager');
	await expect(page.locator('.whale-lazy-image-shell')).toHaveCount(1);
});

test('EmbedVideo keeps ownership of initial and dynamically inserted thumbnail pictures', async ({
	page,
}) => {
	await page.setContent(
		'<main id="mw-content-text"><figure class="embedvideo"><div class="embedvideo-consent"><picture class="embedvideo-thumbnail"><img id="initial" loading="lazy"></picture></div></figure></main>',
	);
	await runtime(page);
	await page.addScriptTag({ path: 'js/lazy-images.js' });
	await page.evaluate(() => {
		const picture = document.createElement('picture');
		picture.className = 'embedvideo-thumbnail';
		picture.innerHTML = '<img id="dynamic" loading="eager">';
		document.querySelector('.embedvideo-consent').append(picture);
		mw.hook('wikipage.content').fire([picture]);
	});
	await expect(page.locator('.embedvideo-consent > picture > img')).toHaveCount(
		2,
	);
	await expect(page.locator('.whale-lazy-image-shell')).toHaveCount(0);
	await expect(page.locator('#initial')).toHaveAttribute('loading', 'lazy');
	await expect(page.locator('#dynamic')).toHaveAttribute('loading', 'eager');
	await expect(page.locator('#dynamic')).not.toHaveAttribute('decoding');
});

for (const width of [390, 1440]) {
	for (const theme of ['light', 'dark', 'auto-dark']) {
		test(`transparent images release their placeholders at ${width}px in ${theme}`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 1000 });
			await page.emulateMedia({ colorScheme: 'dark' });
			await page.setContent(
				`<body class="Whale ${theme === 'light' ? '' : `whale-${theme}`}"><div class="content-wrapper"><div class="whale-content"><main id="mw-content-text" class="whale-content-main"></main></div></div></body>`,
			);
			await page.addStyleTag({ content: await skinStyles() });
			await runtime(page);
			await page.addScriptTag({ path: 'js/lazy-images.js' });
			await page.evaluate(() => {
				const root = document.getElementById('mw-content-text');
				for (const [id, width, height, picture] of [
					['svg', 160, 80, false],
					['png', 160, 80, false],
					['short', 32, 16, false],
					['mismatch', 160, 160, false],
					['fluid', null, null, false],
					['picture', 160, 80, true],
				]) {
					const row = document.createElement('div');
					const image = document.createElement('img');
					image.id = id;
					image.loading = 'eager';
					if (width) {
						image.width = width;
						image.height = height;
					}
					if (picture) {
						const target = document.createElement('picture');
						target.append(image);
						row.append(target);
					} else {
						row.append(image);
					}
					root.append(row);
				}
				mw.hook('wikipage.content').fire([root]);
			});
			const shells = page.locator('.whale-lazy-image-shell');
			await expect(shells).toHaveCount(6);
			await expect(shells.first()).toHaveCSS(
				'background-color',
				theme === 'light' ? 'rgb(238, 240, 243)' : 'rgb(44, 49, 54)',
			);
			await expect(shells.first()).toHaveCSS('min-height', '32px');
			await page.evaluate(() => {
				const svg = (width) =>
					`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="80"><circle cx="80" cy="40" r="25" fill="blue"/></svg>`)}`;
				const canvas = document.createElement('canvas');
				canvas.width = 160;
				canvas.height = 80;
				canvas.getContext('2d').fillRect(55, 15, 50, 50);
				for (const image of document.querySelectorAll('img')) {
					image.src =
						image.id === 'png'
							? canvas.toDataURL()
							: svg(image.id === 'fluid' ? 400 : 160);
				}
			});
			await expect(
				page.locator('.whale-lazy-image-shell.is-loaded'),
			).toHaveCount(6);
			for (const shell of await shells.all()) {
				await expect(shell).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
				const image = shell.locator('img');
				expect(
					await image.evaluate((image) => image.naturalWidth),
				).toBeGreaterThan(0);
				const shellBox = await shell.boundingBox();
				const imageBox = await image.boundingBox();
				expect(Math.abs(shellBox.height - imageBox.height)).toBeLessThan(0.5);
				expect(Math.abs(shellBox.width - imageBox.width)).toBeLessThan(0.5);
			}
			const fluidBox = await page.locator('#fluid').boundingBox();
			expect(fluidBox.width).toBeGreaterThan(288);
		});
	}
}
