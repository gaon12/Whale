import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

const icon = (name) =>
	`<svg class="whale-icon whale-icon-${name}" aria-hidden="true"></svg>`;

const openNavbar = async (page, width) => {
	await page.setViewportSize({ width, height: 900 });
	const markup = await renderSkin({
		'html-title': 'Navbar example',
		'data-whale-nav': {
			'brand-href': '#home',
			'brand-alt': 'Example Wiki',
			'brand-image': {
				src: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="white"/></svg>')}`,
				width: 120,
				height: 60,
				'view-box': '0 0 120 60',
				'source-width': 120,
				'source-height': 60,
			},
			items: [
				{
					classes: 'whale-navbar-item',
					'html-link': `<a class="whale-navbar-link" href="#random">${icon('random')}<span class="hide-title">Random</span></a>`,
				},
			],
			'has-notifications': true,
			notifications: [{ html: '<li><a href="#alerts">Alerts</a></li>' }],
			'data-search': {
				placeholder: 'Search',
				'go-label': 'Go',
				'search-label': 'Search text',
				'html-eye-icon': icon('eye'),
				'html-search-icon': icon('search'),
			},
			'data-login': {
				'login-title': 'Log in',
				'html-sign-in-icon': icon('user'),
			},
		},
	});
	await page.setContent(
		`<html class="client-js"><body class="Whale">${markup}</body></html>`,
	);
	await page.addStyleTag({ content: await skinStyles() });
};

// Narrow desktop screens use a slightly smaller gap after the logo.
for (const [width, logoGap] of [
	[1024, 9.6],
	[1440, 10.4],
]) {
	test(`desktop navbar keeps its order and spacing at ${width}px`, async ({
		page,
	}) => {
		await openNavbar(page, width);
		const boxes = await page.evaluate(() =>
			Object.fromEntries(
				Object.entries({
					brand: '.whale-navbar-brand',
					menu: '.whale-navbar-navigation',
					search: '.whale-search-form',
					notifications: '.whale-navbar-notifications',
					login: '.whale-navbar-login',
					link: '.whale-navbar-link',
					randomIcon: '.whale-icon-random',
				}).map(([name, selector]) => [
					name,
					document.querySelector(selector).getBoundingClientRect().toJSON(),
				]),
			),
		);
		// Login comes last even though notifications share its side of the bar.
		const order = ['brand', 'menu', 'search', 'notifications', 'login'];
		for (let index = 1; index < order.length; index++) {
			const previous = boxes[order[index - 1]];
			const current = boxes[order[index]];
			expect(
				current.left,
				`${order[index]} should follow ${order[index - 1]}`,
			).toBeGreaterThanOrEqual(previous.right);
		}
		expect(boxes.login.right).toBeLessThanOrEqual(width);
		expect(boxes.menu.left - boxes.brand.right).toBeCloseTo(logoGap, 1);
		expect(boxes.link.height).toBe(40);
		expect(boxes.randomIcon.width).toBeCloseTo(17.28, 1);
		expect(boxes.randomIcon.height).toBeCloseTo(17.28, 1);
	});
}

test('navbar uses flat colors, plain links, and borderless search buttons', async ({
	page,
}) => {
	await openNavbar(page, 1440);
	const navbar = page.locator('.whale-nav-wrapper');
	// Use a test color to prove that the bar follows the site's main color.
	await page
		.locator('body')
		.evaluate((body) =>
			body.style.setProperty('--whale-main-color', 'rgb(12, 34, 56)'),
		);
	await expect(navbar).toHaveCSS('background-color', 'rgb(12, 34, 56)');
	await expect(navbar).toHaveCSS('background-image', 'none');
	await expect(navbar).toHaveCSS('border-bottom-width', '0px');

	const link = page.locator('.whale-navbar-link');
	await expect(link).toHaveCSS('color', 'rgb(255, 255, 255)');
	await expect(link).toHaveCSS('font-weight', '500');
	await expect(link).toHaveCSS('box-shadow', 'none');

	for (const name of ['Go', 'Search text']) {
		const button = page.getByRole('button', { name, exact: true });
		await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		await expect(button).toHaveCSS('border-top-width', '0px');
	}
});
