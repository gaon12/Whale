import { expect, test } from '@playwright/test';
import { renderSkin, runtime, skinStyles } from './helpers.mjs';

const setup = async (page, { initialized = false, enabled = true } = {}) => {
	const markup = await renderSkin({
		'html-title': '표 정렬',
		'html-body-content': `<div id="mw-content-text"><table id="sorting" class="wikitable sortable"><thead><tr><th id="name" class="${initialized ? 'headerSort' : ''}">이름</th><th class="unsortable">설명</th></tr></thead><tbody><tr><td>문서</td><td>내용</td></tr></tbody></table></div>`,
	});
	await page.setContent(
		`<body class="Whale ${enabled ? 'whale-sortable-tables-enabled' : ''}">${markup}</body>`,
	);
	await page.addStyleTag({ content: await skinStyles() });
	await runtime(page);
	await page.evaluate(() => {
		Object.defineProperty(window, 'jQuery', {
			get() {
				throw new Error('Whale must not access the jQuery global.');
			},
		});
		window.mw.loader = {
			using() {
				throw new Error('Whale must not load a table sorting module.');
			},
		};
	});
	await page.addScriptTag({ path: 'js/table.js' });
};

for (const initialized of [false, true]) {
	test(`sort indicators follow core initialized ${initialized ? 'before' : 'after'} the skin`, async ({
		page,
	}) => {
		const errors = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await setup(page, { initialized });
		const header = page.locator('#name');
		if (!initialized) {
			await expect(header).not.toHaveAttribute('aria-sort');
			await header.evaluate((element) => element.classList.add('headerSort'));
		}
		await expect(header).toHaveAttribute('aria-sort', 'none');
		await expect(page.locator('#sorting')).toHaveAttribute(
			'data-whale-sortable',
			'ready',
		);
		await page.evaluate(() => {
			window.coreSortClicks = 0;
			document.getElementById('name').addEventListener('click', (event) => {
				window.coreSortClicks++;
				event.currentTarget.classList.toggle('headerSortUp');
			});
			for (let count = 0; count < 5; count++) {
				window.mw
					.hook('wikipage.content')
					.fire([document.getElementById('mw-content-text')]);
			}
		});
		await header.click();
		await expect(header).toHaveAttribute('aria-sort', 'ascending');
		expect(await page.evaluate(() => window.coreSortClicks)).toBe(1);
		await header.evaluate((element) => {
			element.classList.remove('headerSortUp');
			element.classList.add('headerSortDown');
		});
		await expect(header).toHaveAttribute('aria-sort', 'descending');
		await expect(page.locator('#sorting th.unsortable')).not.toHaveAttribute(
			'aria-sort',
		);
		expect(errors).toEqual([]);
	});
}

test('dynamic preview tables keep their own header state', async ({ page }) => {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await setup(page, { initialized: true });
	await page.evaluate(() => {
		const preview = document.createElement('div');
		preview.id = 'wikiPreview';
		preview.innerHTML = `<table class="sortable" id="outer"><thead><tr><th id="outer-header">외부</th></tr></thead><tbody><tr><td><table id="inner"><tr><th id="inner-header" class="headerSort headerSortDown">내부</th></tr></table></td></tr></tbody></table>`;
		document.body.append(preview);
		window.mw.hook('wikipage.content').fire([document.getElementById('outer')]);
	});
	await expect(page.locator('#inner-header')).not.toHaveAttribute('aria-sort');
	await expect(page.locator('#outer')).not.toHaveAttribute(
		'data-whale-sortable',
	);
	await page.locator('#outer-header').evaluate((element) => {
		element.classList.add('headerSort', 'headerSortUp');
	});
	await expect(page.locator('#outer-header')).toHaveAttribute(
		'aria-sort',
		'ascending',
	);
	await expect(page.locator('#name')).toHaveAttribute('aria-sort', 'none');
	expect(errors).toEqual([]);
});

test('disabled skin sorting leaves the core table untouched', async ({
	page,
}) => {
	await setup(page, { initialized: true, enabled: false });
	await expect(page.locator('#name')).not.toHaveAttribute('aria-sort');
	await expect(page.locator('#sorting')).not.toHaveClass(/whale-sortable/);
});
