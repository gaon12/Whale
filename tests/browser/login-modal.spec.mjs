import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

for (const width of [320, 390, 768, 1440]) {
	for (const dark of [false, true]) {
		test(`login controls and errors stay usable at ${width}px in ${dark ? 'dark' : 'light'}`, async ({
			page,
		}) => {
			const height = width === 390 ? 500 : 900;
			await page.setViewportSize({ width, height });
			const markup = await renderSkin({
				'html-title': 'Login example',
				'data-whale-login-modal': {
					'show-login-modal': true,
					title: '로그인',
					subtitle: '가온 위키 계정으로 로그인하세요.',
					'close-label': '닫기',
					'name-label': '사용자 이름',
					'password-label': '비밀번호',
					'remember-label': '로그인 상태 유지',
					'login-label': '로그인',
					'working-label': '로그인 중',
					'show-password-label': '비밀번호 표시',
					'hide-password-label': '비밀번호 숨기기',
					'error-message': '로그인 정보를 확인해 주세요.',
					'forgot-html': '<a href="#forgot">비밀번호 찾기</a>',
					'join-html': '<a href="#join">계정 만들기</a>',
					'alternate-html': '<a href="#alternate">다른 방법으로 로그인</a>',
				},
			});
			await page.setContent(
				`<body class="Whale ${dark ? 'whale-dark' : ''}"><button id="open-login" style="margin-top:80px" data-whale-toggle="modal" data-whale-target="#whale-login-modal">로그인 열기</button>${markup}</body>`,
			);
			await page.addStyleTag({ content: await skinStyles() });
			await page.evaluate(() => {
				window.mw = {
					message: (key) => ({ text: () => key }),
					cookie: { set: () => {} },
				};
			});
			await page.addScriptTag({ path: 'js/common.js' });
			await page.evaluate(() => {
				window.whale.getApi = async () => ({
					post: async (request) =>
						request.action === 'query'
							? { query: { tokens: { logintoken: 'fixture-token' } } }
							: {
									clientlogin: {
										status: 'FAIL',
										message: '로그인 정보를 확인해 주세요.',
									},
								},
				});
			});
			await page.addScriptTag({ path: 'js/layout.js' });
			await page.addScriptTag({ path: 'js/login-request.js' });
			await page.getByRole('button', { name: '로그인 열기' }).click();
			const dialog = page.getByRole('dialog', { name: '로그인', exact: true });
			await expect(dialog).toBeVisible();
			await expect(
				dialog.getByLabel('사용자 이름', { exact: true }),
			).toBeFocused();
			await dialog
				.getByLabel('사용자 이름', { exact: true })
				.fill('sample-reader');
			const password = dialog.locator('#wpPassword1');
			await password.fill('sample-password');
			await dialog.getByRole('button', { name: '비밀번호 표시' }).click();
			await expect(password).toHaveAttribute('type', 'text');
			await dialog.getByRole('button', { name: '비밀번호 숨기기' }).click();
			await expect(password).toHaveAttribute('type', 'password');
			const remember = dialog.getByLabel('로그인 상태 유지');
			await remember.focus();
			await page.keyboard.press('Space');
			await expect(remember).toBeChecked();
			await dialog.getByRole('button', { name: '로그인', exact: true }).click();
			await expect(dialog.getByRole('alert')).toHaveText(
				'로그인 정보를 확인해 주세요.',
			);
			await expect(dialog.getByRole('alert')).toBeFocused();
			await expect(
				dialog.getByRole('button', { name: '로그인', exact: true }),
			).toBeEnabled();
			// Measure the rendered controls instead of matching stylesheet text.
			for (const selector of [
				'#wpName1',
				'#wpPassword1',
				'.whale-login-submit',
			]) {
				const control = await dialog.locator(selector).boundingBox();
				expect(control.height).toBeCloseTo(48, 0);
			}
			const links = dialog.locator('.whale-login-links');
			await expect(links).toHaveCSS('display', 'flex');
			const linksBox = await links.boundingBox();
			const linkBoxes = await links
				.locator('a')
				.evaluateAll((items) =>
					items.map((item) => item.getBoundingClientRect().toJSON()),
				);
			expect(linkBoxes).toHaveLength(2);
			for (const link of linkBoxes) {
				expect(link.left).toBeGreaterThanOrEqual(linksBox.x);
				expect(link.right).toBeLessThanOrEqual(linksBox.x + linksBox.width);
			}
			// Links may share a row or wrap, but they must never overlap.
			const [first, second] = linkBoxes;
			expect(first.right <= second.left || first.bottom <= second.top).toBe(
				true,
			);
			const bounds = await dialog.locator('.whale-modal-content').boundingBox();
			expect(bounds.x).toBeGreaterThanOrEqual(0);
			expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
			expect(bounds.y).toBeGreaterThanOrEqual(0);
			expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
			await page.keyboard.press('Escape');
			await expect(dialog).toBeHidden();
			await expect(page.locator('#open-login')).toBeFocused();
		});
	}
}
