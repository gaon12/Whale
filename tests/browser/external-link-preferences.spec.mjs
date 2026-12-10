import { expect, test } from '@playwright/test';

const base = process.env.WHALE_MEDIAWIKI_BASE_URL;

test('readers can save link rules and trusted domains, then turn warnings off', async ({
	page,
}) => {
	test.skip(!base, 'Requires an isolated MediaWiki installation.');
	test.setTimeout(120000);
	await page.route(/^https?:/, (route) =>
		new URL(route.request().url()).origin === new URL(base).origin
			? route.continue()
			: route.fulfill({ body: '' }),
	);
	const api = async (form) =>
		(
			await page.request.post(`${base}/api.php`, {
				form: { format: 'json', ...form },
			})
		).json();
	const tokens = await api({ action: 'query', meta: 'tokens', type: 'login' });
	const login = await api({
		action: 'clientlogin',
		username: 'FixtureAdmin',
		password: 'Whale-local-fixture-2026',
		logintoken: tokens.query.tokens.logintoken,
		loginreturnurl: `${base}/index.php`,
	});
	expect(login.clientlogin.status).toBe('PASS');
	const csrf = (await api({ action: 'query', meta: 'tokens' })).query.tokens
		.csrftoken;
	const keys = [
		'warning',
		'warn-interwiki',
		'warn-wiki-domain',
		'warn-subdomains',
		'trusted-domains',
	].map((key) => `whale-external-link-${key}`);
	const reset = () =>
		api({ action: 'options', token: csrf, change: keys.join('|') });
	expect((await reset()).options).toBe('success');
	const preferencesUrl = `${base}/index.php?title=Special:Preferences&useskin=whale#mw-prefsection-whale`;
	const input = (name) =>
		page.locator(`[name="wpwhale-external-link-${name}"]`);
	const save = async () => {
		// Core enables Save on change or keyup, rather than the input event from fill().
		await page.keyboard.press('Tab');
		await expect(
			page.getByRole('button', { name: '저장', exact: true }),
		).toBeEnabled();
		await Promise.all([
			page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
			page.getByRole('button', { name: '저장', exact: true }).click(),
		]);
	};
	try {
		await page.goto(preferencesUrl);
		await expect(input('warning')).toBeChecked();
		await expect(input('warn-interwiki')).not.toBeChecked();
		await expect(input('warn-wiki-domain')).not.toBeChecked();
		await expect(input('warn-subdomains')).toBeChecked();
		const globalDomains = JSON.parse(
			await page
				.locator('#whale-external-link-modal')
				.getAttribute('data-whale-trusted-domains'),
		);
		await input('trusted-domains').fill('https://invalid.test/path');
		await save();
		await expect(page.locator('body')).toContainText('올바르지 않은 도메인:');
		await input('trusted-domains').fill(
			'personal.test\n*.personal-subdomains.test',
		);
		await input('warn-interwiki').check();
		await input('warn-wiki-domain').check();
		await input('warn-subdomains').uncheck();
		await save();
		await page.goto(preferencesUrl);
		await expect(input('warn-interwiki')).toBeChecked();
		await expect(input('warn-wiki-domain')).toBeChecked();
		await expect(input('warn-subdomains')).not.toBeChecked();
		await expect(input('trusted-domains')).toHaveValue(
			'personal.test\n*.personal-subdomains.test',
		);
		const modal = page.locator('#whale-external-link-modal');
		await expect(modal).toHaveAttribute('data-whale-warn-interwiki', 'true');
		await expect(modal).toHaveAttribute('data-whale-warn-wiki-domain', 'true');
		await expect(modal).toHaveAttribute('data-whale-warn-subdomains', 'false');
		expect(
			JSON.parse(await modal.getAttribute('data-whale-trusted-domains')),
		).toEqual(
			expect.arrayContaining([
				...globalDomains,
				'personal.test',
				'*.personal-subdomains.test',
			]),
		);
		await input('warning').uncheck();
		await save();
		await page.goto(`${base}/index.php?title=대문&useskin=whale`);
		await expect(page.locator('#whale-external-link-modal')).toHaveCount(0);
		await page.goto(preferencesUrl);
		await expect(input('warning')).not.toBeChecked();
	} finally {
		expect((await reset()).options).toBe('success');
	}
});
