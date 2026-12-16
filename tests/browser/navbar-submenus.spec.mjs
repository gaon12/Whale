import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

const fixture = async (page, width, inline = false, label = '파일 올리기') => {
	await page.setViewportSize({ width, height: 844 });
	const markup = await renderSkin({
		'data-whale-nav': {
			'auto-mobile-icons': inline,
			'brand-logo':
				'data:image/svg+xml,' +
				encodeURIComponent(
					'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="64"><rect width="100%" height="100%" fill="white"/></svg>',
				),
			'brand-alt': 'Example Wiki',
			'navigation-label': '탐색 메뉴',
			'html-navigation-icon': '☰',
			items: [
				{
					classes: 'whale-navbar-item whale-dropdown',
					'html-link':
						'<button class="whale-navbar-link whale-dropdown-toggle" data-whale-toggle="dropdown" aria-expanded="false"><span class="whale-icon" aria-hidden="true">●</span><span class="hide-title">도구·도움말</span></button>',
					'has-children': true,
					children: [
						{
							classes: 'whale-dropdown-child',
							'has-children': false,
							'html-link':
								'<a class="whale-dropdown-item" href="#special">특수 문서</a>',
						},
						{
							classes: 'whale-dropdown-child whale-dropdown-subitem',
							'html-link': `<button class="whale-dropdown-item whale-dropdown-toggle whale-dropdown-toggle-sub" data-whale-toggle="submenu" aria-expanded="false"><span>${label}</span></button>`,
							'has-children': true,
							children: [
								{
									classes: 'whale-dropdown-child',
									'has-children': false,
									'html-link':
										'<a class="whale-dropdown-item" href="#upload">기존 업로드</a>',
								},
								{
									classes: 'whale-dropdown-child',
									'has-children': false,
									'html-link':
										'<a class="whale-dropdown-item" href="#wizard">업로드 마법사</a>',
								},
							],
						},
					],
				},
			],
		},
	});
	await page.setContent(
		`<html class="client-js"><body class="Whale width-size">${markup}</body></html>`,
	);
	await page.addStyleTag({ content: await skinStyles() });
	await page.evaluate(() => {
		window.mw = {
			message: (key) => ({ text: () => key }),
			cookie: { set: () => {} },
		};
	});
	await page.addScriptTag({ path: 'js/common.js' });
	await page.addScriptTag({ path: 'js/layout.js' });
};

for (const [width, label] of [
	[1024, '파일 올리기'],
	[1440, '파일 및 그림 올리기'],
]) {
	test(`desktop submenu arrows use the right edge at ${width}px`, async ({
		page,
	}) => {
		await fixture(page, width, false, label);
		await page
			.getByRole('button', { name: '도구·도움말', exact: true })
			.click();
		const toggle = page.getByRole('button', { name: label, exact: true });
		const row = await toggle.boundingBox();
		const menu = await page
			.locator('.whale-navbar-item > .whale-dropdown-menu')
			.boundingBox();
		expect(row.width).toBeGreaterThanOrEqual(menu.width - 16);
		const arrow = await toggle.evaluate((element) => {
			const style = getComputedStyle(element);
			const after = getComputedStyle(element, '::after');
			const label = element.querySelector('span').getBoundingClientRect();
			return {
				right:
					label.right +
					Number.parseFloat(style.columnGap) +
					Number.parseFloat(after.marginLeft) +
					Number.parseFloat(after.width) +
					(after.boxSizing === 'border-box'
						? 0
						: Number.parseFloat(after.borderLeftWidth) +
							Number.parseFloat(after.borderRightWidth)),
				edge:
					element.getBoundingClientRect().right -
					Number.parseFloat(style.paddingRight),
			};
		});
		expect(arrow.right).toBeCloseTo(arrow.edge, 0);
		await toggle.focus();
		await page.keyboard.press('Enter');
		await expect(toggle).toHaveAttribute('aria-expanded', 'true');
		await expect(page.locator('.whale-dropdown-submenu')).toBeVisible();
		await expect(
			page.getByRole('link', { name: '업로드 마법사', exact: true }),
		).toBeVisible();
	});
}

for (const width of [320, 390, 768]) {
	for (const inline of [false, true]) {
		test(`mobile nested menus use the available width at ${width}px with automatic icons ${inline}`, async ({
			page,
		}) => {
			const errors = [];
			page.on('pageerror', (error) => errors.push(error.message));
			await fixture(page, width, inline);
			const menuToggle = page.locator('.whale-mobile-nav-toggle');
			if (await menuToggle.isVisible()) await menuToggle.click();
			await page
				.getByRole('button', { name: '도구·도움말', exact: true })
				.click();
			const panel = page.locator('.whale-navbar-item > .whale-dropdown-menu');
			await expect(panel).toBeVisible();
			const second = await panel.boundingBox();
			const nav = await page.locator('.whale-navbar').boundingBox();
			const root = await page.locator('.whale-navbar-menu').boundingBox();
			if (inline) {
				expect(second.width).toBeCloseTo(nav.width - 16);
				expect(second.x).toBeCloseTo(nav.x + 8);
			} else {
				expect(second.width).toBeGreaterThanOrEqual(root.width - 32);
			}
			await page
				.getByRole('button', { name: '파일 올리기', exact: true })
				.click();
			const submenu = page.locator('.whale-dropdown-submenu');
			await expect(submenu).toBeVisible();
			const third = await submenu.boundingBox();
			expect(third.width).toBeGreaterThanOrEqual(second.width - 32);
			expect(third.x).toBeGreaterThanOrEqual(second.x);
			expect(third.x + third.width).toBeLessThanOrEqual(
				second.x + second.width,
			);
			const leaf = page.getByRole('link', {
				name: '업로드 마법사',
				exact: true,
			});
			await expect(leaf).toBeVisible();
			expect((await leaf.boundingBox()).width).toBeGreaterThanOrEqual(
				third.width - 16,
			);
			expect(
				await page.evaluate(
					() =>
						document.body.scrollWidth > document.documentElement.clientWidth,
				),
			).toBe(false);
			await page.keyboard.press('Escape');
			await expect(panel).toBeHidden();
			await expect(submenu).toBeHidden();
			expect(errors).toEqual([]);
		});
	}
}
