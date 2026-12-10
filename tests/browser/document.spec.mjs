import { expect, test } from '@playwright/test';
import { renderSkin, skinStyles } from './helpers.mjs';

export const documentFixture = async (page, width = 1440) => {
	await page.setViewportSize({ width, height: width < 1024 ? 844 : 1000 });
	const markup = await renderSkin({
		'has-whale-sidebar': true,
		'has-whale-site-notice': true,
		'html-whale-site-notice': '자주자주 공지를 확인하세요!',
		'whale-close-label': '닫기',
		'html-title': '라이믹스',
		'html-categories': `<div id="catlinks" class="catlinks"><div id="mw-normal-catlinks" class="mw-normal-catlinks"><a href="#categories">분류</a>:<ul><li><a href="#cms">콘텐츠 관리 시스템</a></li><li><a href="#software">오픈 소스 소프트웨어</a></li></ul></div><div id="mw-hidden-catlinks" class="mw-hidden-catlinks mw-hidden-cats-hidden">숨은 분류<ul><li><a href="#hidden">숨김</a></li></ul></div></div>`,
		'html-whale-last-modified': '최근 수정 시각: 2026년 8월 21일',
		'data-whale-content-tools': {
			'has-content-tools': true,
			'more-label': '문서 도구 더 보기',
			buttons: ['편집', '토론', '문서 역사'].map((label) => ({
				html: `<a class="whale-btn tools-btn" href="#">${label}</a>`,
			})),
		},
		'html-body-content': `<div id="mw-content-text"><div class="mw-parser-output">
			<table class="infobox" style="width:26em"><tr><th colspan="2">라이믹스</th></tr>
			<tr><th scope="row" style="width:1%">원작자</th><td>XE 개발팀 및 기여자</td></tr>
			<tr><th scope="row" style="width:1%">최신(안정화) 버전</th><td>2.1.36 / 2026년 8월 12일</td></tr></table>
			<p>영어 문서는 Rhymix 문서를 참고할 수 있다.</p><h2 id="overview">개요</h2>
			<p>라이믹스는 PHP로 개발된 오픈 소스 콘텐츠 관리 시스템입니다.</p>
		</div></div>`,
	});
	await page.setContent(`<body class="Whale">${markup}</body>`);
	await page.addStyleTag({ content: await skinStyles() });
};

for (const width of [320, 390, 768, 1024, 1440]) {
	for (const categoryRows of ['short', 'many', 'hidden']) {
		test(`category editing stays vertically centered with ${categoryRows} categories at ${width}px`, async ({
			page,
		}) => {
			await documentFixture(page, width);
			// VisualEditor prepends this floated link for logged-in readers.
			await page.addStyleTag({
				content:
					'.mw-editsection-like { font-size:small; margin-inline-start:1em; vertical-align:baseline; line-height:0; } .mw-editsection-like a { display:inline-block; line-height:1; } .mw-editsection-like .mw-editsection-bracket { display:none; } .ve-init-mw-desktopArticleTarget-categoryEdit { float:right; margin-top:1ex; }',
			});
			await page.evaluate((rows) => {
				const categories = document.getElementById('catlinks');
				categories.insertAdjacentHTML(
					'afterbegin',
					'<span class="ve-init-mw-desktopArticleTarget-categoryEdit mw-editsection-like"><span class="mw-editsection-bracket">[</span><a href="#edit-categories">편집</a><span class="mw-editsection-bracket">]</span></span>',
				);
				const list = categories.querySelector('.mw-normal-catlinks ul');
				if (rows === 'short')
					list.innerHTML = '<li><a href="#category">예시</a></li>';
				else
					for (let i = 0; i < 12; i++)
						list.insertAdjacentHTML(
							'beforeend',
							`<li><a href="#category-${i}">추가 분류 항목 ${i}</a></li>`,
						);
				if (rows === 'hidden')
					document
						.getElementById('mw-hidden-catlinks')
						.classList.remove('mw-hidden-cats-hidden');
			}, categoryRows);
			const edit = page.locator(
				'.ve-init-mw-desktopArticleTarget-categoryEdit',
			);
			const box = await page.locator('#catlinks').boundingBox();
			const link = await edit.boundingBox();
			expect(
				Math.abs(link.y + link.height / 2 - (box.y + box.height / 2)),
			).toBeLessThan(1);
			const editLink = await edit
				.getByRole('link', { name: '편집', exact: true })
				.boundingBox();
			expect(
				Math.abs(editLink.y + editLink.height / 2 - (box.y + box.height / 2)),
			).toBeLessThan(1);
			for (const row of await page.locator('#catlinks > div:visible').all()) {
				const bounds = await row.boundingBox();
				expect(bounds.x + bounds.width).toBeLessThanOrEqual(link.x);
			}
			expect(link.x + link.width).toBeLessThanOrEqual(box.x + box.width);
			await edit.getByRole('link', { name: '편집', exact: true }).focus();
			await page.keyboard.press('Enter');
			await expect(page).toHaveURL(/#edit-categories$/);
			expect(
				await page.evaluate(
					() =>
						document.body.scrollWidth > document.documentElement.clientWidth,
				),
			).toBe(false);
		});
	}

	test(`document hierarchy and infobox remain readable at ${width}px`, async ({
		page,
	}) => {
		await documentFixture(page, width);
		await expect(page.locator('#firstHeading')).toHaveText('라이믹스');
		await expect(page.locator('.whale-document-metadata')).toBeVisible();
		const measurements = await page.evaluate(() => {
			const title = document
				.getElementById('firstHeading')
				.getBoundingClientRect();
			const metadata = document
				.querySelector('.whale-document-metadata')
				.getBoundingClientRect();
			const content = document.querySelector('.whale-content-main');
			const categories = document.getElementById('catlinks');
			const categoryStyle = getComputedStyle(categories);
			const links = [...document.querySelectorAll('#mw-normal-catlinks a')];
			const centerDifferences = links.slice(1).map((link) => {
				const rect = link.getBoundingClientRect();
				const item = link.parentElement.getBoundingClientRect();
				return Math.abs(
					rect.top + rect.height / 2 - (item.top + item.height / 2),
				);
			});
			const labels = [...document.querySelectorAll('.infobox th[scope="row"]')];
			return {
				metadataBelowTitle: metadata.top >= title.bottom,
				categoriesBeforeArticle:
					categories.getBoundingClientRect().bottom <=
					document.getElementById('whale-article').getBoundingClientRect().top,
				categoryBorders: ['Top', 'Right', 'Bottom', 'Left'].map((side) => [
					categoryStyle[`border${side}Width`],
					categoryStyle[`border${side}Color`],
				]),
				categoryCenterDifference: Math.max(...centerDifferences),
				fontSize: getComputedStyle(content).fontSize,
				lineHeight: Number.parseFloat(getComputedStyle(content).lineHeight),
				labels: labels.map((label) => ({
					width: label.clientWidth,
					height: label.clientHeight,
				})),
				overflow:
					document.body.scrollWidth > document.documentElement.clientWidth,
			};
		});
		expect(measurements.metadataBelowTitle).toBe(true);
		expect(measurements.categoriesBeforeArticle).toBe(true);
		expect(
			new Set(measurements.categoryBorders.map((border) => border.join(':')))
				.size,
		).toBe(1);
		expect(measurements.categoryCenterDifference).toBeLessThan(1);
		await expect(page.locator('#mw-hidden-catlinks')).toBeHidden();
		expect(measurements.fontSize).toBe('16px');
		expect(measurements.lineHeight).toBeCloseTo(27.2);
		expect(
			measurements.labels.every(
				(label) => label.width >= 110 && label.height < 80,
			),
		).toBe(true);
		expect(measurements.overflow).toBe(false);
	});
}
