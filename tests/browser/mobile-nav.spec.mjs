import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

const fixture = async (
	page,
	width,
	registered = false,
	enhanced = true,
	clientJs = enhanced,
	inline = false,
	itemCount = 4,
	brandImage = null,
) => {
	await page.setViewportSize({ width, height: 844 });
	const markup = await renderSkin({
		'whale-close-label': '닫기',
		'html-title': '문서',
		'html-body-content': '<div id="mw-content-text"><p>본문</p></div>',
		'data-whale-nav': {
			'auto-mobile-icons': inline,
			'brand-image': brandImage,
			'brand-logo':
				'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="128" height="64"%3E%3Crect width="128" height="64" fill="white"/%3E%3C/svg%3E',
			'brand-alt': '가온 위키',
			'navigation-label': '탐색 메뉴',
			'html-navigation-icon': '<span aria-hidden="true">☰</span>',
			items: [
				...['최근 바뀜', '랜덤 문서', '도구·도움말'].map((label) => ({
					classes: 'whale-navbar-item',
					'html-link': `<a class="whale-navbar-link" href="#content"><span class="whale-icon" aria-hidden="true">●</span><span class="hide-title">${label}</span></a>`,
				})),
				{
					classes: 'whale-navbar-item whale-dropdown',
					'html-link':
						'<button class="whale-navbar-link" data-whale-toggle="dropdown" aria-expanded="false"><span class="whale-icon" aria-hidden="true">●</span><span class="hide-title">커뮤니티</span></button>',
					'has-children': true,
					children: [
						{
							classes: '',
							'html-link':
								'<a class="whale-dropdown-item" href="#content">위키방</a>',
						},
					],
				},
			],
			'has-notifications': registered,
			notifications: ['알림', '메시지'].map((label) => ({
				html: `<li><a href="#content" aria-label="${label}" style="display: inline-flex">●</a></li>`,
			})),
			'mobile-notification': {
				url: '/wiki/Special:Notifications',
				label: '알림 (99+)',
				count: '99+',
				'html-icon': '<span aria-hidden="true">●</span>',
			},
			'data-login': {
				'is-registered': registered,
				'user-name': '사용자',
				'html-avatar': '<span class="profile-img">U</span>',
				'login-title': '로그인',
				'html-sign-in-icon': '<span aria-hidden="true">U</span>',
				'logout-label': '로그아웃',
				'logout-href': '#logout',
				'html-sign-out-icon': '나가기',
			},
			'data-search': {
				action: 'https://whale.test/w/index.php',
				'title-value': '특수:검색',
				placeholder: '가온 위키 검색',
				'search-label': '검색',
				'go-label': '보기',
				'html-search-icon': '<span aria-hidden="true">⌕</span>',
				'html-eye-icon': '<span aria-hidden="true">◉</span>',
			},
		},
	});
	await page.route('https://whale.test/**', (route) =>
		route.fulfill({
			contentType: 'text/html; charset=utf-8',
			body: `<html class="${clientJs ? 'client-js' : 'client-nojs'}"><body class="Whale whale-mobile-user-tools-right">${markup}</body></html>`,
		}),
	);
	await page.goto('https://whale.test/');
	await page.locator('.whale-navbar-menu').evaluate((menu, count) => {
		while (menu.children.length < count)
			menu.append(menu.firstElementChild.cloneNode(true));
		while (menu.children.length > count) menu.lastElementChild.remove();
	}, itemCount);
	await page.addStyleTag({ content: await skinStyles() });
	if (enhanced) {
		await page.evaluate(() => {
			window.mw = {
				message: (key) => ({ text: () => key }),
				cookie: { set: () => {} },
			};
		});
		await page.addScriptTag({ path: 'js/common.js' });
		await page.addScriptTag({ path: 'js/layout.js' });
	}
};

test('mobile groups unread Echo notifications into one link', async ({
	page,
}) => {
	await fixture(page, 1023, true, false);
	const notifications = page.locator('.whale-navbar-notifications');
	const mobileLink = notifications.getByRole('link', { name: '알림 (99+)' });
	await expect(notifications.getByRole('link')).toHaveCount(1);
	await expect(mobileLink).toHaveText('●99+');
	await page.setViewportSize({ width: 1024, height: 844 });
	await expect(notifications.getByRole('link')).toHaveCount(2);
	await expect(mobileLink).toBeHidden();
	await page.setViewportSize({ width: 390, height: 844 });
	await mobileLink.click();
	await expect(page).toHaveURL('https://whale.test/wiki/Special:Notifications');
});

test('automatic mobile icons use available space and keep dropdowns usable', async ({
	page,
}) => {
	await fixture(page, 768, true, true, true, true);
	await expect(page.locator('.whale-mobile-nav-toggle')).toBeHidden();
	const link = page.getByRole('link', { name: '최근 바뀜', exact: true });
	await expect(link).toBeVisible();
	expect((await link.boundingBox()).width).toBe(44);
	await page.getByRole('button', { name: '커뮤니티', exact: true }).click();
	await expect(
		page.getByRole('link', { name: '위키방', exact: true }),
	).toBeVisible();
	await page.keyboard.press('Escape');
	await page.setViewportSize({ width: 320, height: 844 });
	await expect(page.locator('.whale-mobile-nav-toggle')).toBeVisible();
	await expect(page.locator('.whale-navbar-menu')).toBeHidden();
	await page.setViewportSize({ width: 768, height: 844 });
	await expect(link).toBeVisible();
	await expect(page.locator('.whale-mobile-nav-toggle')).toBeHidden();
	await link.evaluate((element) =>
		element.querySelector('.whale-icon').remove(),
	);
	await expect(page.locator('.whale-mobile-nav-toggle')).toBeVisible();
});

test('mobile search stays visible directly below the navigation row', async ({
	page,
}) => {
	await fixture(page, 390);
	await expect(page.locator('#searchInput')).toBeVisible();
	await expect(page.locator('.whale-mobile-search-toggle')).toHaveCount(0);
	const brand = await page.locator('.whale-navbar-brand').boundingBox();
	const form = await page.locator('#searchform').boundingBox();
	expect(form.y).toBe(brand.y + brand.height);
});

test('mobile icons start beside the logo and collapse only when the row is full', async ({
	page,
}) => {
	await fixture(page, 768, true, true, true, true);
	const brand = await page.locator('.whale-navbar-brand').boundingBox();
	const navigation = page.locator('.whale-navbar-navigation');
	const icons = await navigation.boundingBox();
	expect(icons.x - brand.x - brand.width).toBeGreaterThanOrEqual(8);
	expect(icons.x - brand.x - brand.width).toBeLessThanOrEqual(16);
	await page.locator('.whale-navbar-menu').evaluate((menu) => {
		for (let i = 0; i < 16; i++)
			menu.append(menu.firstElementChild.cloneNode(true));
	});
	await expect(page.locator('.whale-mobile-nav-toggle')).toBeVisible();
	await page.locator('.whale-mobile-nav-toggle').click();
	await expect(page.locator('.whale-navbar-menu')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.locator('.whale-navbar-menu')).toBeHidden();
	await page.locator('.whale-navbar-menu').evaluate((menu) => {
		while (menu.children.length > 4) menu.lastElementChild.remove();
	});
	await expect(page.locator('.whale-mobile-nav-toggle')).toBeHidden();
	const restored = await navigation.boundingBox();
	expect(restored.x - brand.x - brand.width).toBeLessThanOrEqual(16);
});

for (const width of [320, 390, 768, 1024, 1440]) {
	for (const inline of [false, true]) {
		test(`notification counts leave space before the profile at ${width}px with inline icons ${inline}`, async ({
			page,
		}) => {
			await fixture(page, width, true, true, true, inline);
			if (width >= 1024) {
				await page.addStyleTag({
					content:
						'.whale-navbar-notifications > li > a { position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 2rem; min-height: 2.5rem; } .test-notification-count { position: absolute; right: -0.25rem; top: 0; min-width: 1.5rem; background: #c00; color: white; font-size: 0.75rem; }',
				});
				await page
					.getByRole('link', { name: '메시지', exact: true })
					.evaluate((link) => {
						const badge = document.createElement('span');
						badge.className = 'test-notification-count';
						badge.textContent = '99+';
						link.append(badge);
					});
			}
			const badge = await page
				.locator('.test-notification-count, .whale-navbar-notification-count')
				.filter({ visible: true })
				.boundingBox();
			const profile = await page.locator('#login-menu').boundingBox();
			expect(profile.x - badge.x - badge.width).toBeGreaterThanOrEqual(8);
			expect(
				await page.evaluate(
					() =>
						document.body.scrollWidth > document.documentElement.clientWidth,
				),
			).toBe(false);
			await page.locator('#login-menu').click();
			await expect(page.locator('.login-dropdown-menu')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(page.locator('#login-menu')).toBeFocused();
		});
	}
}

for (const width of [320, 375, 390, 414, 430, 768, 1023]) {
	for (const registered of [false, true]) {
		test(`mobile navigation and search stay in two rows at ${width}px for ${registered ? 'registered' : 'anonymous'} readers`, async ({
			page,
		}) => {
			const errors = [];
			page.on('pageerror', (error) => errors.push(error.message));
			await fixture(page, width, registered);
			const nav = page.locator('.whale-nav-wrapper');
			const height = (await nav.boundingBox()).height;
			expect(height).toBe(93);
			await expect(page.locator('#searchInput')).toBeVisible();
			await page.getByRole('button', { name: '탐색 메뉴' }).click();
			await expect(
				page.getByRole('link', { name: '최근 바뀜', exact: true }),
			).toBeVisible();
			await page.getByRole('button', { name: '커뮤니티', exact: true }).click();
			await expect(
				page.getByRole('link', { name: '위키방', exact: true }),
			).toBeVisible();
			expect((await nav.boundingBox()).height).toBe(height);
			await page.keyboard.press('Escape');
			await expect(
				page.getByRole('button', { name: '탐색 메뉴' }),
			).toBeFocused();
			await expect(page.locator('.whale-navbar-menu')).toBeHidden();
			const scaleBefore = await page.evaluate(
				() => window.visualViewport.scale,
			);
			await page.locator('#searchInput').click();
			await expect(page.locator('#searchInput')).toBeFocused();
			await page.locator('#searchInput').fill('메카시티:ZERO');
			const searchMetrics = await page.evaluate(() => ({
				fontSize: Number.parseFloat(
					getComputedStyle(document.getElementById('searchInput')).fontSize,
				),
				scale: window.visualViewport.scale,
				viewportWidth: document.documentElement.clientWidth,
				pageWidth: Math.max(
					document.body.scrollWidth,
					document.documentElement.scrollWidth,
				),
				formRight: document.getElementById('searchform').getBoundingClientRect()
					.right,
			}));
			expect(searchMetrics.fontSize).toBeGreaterThanOrEqual(16);
			expect(searchMetrics.scale).toBe(scaleBefore);
			expect(searchMetrics.pageWidth).toBeLessThanOrEqual(
				searchMetrics.viewportWidth,
			);
			expect(searchMetrics.formRight).toBeLessThanOrEqual(
				searchMetrics.viewportWidth,
			);
			expect((await nav.boundingBox()).height).toBe(height);
			await expect(page.locator('#searchInput')).toBeFocused();
			await page.locator('#firstHeading').click();
			await page.keyboard.press('/');
			await expect(page.locator('#searchInput')).toBeFocused();
			await expect(page.locator('#searchInput')).toHaveValue('메카시티:ZERO');
			await page.keyboard.press('Escape');
			await expect(page.locator('#searchInput')).toBeFocused();
			await expect(page.locator('#searchInput')).toBeVisible();
			expect(
				await page.evaluate(
					() =>
						document.body.scrollWidth > document.documentElement.clientWidth,
				),
			).toBe(false);
			await page.locator('#searchInput').click();
			await page.setViewportSize({ width: 1440, height: 1000 });
			await expect(page.locator('.whale-mobile-search-toggle')).toHaveCount(0);
			await expect(page.locator('#searchInput')).toBeVisible();
			await expect(page.locator('.whale-navbar-menu')).toBeVisible();
			await page.setViewportSize({ width, height: 844 });
			await expect(page.locator('#searchInput')).toBeVisible();
			expect(errors).toEqual([]);
		});
	}
}

for (const dark of [false, true]) {
	test(`mobile menu hover and keyboard focus stay readable in ${dark ? 'dark' : 'light'} mode`, async ({
		page,
	}) => {
		await fixture(page, 390);
		if (dark) {
			await page.evaluate(() => document.body.classList.add('whale-dark'));
		}
		await page.getByRole('button', { name: '탐색 메뉴' }).click();
		const link = page.getByRole('link', { name: '최근 바뀜', exact: true });
		const foreground = await link.evaluate(
			(element) => getComputedStyle(element).color,
		);
		await page.getByRole('button', { name: '커뮤니티', exact: true }).click();
		for (const control of [
			link,
			page.getByRole('button', { name: '커뮤니티', exact: true }),
			page.getByRole('link', { name: '위키방', exact: true }),
		]) {
			for (const state of ['hover', 'focus']) {
				await page.mouse.move(0, 0);
				await page.getByRole('button', { name: '탐색 메뉴' }).focus();
				if (state === 'hover') {
					await control.hover();
				} else {
					await control.focus();
				}
				await expect(control).toHaveCSS('color', foreground);
				const colors = await control.evaluate((element) => ({
					foreground: getComputedStyle(element).color,
					background: getComputedStyle(element).backgroundColor,
					surface: getComputedStyle(
						element.closest('.whale-dropdown-menu, .whale-navbar-menu'),
					).backgroundColor,
				}));
				const rgb = (color) => color.match(/[\d.]+/g).map(Number);
				const luminance = (color) => {
					const channels = color.slice(0, 3).map((value) => {
						const normalized = value / 255;
						return normalized <= 0.04045
							? normalized / 12.92
							: ((normalized + 0.055) / 1.055) ** 2.4;
					});
					return (
						channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
					);
				};
				const background = rgb(colors.background);
				const surface = rgb(colors.surface);
				const alpha = background[3] ?? 1;
				const paintedBackground = background
					.slice(0, 3)
					.map((value, index) => value * alpha + surface[index] * (1 - alpha));
				const values = [
					luminance(rgb(colors.foreground)),
					luminance(paintedBackground),
				];
				expect(
					(Math.max(...values) + 0.05) / (Math.min(...values) + 0.05),
				).toBeGreaterThanOrEqual(4.5);
			}
		}
	});
}

for (const button of ['#searchGoButton', '#mw-searchButton']) {
	test(`mobile search keeps the native form submission through ${button}`, async ({
		page,
	}) => {
		await fixture(page, 390);
		await page.locator('#searchInput').click();
		await page.locator('#searchInput').fill('메카시티:ZERO');
		await Promise.all([
			page.waitForURL('https://whale.test/w/index.php?*'),
			page.locator(button).click(),
		]);
		const query = new URL(page.url()).searchParams;
		expect(query.get('title')).toBe('특수:검색');
		expect(query.get('search')).toBe('메카시티:ZERO');
		expect(query.get('profile')).toBe('default');
		expect(query.has(button === '#searchGoButton' ? 'go' : 'fulltext')).toBe(
			true,
		);
		if (button === '#mw-searchButton') {
			expect(new URL(page.url()).search).toBe(
				'?search=%EB%A9%94%EC%B9%B4%EC%8B%9C%ED%8B%B0%3AZERO&title=%ED%8A%B9%EC%88%98%3A%EA%B2%80%EC%83%89&profile=default&fulltext=1',
			);
		}
	});
}

test('search and navigation remain available without JavaScript', async ({
	page,
}) => {
	await fixture(page, 390, false, false);
	await expect(page.locator('#searchInput')).toBeVisible();
	await expect(page.locator('#searchInput')).toHaveCSS('font-size', '16px');
	await expect(page.locator('.whale-navbar-menu')).toBeHidden();
	await page.locator('.whale-mobile-nav-toggle').click();
	await expect(page.locator('.whale-navbar-menu')).toBeVisible();
});

for (const width of [320, 390, 768]) {
	test(`delayed skin scripts do not move the mobile document at ${width}px`, async ({
		page,
	}) => {
		await fixture(page, width, false, false, true);
		const wrapper = page.locator('.content-wrapper');
		const before = await wrapper.boundingBox();
		expect(before.y).toBe(
			(await page.locator('.whale-nav-wrapper').boundingBox()).height,
		);
		await page.evaluate(() => {
			window.mw = {
				message: (key) => ({ text: () => key }),
				cookie: { set: () => {} },
			};
		});
		await page.addScriptTag({ path: 'js/common.js' });
		await page.addScriptTag({ path: 'js/layout.js' });
		expect(Math.abs((await wrapper.boundingBox()).y - before.y)).toBeLessThan(
			1,
		);
		await page.locator('#searchInput').click();
		await expect(page.locator('#searchInput')).toBeFocused();
	});
}

for (const [width, registered, count, inline, clientJs] of [
	[390, false, 4, true, true],
	[390, false, 4, true, false],
	[768, true, 4, true, true],
	[768, true, 4, true, false],
	[320, true, 4, false, true],
	[320, true, 4, false, false],
	[768, false, 24, false, true],
	[768, false, 24, false, false],
]) {
	test(`first layout chooses ${inline ? 'icons' : 'the menu button'} at ${width}px with ${count} items and registered ${registered} before client-js ${!clientJs}`, async ({
		page,
	}) => {
		await fixture(page, width, registered, false, clientJs, true, count);
		const toggle = page.locator('.whale-mobile-nav-toggle');
		const menu = page.locator('.whale-navbar-menu');
		if (inline) {
			await expect(toggle).toBeHidden();
			await expect(menu).toBeVisible();
		} else {
			await expect(toggle).toBeVisible();
			await expect(menu).toBeHidden();
		}
		if (!inline) {
			await toggle.click();
			await expect(menu).toBeVisible();
			await toggle.click();
			await expect(menu).toBeHidden();
		}
		const before = await page.locator('.whale-navbar-navigation').boundingBox();
		await page.evaluate(() => {
			document.documentElement.className = 'client-js';
		});
		await page.addScriptTag({ path: 'js/common.js' });
		await page.addScriptTag({ path: 'js/layout.js' });
		expect(await toggle.isVisible()).toBe(!inline);
		expect(
			await page.locator('.whale-navbar-navigation').boundingBox(),
		).toEqual(before);
	});
}

for (const width of [320, 360, 375]) {
	test(`mobile icons use the space beside a wide logo before scripts at ${width}px`, async ({
		page,
	}) => {
		const brandImage = {
			src:
				'data:image/svg+xml,' +
				encodeURIComponent(
					'<svg xmlns="http://www.w3.org/2000/svg" width="4025" height="972"><rect width="100%" height="100%" fill="white"/></svg>',
				),
			width: 4025,
			height: 972,
			'view-box': '0 0 4025 972',
			'source-width': 4025,
			'source-height': 972,
		};
		await fixture(page, width, false, false, false, true, 4, brandImage);
		await expect(page.locator('.whale-mobile-nav-toggle')).toBeHidden();
		const links = page.locator('.whale-navbar-menu > li > .whale-navbar-link');
		const before = await links.evaluateAll((elements) =>
			elements.map((element) => element.getBoundingClientRect().toJSON()),
		);
		const profile = await page.locator('.whale-navbar-login').boundingBox();
		for (const box of before) {
			expect(box.width).toBeGreaterThanOrEqual(32);
			expect(box.width).toBeLessThanOrEqual(44);
			expect(box.right).toBeLessThanOrEqual(profile.x);
		}
		await page.addScriptTag({ path: 'js/common.js' });
		await page.addScriptTag({ path: 'js/layout.js' });
		expect(
			await links.evaluateAll((elements) =>
				elements.map((element) => element.getBoundingClientRect().toJSON()),
			),
		).toEqual(before);
		await page.getByRole('button', { name: '커뮤니티', exact: true }).click();
		await expect(
			page.getByRole('link', { name: '위키방', exact: true }),
		).toBeVisible();
	});
}

for (const width of [320, 390, 768]) {
	for (const registered of [false, true]) {
		for (const inline of [false, true]) {
			test(`mobile overflow stays on the right at ${width}px for ${registered ? 'registered' : 'anonymous'} readers with automatic icons ${inline}`, async ({
				page,
			}) => {
				await fixture(page, width, registered, false, false, inline, 24);
				const toggle = page.locator('.whale-mobile-nav-toggle');
				await expect(toggle).toBeVisible();
				const button = await toggle.boundingBox();
				const account = await page
					.locator(
						registered ? '.whale-navbar-notifications' : '.whale-navbar-login',
					)
					.boundingBox();
				const gap = account.x - button.x - button.width;
				expect(gap).toBeGreaterThanOrEqual(0);
				expect(gap).toBeLessThanOrEqual(8);
				await toggle.click();
				const menu = page.locator('.whale-navbar-menu');
				await expect(menu).toBeVisible();
				const panel = await menu.boundingBox();
				const nav = await page.locator('.whale-navbar').boundingBox();
				expect(panel.x + panel.width).toBeCloseTo(nav.x + nav.width - 8);
				expect(panel.width).toBeCloseTo(nav.width - 16);
				expect(panel.x).toBeCloseTo(nav.x + 8);
				expect(panel.y + panel.height).toBeLessThanOrEqual(844);
				await toggle.click();
				await expect(menu).toBeHidden();
				await page.addScriptTag({ path: 'js/common.js' });
				await page.addScriptTag({ path: 'js/layout.js' });
				await toggle.click();
				await expect(menu).toBeVisible();
				await page.keyboard.press('Escape');
				await expect(menu).toBeHidden();
				await expect(toggle).toBeFocused();
			});
		}
	}
}
