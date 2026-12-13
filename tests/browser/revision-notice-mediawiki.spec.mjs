import { expect, test } from '@playwright/test';

const base = process.env.WHALE_MEDIAWIKI_BASE_URL;

for (const missing of [false, true]) {
	test(`a reader sees ${missing ? 'creation' : 'an edit'} after opening a real MediaWiki page`, async ({
		page,
	}) => {
		test.skip(!base, 'Requires an isolated MediaWiki installation.');
		test.setTimeout(120000);
		const api = async (form) =>
			(
				await page.request.post(`${base}/api.php`, {
					form: { format: 'json', ...form },
				})
			).json();
		const loginToken = (
			await api({ action: 'query', meta: 'tokens', type: 'login' })
		).query.tokens.logintoken;
		const login = await api({
			action: 'clientlogin',
			username: 'FixtureAdmin',
			password: 'Whale-local-fixture-2026',
			logintoken: loginToken,
			loginreturnurl: `${base}/index.php`,
		});
		expect(login.clientlogin.status).toBe('PASS');
		const token = (await api({ action: 'query', meta: 'tokens' })).query.tokens
			.csrftoken;
		const title = `Revision notice fixture ${Date.now()}`;
		const created = missing
			? null
			: await api({
					action: 'edit',
					title,
					text: 'Before the edit.',
					token,
				});
		if (created) expect(created.edit.result).toBe('Success');
		try {
			await page.clock.install();
			const firstCheck = page.waitForResponse((response) => {
				const url = new URL(response.url());
				return (
					url.pathname.endsWith('/api.php') &&
					url.searchParams.get('prop') === 'info' &&
					(missing
						? url.searchParams.get('titles') === title.replaceAll(' ', '_')
						: url.searchParams.get('pageids') === String(created.edit.pageid))
				);
			});
			const response = await page.goto(
				`${base}/index.php?${new URLSearchParams({ title, useskin: 'whale' })}`,
				{ waitUntil: 'domcontentloaded' },
			);
			const checkedPage = (await (await firstCheck).json()).query.pages[0];
			if (missing) {
				expect(response.status()).toBe(404);
				expect(checkedPage.missing).toBe(true);
				await expect(page.locator('.whale-not-found')).toBeVisible();
			} else {
				expect(checkedPage.lastrevid).toBe(created.edit.newrevid);
				await expect(page.locator('#mw-content-text')).toContainText(
					'Before the edit.',
				);
			}
			const updated = await api({
				action: 'edit',
				title,
				text: 'After the edit.',
				token,
			});
			expect(updated.edit.result).toBe('Success');
			await page.clock.runFor(60000);
			const notice = page.locator('.whale-revision-notice');
			await expect(notice).toContainText(
				missing ? '문서가 생성되었습니다.' : '문서가 수정되었습니다.',
			);
			if (missing) await expect(page.locator('.whale-not-found')).toBeVisible();
			else
				await expect(page.locator('#mw-content-text')).toContainText(
					'Before the edit.',
				);
			await Promise.all([
				page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
				notice
					.getByRole('link', { name: missing ? '문서 보기' : '최신 버전 보기' })
					.click(),
			]);
			await expect(page.locator('#mw-content-text')).toContainText(
				'After the edit.',
			);
			expect(await page.evaluate(() => mw.config.get('wgRevisionId'))).toBe(
				updated.edit.newrevid,
			);
		} finally {
			expect(
				(
					await api({
						action: 'delete',
						title,
						token,
						reason: 'Remove the isolated revision notice test page',
					})
				).delete,
			).toBeDefined();
		}
	});
}
