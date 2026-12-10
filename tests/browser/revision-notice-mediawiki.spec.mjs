import { expect, test } from '@playwright/test';

const base = process.env.WHALE_MEDIAWIKI_BASE_URL;

test('a reader sees an edit made after opening a real MediaWiki page', async ({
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
	const created = await api({
		action: 'edit',
		title,
		text: 'Before the edit.',
		token,
	});
	expect(created.edit.result).toBe('Success');
	try {
		await page.clock.install();
		const firstCheck = page.waitForResponse((response) => {
			const url = new URL(response.url());
			return (
				url.pathname.endsWith('/api.php') &&
				url.searchParams.get('prop') === 'info' &&
				url.searchParams.get('pageids') === String(created.edit.pageid)
			);
		});
		await page.goto(
			`${base}/index.php?${new URLSearchParams({ title, useskin: 'whale' })}`,
			{ waitUntil: 'domcontentloaded' },
		);
		expect((await (await firstCheck).json()).query.pages[0].lastrevid).toBe(
			created.edit.newrevid,
		);
		await expect(page.locator('#mw-content-text')).toContainText(
			'Before the edit.',
		);
		const updated = await api({
			action: 'edit',
			title,
			text: 'After the edit.',
			token,
		});
		expect(updated.edit.result).toBe('Success');
		await page.clock.runFor(60000);
		const notice = page.locator('.whale-revision-notice');
		await expect(notice).toContainText('문서가 수정되었습니다.');
		await expect(page.locator('#mw-content-text')).toContainText(
			'Before the edit.',
		);
		await Promise.all([
			page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
			notice.getByRole('link', { name: '최신 버전 보기' }).click(),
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
