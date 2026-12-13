import { expect, test } from '@playwright/test';

const base = process.env.WHALE_MEDIAWIKI_BASE_URL;

test.describe('MediaWiki missing pages', () => {
	test.skip(!base, 'Requires an isolated MediaWiki installation.');
	test.setTimeout(60000);
	test('an ordinary missing page renders working create, search and main-page links', async ({
		page,
	}) => {
		const response = await page.goto(
			`${base}/index.php?${new URLSearchParams({ title: 'Missing Whale regression page', useskin: 'whale' })}`,
		);
		expect(response.status()).toBe(404);
		await expect(page.locator('.whale-not-found')).toBeVisible();
		await expect(
			page.locator('.whale-not-found h1, .whale-not-found h2'),
		).toHaveCount(0);
		await expect(
			page.locator(
				'.whale-heading-number, .whale-heading-anchor, .whale-section-toggle, .whale-floating-toc, #whale-scrolltoc',
			),
		).toHaveCount(0);
		await expect(page.locator('.content-tools')).toHaveCount(0);
		await expect(page.locator('.whale-sidebar-column')).toBeVisible();
		await expect(page.locator('.whale-sidebar .live-recent')).toHaveCount(2);
		const actions = page.locator('.whale-not-found-actions a');
		await expect(actions).toHaveCount(3);
		await expect(actions.nth(0)).toHaveAttribute('href', /action=edit/);
		await expect(actions.nth(1)).toHaveAttribute('href', /search=/);
		await actions.nth(2).click();
		await expect(page.locator('.whale-home')).toBeVisible();
		await expect(page.locator('body')).not.toContainText(
			/Class "Title" not found|MediaWiki internal error/,
		);
	});

	test('an uncustomized system message keeps its default content', async ({
		page,
	}) => {
		const response = await page.goto(
			`${base}/index.php?${new URLSearchParams({ title: 'MediaWiki:Sidebar', useskin: 'whale' })}`,
		);
		expect(response.status()).toBeLessThan(500);
		await expect(page.locator('.whale-not-found')).toHaveCount(0);
		await expect(page.locator('#mw-content-text')).toContainText('mainpage');
		await expect(page.locator('body')).not.toContainText(
			/Class "Title" not found|MediaWiki internal error/,
		);
	});

	test('an unknown special page keeps the core error screen', async ({
		page,
	}) => {
		const response = await page.goto(
			`${base}/index.php?${new URLSearchParams({ title: 'Special:WhaleUnknownRegressionPage', useskin: 'whale' })}`,
		);
		expect(response.status()).toBeLessThan(500);
		await expect(page.locator('#firstHeading')).toBeVisible();
		await expect(page.locator('.whale-not-found')).toHaveCount(0);
		await expect(page.locator('body')).not.toContainText(
			/Class "Title" not found|MediaWiki internal error/,
		);
	});
});
