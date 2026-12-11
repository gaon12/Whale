import { expect, test } from '@playwright/test';
import { renderSkin, runtime, skinStyles } from './helpers.mjs';

const setup = async (page, { width = 1440, dark = false } = {}) => {
	await page.setViewportSize({ width, height: 1000 });
	const markup = await renderSkin({
		'html-title': '사용자:Example',
		'data-whale-user-contribution-graph': {
			'has-user-contribution-graph': true,
			title: 'Example의 기여도',
			summary: '최근 365일 동안 편집 24회',
			weeks: [
				{
					days: [
						{ level: 'whale-contrib-level-1', label: '2026-12-11에 편집 2회' },
					],
				},
			],
			legend: [{ level: 'whale-contrib-level-0' }],
		},
		'html-body-content':
			'<div id="mw-content-text"><h2 id="article-section">소개</h2><p>사용자 소개입니다.</p></div>',
	});
	await page.setContent(
		`<body class="Whale whale-heading-anchors-enabled${dark ? ' whale-dark' : ''}">${markup}</body>`,
	);
	await page.addStyleTag({ content: await skinStyles() });
	await runtime(page);
};

test('the contribution title labels its region without becoming an article heading', async ({
	page,
}) => {
	await setup(page);
	const graph = page.getByRole('region', { name: 'Example의 기여도' });
	await expect(graph).toBeVisible();
	await expect(
		graph.locator('h1, h2, h3, h4, h5, h6, .mw-heading'),
	).toHaveCount(0);
	await expect(graph.locator('.whale-contrib-graph-title')).toHaveCSS(
		'font-weight',
		'700',
	);
	await page.evaluate(() => {
		mw.msg = (key) => key;
	});
	await page.addScriptTag({ path: 'js/heading-anchors.js' });
	await expect(
		graph.locator('.whale-heading-anchor, .whale-section-toggle'),
	).toHaveCount(0);
	await expect(
		page.locator('#article-section .whale-heading-anchor'),
	).toHaveCount(1);
});
