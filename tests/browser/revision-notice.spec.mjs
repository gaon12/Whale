import { expect, test } from '@playwright/test';
import { renderSkin, runtime, skinStyles } from './helpers.mjs';

const setup = async (
	page,
	{
		config = {},
		missing = false,
		query = '',
		latest = 41,
		hidden = false,
		slow = false,
		width = 1440,
		theme = '',
	} = {},
) => {
	await page.clock.install();
	await page.setViewportSize({ width, height: 900 });
	const markup = await renderSkin({
		'html-title': 'Revision fixture',
		'html-body-content': `<div id="mw-content-text" ${missing ? 'class="whale-not-found"' : ''}><a id="reading" href="#Section">현재 문서 본문</a><div style="height:2000px"></div><p id="Section">현재 읽고 있는 문단</p></div>`,
	});
	await page.context().route('https://wiki.test/**', (route) =>
		route.fulfill({
			contentType: 'text/html; charset=utf-8',
			body: `<body class="Whale ${theme}">${markup}</body>`,
		}),
	);
	await page.goto(`https://wiki.test/wiki/Example${query}#Section`);
	await page.addStyleTag({ content: await skinStyles() });
	await runtime(page);
	await page.evaluate(
		({ config, latest, hidden, slow, missing }) => {
			const values = {
				wgAction: 'view',
				wgIsArticle: true,
				wgPageName: 'Example',
				wgArticleId: missing ? 0 : 7,
				wgRevisionId: missing ? 0 : 41,
				wgCurRevisionId: missing ? 0 : 41,
				...config,
			};
			mw.config = {
				get: (name) => values[name],
				set: (name, value) => {
					values[name] = value;
				},
			};
			mw.message = (key) => ({
				text: () =>
					({
						'whale-revision-notice-message': '문서가 수정되었습니다.',
						'whale-revision-notice-view-latest': '최신 버전 보기',
						'whale-revision-notice-created': '문서가 생성되었습니다.',
						'whale-revision-notice-view-page': '문서 보기',
						close: '닫기',
					})[key] || key,
			});
			mw.util.getUrl = (title, params) =>
				`/wiki/${encodeURIComponent(title)}?${new URLSearchParams(params)}`;
			window.revisionState = { latest, hidden, slow, requests: [] };
			Object.defineProperty(document, 'hidden', {
				configurable: true,
				get: () => window.revisionState.hidden,
			});
			whale.getApi = async () => ({
				get: async (params) => {
					const state = window.revisionState;
					state.requests.push(params);
					if (state.slow)
						await new Promise((resolve) => {
							state.finishRequest = resolve;
						});
					if (state.fail) throw new Error('offline');
					return {
						query: {
							pages: [
								{
									pageid: 7,
									title: state.title || 'Example',
									lastrevid: state.latest,
									...state.page,
								},
							],
						},
					};
				},
			});
		},
		{ config, latest, hidden, slow, missing },
	);
	if (['edit', 'submit'].includes(config.wgAction)) {
		await page.evaluate(() => {
			document.body.insertAdjacentHTML(
				'beforeend',
				'<textarea id="wpTextbox1">Draft</textarea><input type="hidden" name="wpBaseRevId" value="41">',
			);
		});
		await page.locator('#wpTextbox1').focus();
	} else {
		await page.locator('#reading').focus();
	}
	await page.addScriptTag({ path: 'js/revision-notice.js' });
};
const requestCount = (page) =>
	page.evaluate(() => window.revisionState.requests.length);
const notice = (page) => page.getByRole('status');

test('a missing page polls by title and offers the created page once', async ({
	page,
}) => {
	await setup(page, { missing: true, latest: 0, query: '?useskin=whale' });
	await expect.poll(() => requestCount(page)).toBe(1);
	expect(
		await page.evaluate(() => window.revisionState.requests[0]),
	).toMatchObject({ titles: 'Example' });
	expect(
		await page.evaluate(() => window.revisionState.requests[0]),
	).not.toHaveProperty('pageids');
	await expect(notice(page)).toHaveCount(0);
	await page.evaluate(() => {
		window.revisionState.latest = 42;
	});
	await page.clock.runFor(60000);
	await expect(notice(page)).toContainText('문서가 생성되었습니다.');
	await expect(page.locator('#reading')).toBeFocused();
	await expect(page).toHaveURL(
		'https://wiki.test/wiki/Example?useskin=whale#Section',
	);
	await page.clock.runFor(180000);
	expect(await requestCount(page)).toBe(2);
	await notice(page).getByRole('link', { name: '문서 보기' }).click();
	await expect(page).toHaveURL(
		'https://wiki.test/wiki/Example?action=view&useskin=whale#Section',
	);
});

test('missing, invalid, and failed responses never announce creation; closing dismisses it', async ({
	page,
}) => {
	await setup(page, { missing: true, latest: 0 });
	await expect.poll(() => requestCount(page)).toBe(1);
	for (const state of [
		{ fail: true },
		{ fail: false, latest: 42, page: { missing: true } },
		{ page: { invalid: true } },
		{ page: { pageid: -1 } },
	]) {
		await page.evaluate(
			(state) => Object.assign(window.revisionState, state),
			state,
		);
		await page.clock.runFor(60000);
		await expect(notice(page)).toHaveCount(0);
	}
	await page.evaluate(() => {
		window.revisionState.page = {};
	});
	await page.clock.runFor(60000);
	await expect(notice(page)).toContainText('문서가 생성되었습니다.');
	await notice(page).getByRole('button', { name: '닫기' }).click();
	await page.clock.runFor(180000);
	expect(await requestCount(page)).toBe(6);
	await expect(notice(page)).toHaveCount(0);
});

test('a newer revision is announced once, and the reader opens the latest page', async ({
	page,
}) => {
	await setup(page, { query: '?useskin=whale' });
	await expect.poll(() => requestCount(page)).toBe(1);
	await expect(notice(page)).toHaveCount(0);
	await page.evaluate(() => {
		window.revisionState.latest = 42;
	});
	await page.clock.runFor(60000);
	await expect(notice(page)).toContainText('문서가 수정되었습니다.');
	await expect(page.locator('#reading')).toBeFocused();
	await expect(page).toHaveURL(
		'https://wiki.test/wiki/Example?useskin=whale#Section',
	);
	await expect(notice(page).getByRole('link')).toHaveAttribute(
		'href',
		'https://wiki.test/wiki/Example?action=view&useskin=whale#Section',
	);
	await page.clock.runFor(180000);
	expect(await requestCount(page)).toBe(2);
	await notice(page).getByRole('link', { name: '최신 버전 보기' }).click();
	await expect(page).toHaveURL(
		'https://wiki.test/wiki/Example?action=view&useskin=whale#Section',
	);
});

for (const action of ['edit', 'submit']) {
	test(`${action} keeps the draft open when another user saves`, async ({
		page,
	}) => {
		await setup(page, {
			config: {
				wgAction: action,
				wgIsArticle: false,
				wgRevisionId: 0,
				wgCurRevisionId: 42,
			},
			latest: 42,
		});
		await expect(notice(page)).toContainText('문서가 수정되었습니다.');
		await expect(page.locator('#wpTextbox1')).toBeFocused();
		const popup = page.waitForEvent('popup');
		await notice(page).getByRole('link').click();
		await expect(await popup).toHaveURL(
			'https://wiki.test/wiki/Example?action=view#Section',
		);
		await expect(page.locator('#wpTextbox1')).toHaveValue('Draft');
	});
}

test('a direct VisualEditor link checks for newer revisions', async ({
	page,
}) => {
	await setup(page, { query: '?veaction=edit', latest: 42 });
	await expect(notice(page).getByRole('link')).toHaveAttribute(
		'target',
		'_blank',
	);
});

for (const options of [
	{ config: { wgAction: 'history' } },
	{ config: { wgIsArticle: false } },
	{ config: { wgArticleId: 0 } },
	{ missing: true, config: { wgPageName: '' } },
	{ missing: true, config: { wgIsArticle: false } },
	{ missing: true, query: '?oldid=41' },
	{ missing: true, query: '?diff=42' },
	{ missing: true, query: '?veaction=edit' },
	{ missing: true, config: { wgAction: 'edit' } },
	{ config: { wgRevisionId: 40 } },
	{ query: '?oldid=41' },
	{ query: '?diff=42' },
	{ query: '?oldid=40', config: { wgAction: 'edit' } },
]) {
	test(`unsupported or historical views do not poll: ${JSON.stringify(options)}`, async ({
		page,
	}) => {
		await setup(page, options);
		await page.clock.runFor(180000);
		expect(await requestCount(page)).toBe(0);
		await expect(notice(page)).toHaveCount(0);
	});
}

test('hidden tabs pause polling and resume without duplicate requests', async ({
	page,
}) => {
	await setup(page, { hidden: true });
	await page.clock.runFor(180000);
	expect(await requestCount(page)).toBe(0);
	await page.evaluate(() => {
		window.revisionState.hidden = false;
		document.dispatchEvent(new Event('visibilitychange'));
	});
	await expect.poll(() => requestCount(page)).toBe(1);
	await page.clock.runFor(10000);
	await page.evaluate(() => {
		document.dispatchEvent(new Event('visibilitychange'));
		document.dispatchEvent(new Event('visibilitychange'));
	});
	expect(await requestCount(page)).toBe(1);
	await page.clock.runFor(50000);
	await expect.poll(() => requestCount(page)).toBe(2);
	await page.evaluate(() => {
		window.revisionState.hidden = true;
		document.dispatchEvent(new Event('visibilitychange'));
	});
	await page.clock.runFor(180000);
	expect(await requestCount(page)).toBe(2);
});

test('replica lag and network errors do not interrupt reading, and dismissing stays dismissed', async ({
	page,
}) => {
	await setup(page, { latest: 40 });
	await expect.poll(() => requestCount(page)).toBe(1);
	await expect(notice(page)).toHaveCount(0);
	await page.evaluate(() => {
		window.revisionState.fail = true;
	});
	await page.clock.runFor(60000);
	await expect.poll(() => requestCount(page)).toBe(2);
	await expect(notice(page)).toHaveCount(0);
	await page.evaluate(() => {
		window.revisionState.fail = false;
		window.revisionState.latest = 42;
		window.revisionState.title = 'Moved page';
	});
	await page.clock.runFor(60000);
	await expect(notice(page)).toBeVisible();
	await expect(notice(page).getByRole('link')).toHaveAttribute(
		'href',
		'https://wiki.test/wiki/Moved%20page?action=view#Section',
	);
	await notice(page).getByRole('button', { name: '닫기' }).click();
	await page.clock.runFor(180000);
	await expect(notice(page)).toHaveCount(0);
	expect(await requestCount(page)).toBe(3);
});

test('slow requests never overlap and an active editor receives the notice', async ({
	page,
}) => {
	await setup(page, { slow: true });
	await expect.poll(() => requestCount(page)).toBe(1);
	await page.clock.runFor(180000);
	expect(await requestCount(page)).toBe(1);
	await page.evaluate(() => {
		document.documentElement.classList.add('ve-active');
		window.revisionState.latest = 42;
		window.revisionState.slow = false;
		window.revisionState.finishRequest();
	});
	await expect(notice(page)).toBeVisible();
	await expect(notice(page).getByRole('link')).toHaveAttribute(
		'target',
		'_blank',
	);
	expect(await requestCount(page)).toBe(1);
});

test('leaving a page suppresses late responses and a cached return resumes checking', async ({
	page,
}) => {
	await setup(page, { slow: true });
	await expect.poll(() => requestCount(page)).toBe(1);
	await page.evaluate(() => {
		window.dispatchEvent(
			new PageTransitionEvent('pagehide', { persisted: true }),
		);
		window.revisionState.latest = 42;
		window.revisionState.slow = false;
		window.revisionState.finishRequest();
	});
	await page.clock.runFor(60000);
	await expect(notice(page)).toHaveCount(0);
	await page.evaluate(() =>
		window.dispatchEvent(
			new PageTransitionEvent('pageshow', { persisted: true }),
		),
	);
	await expect(notice(page)).toBeVisible();
});

for (const missing of [false, true]) {
	test(`an inline save does not cause a stale notice (missing: ${missing})`, async ({
		page,
	}) => {
		await setup(page, { missing, latest: missing ? 0 : 41 });
		await expect.poll(() => requestCount(page)).toBe(1);
		await page.evaluate(() => {
			document.documentElement.classList.add('ve-active');
			window.revisionState.latest = 42;
			mw.config.set('wgRevisionId', 42);
			mw.config.set('wgCurRevisionId', 42);
		});
		await page.clock.runFor(60000);
		await page.evaluate(() =>
			document.documentElement.classList.remove('ve-active'),
		);
		await expect.poll(() => requestCount(page)).toBe(2);
		await expect(notice(page)).toHaveCount(0);
		await page.evaluate(() => {
			window.revisionState.latest = 43;
		});
		await page.clock.runFor(60000);
		await expect(notice(page)).toBeVisible();
		await expect(notice(page)).toContainText('문서가 수정되었습니다.');
	});
}

for (const width of [320, 1440])
	for (const theme of ['', 'whale-dark', 'whale-auto-dark']) {
		test(`the notice remains visible while scrolled at ${width}px in ${theme || 'light'}`, async ({
			page,
		}) => {
			await page.emulateMedia({ colorScheme: 'dark' });
			await setup(page, { width, theme, latest: 42 });
			await expect(notice(page)).toBeVisible();
			await page.locator('#Section').scrollIntoViewIfNeeded();
			const box = await notice(page).boundingBox();
			expect(box.y).toBeGreaterThanOrEqual(0);
			expect(box.y + box.height).toBeLessThan(900);
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(width);
			await expect(notice(page).getByRole('link')).toBeVisible();
			await expect(notice(page).getByRole('button')).toBeVisible();
			const latest = await notice(page).getByRole('link').boundingBox();
			const close = await notice(page).getByRole('button').boundingBox();
			expect(close.x).toBeGreaterThanOrEqual(latest.x + latest.width);
			expect(
				Math.abs(close.y + close.height / 2 - (latest.y + latest.height / 2)),
			).toBeLessThan(1);
		});
	}
