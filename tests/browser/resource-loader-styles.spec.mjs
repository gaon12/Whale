import { expect, test } from '@playwright/test';

const base = process.env.WHALE_MEDIAWIKI_BASE_URL;

test('ResourceLoader compiles Whale styles without a server error', async ({
	request,
}) => {
	test.skip(!base, 'Requires a MediaWiki installation with Whale.');
	const response = await request.get(`${base}/load.php`, {
		params: {
			lang: 'ko',
			modules: 'skins.whale.styles',
			only: 'styles',
			skin: 'whale',
			debug: 'true',
		},
	});
	expect(response.ok()).toBe(true);
	const css = await response.text();
	// ResourceLoader can return status 200 with an exception in a CSS comment.
	expect(css).not.toMatch(
		/Fatal exception|Less_Exception|"skins\.whale\.styles"\s*:\s*"error"/,
	);
	expect(css).toContain('.whale-navbar');
	expect(css).toContain('@container whale-navigation');
});
