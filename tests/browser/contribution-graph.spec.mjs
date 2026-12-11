import { expect, test } from '@playwright/test';
import { renderSkin, runtime, skinStyles } from './helpers.mjs';

const setup = async (
	page,
	{ width = 1440, dark = false, script = true } = {},
) => {
	await page.setViewportSize({ width, height: 1000 });
	const days = [{ 'is-empty': true }];
	for (let index = 0; index < 365; index++) {
		const date = new Date(Date.UTC(2026, 0, index + 1))
			.toISOString()
			.slice(0, 10);
		const count = index % 5;
		days.push({
			level: `whale-contrib-level-${count}`,
			label: `${date}에 편집 ${count}회`,
		});
	}
	while (days.length % 7) days.push({ 'is-empty': true });
	const markup = await renderSkin({
		'html-title': '사용자:Example',
		'data-whale-user-contribution-graph': {
			'has-user-contribution-graph': true,
			title: 'Example의 기여도',
			summary: '최근 365일 동안 편집 24회',
			weeks: Array.from({ length: days.length / 7 }, (_, index) => ({
				days: days.slice(index * 7, index * 7 + 7),
			})),
			legend: [{ level: 'whale-contrib-level-0' }],
		},
		'html-body-content':
			'<div id="mw-content-text"><h2 id="article-section">소개</h2><p>사용자 소개입니다.</p></div>',
	});
	await page.setContent(
		`<body class="Whale whale-heading-anchors-enabled${dark ? ' whale-dark' : ''}">${markup}</body>`,
	);
	await page.addStyleTag({ content: await skinStyles() });
	await runtime(page);
	if (script) await page.addScriptTag({ path: 'js/contribution-graph.js' });
};

test('the contribution title labels its region without becoming an article heading', async ({
	page,
}) => {
	await setup(page);
	const graph = page.getByRole('region', { name: 'Example의 기여도' });
	await expect(graph).toBeVisible();
	await expect(
		graph.locator('h1, h2, h3, h4, h5, h6, .mw-heading'),
	).toHaveCount(0);
	await expect(graph.locator('.whale-contrib-graph-title')).toHaveCSS(
		'font-weight',
		'700',
	);
	await page.evaluate(() => {
		mw.msg = (key) => key;
	});
	await page.addScriptTag({ path: 'js/heading-anchors.js' });
	await expect(
		graph.locator('.whale-heading-anchor, .whale-section-toggle'),
	).toHaveCount(0);
	await expect(
		page.locator('#article-section .whale-heading-anchor'),
	).toHaveCount(1);
});

for (const width of [390, 1440]) {
	for (const dark of [false, true]) {
		test(`hover shows daily counts without clipping at ${width}px in ${dark ? 'dark' : 'light'} mode`, async ({
			page,
		}) => {
			const errors = [];
			page.on('pageerror', (error) => errors.push(error.message));
			await setup(page, { width, dark });
			const days = page.locator('.whale-contrib-grid button');
			const tooltip = page.getByRole('tooltip');
			await days.first().hover();
			await expect(tooltip).toHaveText('2026-01-01에 편집 0회');
			await expect(tooltip).toBeVisible();
			await expect(days.first()).toHaveAttribute(
				'aria-describedby',
				await tooltip.getAttribute('id'),
			);
			await expect(days.first()).not.toHaveAttribute('title');
			await days.nth(4).hover();
			await expect(tooltip).toHaveText('2026-01-05에 편집 4회');
			await expect(days.first()).not.toHaveAttribute('aria-describedby');
			await days.last().scrollIntoViewIfNeeded();
			await page.evaluate(() => new Promise(requestAnimationFrame));
			await days.last().hover();
			await expect(tooltip).toHaveText('2026-12-31에 편집 4회');
			const box = await tooltip.boundingBox();
			expect(box.x).toBeGreaterThanOrEqual(8);
			expect(box.x + box.width).toBeLessThanOrEqual(width - 8);
			const cell = await days.last().boundingBox();
			expect(box.y + box.height).toBeLessThan(cell.y);
			await page.keyboard.press('Escape');
			await expect(tooltip).toBeHidden();
			await expect(days.last()).not.toHaveAttribute('aria-describedby');
			await days.last().hover();
			await page.locator('.whale-contrib-legend .whale-contrib-day').hover();
			await expect(tooltip).toBeHidden();
			expect(errors).toEqual([]);
		});
	}
}

test('one Tab stop and arrow keys expose daily labels to keyboard users', async ({
	page,
}) => {
	await setup(page, { width: 390 });
	const days = page.locator('.whale-contrib-grid button');
	const tooltip = page.getByRole('tooltip');
	await expect(
		page.locator('.whale-contrib-grid button[tabindex="0"]'),
	).toHaveCount(1);
	await days.first().focus();
	await expect(tooltip).toHaveText('2026-01-01에 편집 0회');
	for (const [key, index] of [
		['ArrowDown', 1],
		['ArrowRight', 8],
		['ArrowUp', 7],
		['ArrowLeft', 0],
		['End', 364],
		['Home', 0],
	]) {
		await page.keyboard.press(key);
		await expect(days.nth(index)).toBeFocused();
		await expect(tooltip).toBeVisible();
		await expect(tooltip).toHaveText(
			await days.nth(index).getAttribute('aria-label'),
		);
	}
	await page.keyboard.press('Escape');
	await expect(tooltip).toBeHidden();
	await page.keyboard.press('Tab');
	await expect(days.first()).not.toBeFocused();
	await expect(tooltip).toBeHidden();
});

test('scrolling and resizing dismiss the tooltip and padding cells do not show one', async ({
	page,
}) => {
	await setup(page, { width: 390 });
	const day = page.locator('.whale-contrib-grid button').first();
	const tooltip = page.getByRole('tooltip');
	await day.hover();
	await expect(tooltip).toBeVisible();
	await page.locator('.whale-contrib-grid').evaluate((grid) => {
		grid.scrollLeft = 100;
	});
	await expect(tooltip).toBeHidden();
	await page.locator('.whale-contrib-grid button').nth(70).hover();
	await expect(tooltip).toBeVisible();
	await page.setViewportSize({ width: 768, height: 1000 });
	await expect(tooltip).toBeHidden();
	await page.locator('.whale-contrib-empty').first().hover();
	await expect(tooltip).toBeHidden();
});

test('native labels remain available without JavaScript', async ({ page }) => {
	await setup(page, { script: false });
	await expect(
		page.locator('.whale-contrib-grid button').first(),
	).toHaveAttribute('title', '2026-01-01에 편집 0회');
	await expect(page.getByRole('tooltip')).toHaveCount(0);
});

test('day labels are displayed as text and outside clicks dismiss them', async ({
	page,
}) => {
	await setup(page);
	const day = page.locator('.whale-contrib-grid button').first();
	await day.evaluate((element) =>
		element.setAttribute('aria-label', '<img src=x onerror=alert(1)>'),
	);
	await day.click();
	await expect(page.getByRole('tooltip')).toHaveText(
		'<img src=x onerror=alert(1)>',
	);
	await expect(page.getByRole('tooltip').locator('img')).toHaveCount(0);
	await page.locator('#article-section').click();
	await expect(page.getByRole('tooltip')).toBeHidden();
});

test('touch users can tap a day for its date and count', async ({
	browser,
}) => {
	const context = await browser.newContext({ hasTouch: true, isMobile: true });
	try {
		const page = await context.newPage();
		await setup(page, { width: 390 });
		await page.locator('.whale-contrib-grid button').nth(1).tap();
		await expect(page.getByRole('tooltip')).toBeVisible();
		await expect(page.getByRole('tooltip')).toHaveText('2026-01-02에 편집 1회');
		await page.locator('#article-section').tap();
		await expect(page.getByRole('tooltip')).toBeHidden();
	} finally {
		await context.close();
	}
});
