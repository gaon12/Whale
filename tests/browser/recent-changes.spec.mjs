import { expect, test } from '@playwright/test';
import { skinStyles } from './helpers.mjs';

test('recent changes follows manual and system colors', async ({ page }) => {
	await page.setContent(`<body class="Whale whale-auto-dark">
		<fieldset class="mw-changeslist-legend"><legend>Abbreviations</legend>Minor edit</fieldset>
		<div class="mw-rcfilters-container">
			<div class="mw-rcfilters-ui-filterTagMultiselectWidget oo-ui-widget-enabled">
				<div class="oo-ui-tagMultiselectWidget-handle">Filters</div>
			</div>
		</div>
		<div class="mw-rcfilters-ui-menuSelectWidget"><div class="oo-ui-optionWidget-selected">Selected</div></div>
	</body>`);
	await page.addStyleTag({ content: await skinStyles() });
	await page.addStyleTag({
		content:
			'.mw-changeslist-legend, .oo-ui-tagMultiselectWidget-handle, .oo-ui-optionWidget-selected { background-color: white; color: black; }',
	});
	const legend = page.locator('fieldset');
	const checkDark = async () => {
		await expect(legend).toHaveCSS('background-color', 'rgb(21, 27, 34)');
		await expect(legend).toHaveCSS('color', 'rgb(224, 224, 224)');
		await expect(page.getByText('Filters')).toHaveCSS(
			'background-color',
			'rgb(32, 41, 50)',
		);
		await expect(page.getByText('Selected')).toHaveCSS(
			'color',
			'rgb(132, 201, 255)',
		);
	};
	await page.emulateMedia({ colorScheme: 'dark' });
	await checkDark();
	await page.emulateMedia({ colorScheme: 'light' });
	await expect(legend).toHaveCSS('background-color', 'rgb(255, 255, 255)');
	await page.evaluate(() =>
		document.body.classList.replace('whale-auto-dark', 'whale-dark'),
	);
	await checkDark();
});
