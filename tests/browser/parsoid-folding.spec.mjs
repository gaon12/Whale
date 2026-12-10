import { expect, test } from '@playwright/test';

const base = process.env.WHALE_MEDIAWIKI_BASE_URL;

test.describe('Parsoid folding', () => {
	test.skip(!base, 'Requires an isolated MediaWiki installation.');
	test.setTimeout(60000);

	const transform = async (request, from, to, text) => {
		const response = await request.post(
			`${base}/rest.php/v1/transform/${from}/to/${to}`,
			{ data: { [from]: text } },
		);
		expect(response.ok(), await response.text()).toBe(true);
		return response.text();
	};

	test('the default parser renders independent nested controls and working notes', async ({
		page,
	}) => {
		const errors = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(`${base}/index.php?title=Folding_fixture&useskin=whale`);
		const outer = page.locator('.whale-folding').first();
		const inner = outer.locator('.whale-folding');
		const outerBody = outer.locator(':scope > .whale-folding-body');
		const innerBody = inner.locator(':scope > .whale-folding-body');
		await expect(outerBody).toBeHidden();
		await outer.locator(':scope > .whale-folding-toggle').click();
		await expect(outerBody).toBeVisible();
		await expect(innerBody).toBeHidden();
		await inner.locator(':scope > .whale-folding-toggle').click();
		await expect(innerBody).toBeVisible();
		await expect(innerBody).toContainText('Inner body with a note.');
		await expect(innerBody.locator('sup.reference a')).toHaveCount(1);
		const target = await innerBody
			.locator('sup.reference a')
			.getAttribute('href');
		await expect(page.locator(target)).toContainText(
			'Folding reference content.',
		);
		await outer.locator(':scope > .whale-folding-toggle').click();
		await expect(outerBody).toBeHidden();
		await expect(page.locator('body')).toContainText(
			'{{{#!folding Literal example',
		);
		expect(errors).toEqual([]);
	});

	test('nested folding preserves tables, templates, links, notes and exact source', async ({
		page,
		request,
	}) => {
		const source = [
			'{{{#!folding Outer <img src=x onerror=alert(1)>',
			'Before [[Help:Contents|Linked label]] {{#if:yes|Template body|Missing}}',
			'{| class="wikitable"',
			'! Heading',
			'|-',
			'| Cell',
			'|}',
			'{{{#!folding Inner',
			'Nested body<ref name="fold">Folding note</ref>',
			'}}}',
			'After<ref name="fold" />',
			'}}}',
			'<references />',
			'Trailing text',
		].join('\n');
		const html = await transform(request, 'wikitext', 'html', source);
		await page.setContent(html);
		await expect(page.locator('.whale-folding')).toHaveCount(2);
		await expect(page.locator('.whale-folding-title').first()).toHaveText(
			'Outer <img src=x onerror=alert(1)>',
		);
		await expect(page.locator('img')).toHaveCount(0);
		await expect(page.locator('.whale-folding-body').first()).toContainText(
			'Template body',
		);
		await expect(page.getByRole('link', { name: 'Linked label' })).toHaveCount(
			1,
		);
		await expect(
			page.getByRole('cell', { name: 'Cell', exact: true }),
		).toHaveCount(1);
		await expect(page.locator('sup.reference a')).toHaveCount(2);
		await expect(page.locator('.reference-text')).toHaveText('Folding note');
		await expect(page.locator('body')).toContainText('Trailing text');
		await expect(page.locator('.whale-folding-toggle, [hidden]')).toHaveCount(
			0,
		);
		expect(await transform(request, 'html', 'wikitext', html)).toBe(source);
	});

	test('literal, inline and adjacent examples keep their original meaning and source', async ({
		page,
		request,
	}) => {
		const source = [
			'<nowiki>\n{{{#!folding Nowiki\nLiteral body\n}}}\n</nowiki>',
			'<pre>\n{{{#!folding Pre\nLiteral body\n}}}\n</pre>',
			'<!--\n{{{#!folding Comment\nHidden example\n}}}\n-->',
			'Prefix {{{#!folding Inline\nInline body\n}}}',
			'',
			'{{{#!folding First\nFirst body\n}}}',
			'{{{#!folding Second\nSecond body\n}}}',
		].join('\n');
		const html = await transform(request, 'wikitext', 'html', source);
		await page.setContent(html);
		await expect(page.locator('.whale-folding')).toHaveCount(2);
		await expect(page.locator('.whale-folding-title')).toHaveText([
			'First',
			'Second',
		]);
		await expect(page.locator('pre')).toContainText('{{{#!folding Pre');
		expect(await transform(request, 'html', 'wikitext', html)).toBe(source);
	});
});
