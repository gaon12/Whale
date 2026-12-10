import { expect, test } from '@playwright/test';

const base = process.env.WHALE_MEDIAWIKI_BASE_URL;

test.describe('MediaWiki short URL routing', () => {
	test.skip(!base, 'Requires an isolated MediaWiki installation.');
	test.setTimeout(60000);
	for (const title of ['표 예시', 'Folding fixture']) {
		test(`the generated code redirects back to ${title}, rather than the main page`, async ({
			page,
		}) => {
			await page.goto(
				`${base}/index.php?${new URLSearchParams({ title, useskin: 'whale' })}`,
			);
			const shortUrl = await page
				.locator('.whale-short-url-value')
				.inputValue();
			const code = new URL(shortUrl).pathname.split('/').pop();
			expect(code).toMatch(/^[0-9A-Za-z]+$/);
			await page.goto(
				`${base}/index.php?${new URLSearchParams({ title: `Special:WhaleShortUrl/${code}` })}`,
			);
			await expect(page.locator('#firstHeading')).toHaveText(title);
			await expect(page.locator('.whale-home')).toHaveCount(0);
		});
	}
	test('invalid and missing revision codes show errors rather than redirecting to the main page', async ({
		page,
	}) => {
		for (const [code, message] of [
			['!', '올바르지 않은 단축 URL입니다.'],
			['1000000000', '이 단축 URL의 대상 문서를 찾을 수 없습니다.'],
		]) {
			await page.goto(
				`${base}/index.php?${new URLSearchParams({ title: `Special:WhaleShortUrl/${code}`, useskin: 'whale' })}`,
			);
			await expect(page.locator('#mw-content-text')).toContainText(message);
			await expect(page.locator('.whale-home')).toHaveCount(0);
		}
	});
});
