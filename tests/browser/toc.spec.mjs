import { expect, test } from '@playwright/test';
import { runtime, skinStyles } from './helpers.mjs';

export const setupToc = async (
	page,
	{ mobile = false, native = false, count = 317, sidebar = true } = {},
) => {
	await page.setViewportSize({
		width: mobile ? 390 : 1440,
		height: mobile ? 844 : 1000,
	});
	const sections = Array.from(
		{ length: count },
		(_, i) =>
			`<h2 id="section_${i + 1}">절 ${i + 1}</h2><p>긴 문서의 본문입니다.</p>`,
	).join('');
	const toc = native
		? `<div id="toc"><ol>${Array.from({ length: count }, (_, i) => `<li><a href="#section_${i + 1}"><span class="tocnumber">${i + 1}</span><span class="toctext">절 ${i + 1}</span></a></li>`).join('')}</ol></div>`
		: '';
	await page.setContent(`<body class="Whale whale-floating-toc-enabled whale-mobile-floating-toc-enabled">
		<button id="whale-scrolltoc">목차</button><div class="content-wrapper"><div class="whale-content"><main class="whale-content-main" id="mw-content-text">${toc}${sections}</main></div>
		${sidebar ? '<aside class="whale-sidebar-column"><div class="whale-sidebar"></div></aside>' : ''}</div>
	</body>`);
	await page.addStyleTag({ content: await skinStyles() });
	await runtime(page);
	await page.addScriptTag({ path: 'js/toc-utils.js' });
	await page.addScriptTag({ path: 'js/index-button.js' });
	await expect(page.locator('.whale-floating-toc li')).toHaveCount(count);
};

for (const native of [false, true]) {
	for (const mobile of [false, true]) {
		test(`all 317 sections survive ${native ? 'native' : 'fallback'} TOC on ${mobile ? 'mobile' : 'desktop'}`, async ({
			page,
		}) => {
			await setupToc(page, { native, mobile });
			await expect(
				page.locator('.whale-floating-toc a').last(),
			).toHaveAttribute('href', '#section_317');
			if (mobile) {
				await page.evaluate(() =>
					document.dispatchEvent(new CustomEvent('whale:toggleFloatingToc')),
				);
				await page.locator('.whale-floating-toc a').last().click();
				await expect(page.locator('.whale-floating-toc')).toHaveAttribute(
					'aria-hidden',
					'true',
				);
				await expect(page.locator('#section_317')).toBeInViewport();
				await expect
					.poll(() => page.evaluate(() => window.scrollY))
					.toBeGreaterThan(0);
			}
		});
	}
}

test('desktop markers follow exact document positions beside the scrollbar', async ({
	page,
}) => {
	await setupToc(page);
	await expect(page.locator('body > .whale-floating-toc')).toHaveCount(1);
	await expect(page.locator('.whale-sidebar .whale-floating-toc')).toHaveCount(
		0,
	);
	const positions = await page.evaluate(() => {
		const documentHeight = document.documentElement.scrollHeight;
		return [...document.querySelectorAll('.whale-floating-toc-marker')].map(
			(item, index) => {
				const heading = document.getElementById(`section_${index + 1}`);
				return {
					actual: Number.parseFloat(item.style.top),
					expected:
						((heading.getBoundingClientRect().top + scrollY) / documentHeight) *
						100,
				};
			},
		);
	});
	for (const item of positions)
		expect(item.actual).toBeCloseTo(item.expected, 3);
	const marker = await page
		.locator('.whale-floating-toc-marker')
		.nth(100)
		.boundingBox();
	await page.mouse.move(
		marker.x + marker.width / 2,
		marker.y + marker.height / 2,
	);
	// Approaching the scrollbar shows section names beside their dots: the
	// hovered section's name is visible, exactly one is marked current, and
	// labels that would overlap are hidden in this 317-section document.
	await expect(page.locator('.whale-floating-toc')).toHaveClass(/is-expanded/);
	const labels = page.locator('.whale-floating-toc-labels li');
	await expect(labels.nth(100)).toHaveClass(/is-hovered/);
	await expect(labels.nth(100).locator('a')).toHaveCSS('opacity', '1');
	await expect(
		page.locator('.whale-floating-toc-labels a.is-active'),
	).toHaveCount(1);
	expect(
		await page.locator('.whale-floating-toc-labels li.is-crowded').count(),
	).toBeGreaterThan(0);
	const labelBox = await labels.nth(100).locator('a').boundingBox();
	expect(
		Math.abs(labelBox.y + labelBox.height / 2 - (marker.y + marker.height / 2)),
	).toBeLessThan(2);
	await page.mouse.click(
		marker.x + marker.width / 2,
		marker.y + marker.height / 2,
	);
	await expect(page.locator('#section_101')).toBeInViewport();

	// Section names are links: clicking one scrolls to its section, and the
	// labels stay usable for the next click (they must not become inert).
	for (const index of [40, 200]) {
		const dot = await page
			.locator('.whale-floating-toc-marker')
			.nth(index)
			.boundingBox();
		await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2);
		const label = page.locator('.whale-floating-toc-labels li').nth(index);
		await expect(label).toHaveClass(/is-hovered/);
		await label.locator('a').click();
		await expect(page.locator(`#section_${index + 1}`)).toBeInViewport();
		await expect(page.locator('.whale-floating-toc')).not.toHaveAttribute(
			'inert',
			'',
		);
	}
});

test('mobile drawer keeps keyboard focus inside and returns it on Escape', async ({
	page,
}) => {
	await setupToc(page, { mobile: true, count: 24 });
	await page.evaluate(() =>
		document.dispatchEvent(new CustomEvent('whale:toggleFloatingToc')),
	);
	const close = page.locator('.whale-floating-toc-close');
	await expect(close).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(page.locator('.whale-floating-toc a').last()).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(close).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.locator('#whale-scrolltoc')).toBeFocused();
	await expect(page.locator('#whale-scrolltoc')).toHaveAttribute(
		'aria-expanded',
		'false',
	);
});

test('pages without a sidebar retain document-position navigation', async ({
	page,
}) => {
	await setupToc(page, { sidebar: false, count: 24 });
	await expect(page.locator('body > .whale-floating-toc')).toBeVisible();
	await expect(page.locator('.whale-floating-toc a')).toHaveCount(24);
});

test('a height change keeps the open mobile list and its focus', async ({
	page,
}) => {
	await setupToc(page, { mobile: true, count: 24 });
	await page.evaluate(() =>
		document.dispatchEvent(new CustomEvent('whale:toggleFloatingToc')),
	);
	const toc = page.locator('.whale-floating-toc');
	await toc.evaluate((element) => {
		element.dataset.original = 'yes';
	});
	// Mobile browsers do this when their address bar appears.
	await page.setViewportSize({ width: 390, height: 780 });
	await expect.poll(() => page.evaluate(() => innerHeight)).toBe(780);
	await page.waitForTimeout(100);
	await expect(toc).toHaveAttribute('data-original', 'yes');
	await expect(toc).toHaveAttribute('aria-hidden', 'false');
	await expect(page.locator('.whale-floating-toc-close')).toBeFocused();
});

test('crossing the desktop width still changes the list type', async ({
	page,
}) => {
	await setupToc(page, { mobile: true, count: 24 });
	const toc = page.locator('.whale-floating-toc');
	await expect(toc).toHaveClass(/is-mobile/);
	await page.setViewportSize({ width: 1440, height: 1000 });
	await expect(toc).not.toHaveClass(/is-mobile/);
	await expect(page.locator('.whale-floating-toc-marker')).toHaveCount(24);
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(toc).toHaveClass(/is-mobile/);
});

test('headings inside closed content use the closed heading position', async ({
	page,
}) => {
	await setupToc(page, { count: 24 });
	await page.evaluate(() => {
		const body = document.createElement('div');
		const inside = document.getElementById('section_20');
		inside.before(body);
		body.append(inside);
		body.hidden = true;
		window.dispatchEvent(new Event('resize'));
	});
	const markers = page.locator('.whale-floating-toc-marker');
	const getTop = (index) =>
		markers.nth(index).evaluate((item) => item.style.top);
	// The text before the closed part belongs to section 19.
	await expect
		.poll(async () => Number.parseFloat(await getTop(19)))
		.toBeGreaterThan(Number.parseFloat(await getTop(18)));
	expect(Number.parseFloat(await getTop(19))).toBeLessThan(
		Number.parseFloat(await getTop(20)),
	);
	await expect(markers.nth(19)).not.toHaveClass(/is-active/);
});
