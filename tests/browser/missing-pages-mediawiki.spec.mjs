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
		await expect(actions.nth(1)).toHaveAttribute('href', /profile=default/);
		await expect(actions.nth(1)).toHaveAttribute('href', /fulltext=1/);
		await actions.nth(1).click();
		await expect(page.locator('.mw-search-profile-tabs .current')).toHaveText(
			'본문',
		);
		await page.goBack();
		await actions.nth(2).click();
		await expect(page.locator('.whale-home')).toBeVisible();
		await expect(page.locator('body')).not.toContainText(
			/Class "Title" not found|MediaWiki internal error/,
		);
	});

	for (const width of [390, 1440]) {
		for (const button of ['#searchGoButton', '#mw-searchButton']) {
			test(`a nonexistent navbar search uses the content profile at ${width}px via ${button}`, async ({
				page,
			}) => {
				await page.setViewportSize({ width, height: 1000 });
				await page.goto(
					`${base}/index.php?title=Missing_Whale_regression_page&useskin=whale`,
				);
				if (width < 992)
					await page.locator('.whale-mobile-search-toggle').click();
				await page
					.locator('#searchInput')
					.fill('Missing Whale search regression page');
				await page.locator(button).click();
				await expect(
					page.locator('.mw-search-profile-tabs .current'),
				).toHaveText('본문');
				expect(new URL(page.url()).searchParams.get('profile')).toBe('default');
				if (button === '#mw-searchButton') {
					expect(new URL(page.url()).search).toBe(
						`?${new URLSearchParams({ search: 'Missing Whale search regression page', title: '특수:검색', profile: 'default', fulltext: '1' })}`,
					);
				}
				await page.getByRole('link', { name: '고급', exact: true }).click();
				await expect(
					page.locator('.mw-search-profile-tabs .current'),
				).toHaveText('고급');
			});
		}
	}

	for (const width of [390, 1440]) {
		test(`the autocomplete full-text link uses the content search URL at ${width}px`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 1000 });
			await page.goto(
				`${base}/index.php?${new URLSearchParams({ title: '특수:검색', profile: 'advanced', search: '{검색어}', fulltext: '1', useskin: 'whale' })}`,
			);
			await expect(page.locator('.mw-search-profile-tabs .current')).toHaveText(
				'고급',
			);
			if (width < 992)
				await page.locator('.whale-mobile-search-toggle').click();
			await page.evaluate(() => mw.loader.using('mediawiki.searchSuggest'));
			await page.locator('#searchInput').fill('');
			await page
				.locator('#searchInput')
				.pressSequentially('{검색어}', { delay: 80 });
			const link = page.locator(
				'a.mw-searchSuggest-link:has(.suggestions-special)',
			);
			await expect
				.poll(() => link.evaluate((element) => element.href))
				.toBe(
					`${base}/index.php?${new URLSearchParams({ search: '{검색어}', title: '특수:검색', profile: 'default', fulltext: '1' })}`,
				);
			await link.click();
			await expect(page.locator('.mw-search-profile-tabs .current')).toHaveText(
				'본문',
			);
			expect(new URL(page.url()).searchParams.get('fulltext')).toBe('1');
		});
	}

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
