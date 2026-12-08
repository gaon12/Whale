import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const classes = () => {
	const values = new Set();
	return {
		add: (name) => values.add(name),
		contains: (name) => values.has(name),
		values,
	};
};
const header = {
	classList: classes(),
	attributes: {},
	setAttribute(name, value) {
		this.attributes[name] = value;
	},
	addEventListener() {
		throw new Error('The skin must not add a second sort handler.');
	},
	closest: () => table,
};
const table = {
	dataset: {},
	classList: classes(),
	querySelectorAll: () =>
		header.classList.contains('headerSort') ? [header] : [],
};
const content = {
	querySelectorAll: (selector) =>
		selector === 'table.sortable' ? [table] : [],
};
const observers = [];
let onContent;
runInNewContext(
	readFileSync(new URL('../js/table.js', import.meta.url), 'utf8'),
	{
		document: {
			body: {
				classList: {
					contains: (name) => name === 'whale-sortable-tables-enabled',
				},
			},
			getElementById: () => content,
		},
		mw: {
			loader: {
				using: () => {
					throw new Error('The skin must not load the core sorter itself.');
				},
			},
			hook: (name) => ({
				add: (callback) => {
					if (name === 'wikipage.content') onContent = callback;
				},
			}),
		},
		window: { addEventListener() {} },
		MutationObserver: class {
			constructor(callback) {
				this.callback = callback;
				observers.push(this);
			}
			observe(target) {
				assert.equal(target, table);
			}
		},
		whale: {
			ready: (callback) => callback(),
			rafThrottle: (callback) => callback,
		},
		console,
	},
);
assert.equal(table.dataset.whaleSortable, undefined);
assert.equal(observers.length, 1);
header.classList.add('headerSort');
observers[0].callback();
assert.equal(table.dataset.whaleSortable, 'ready');
assert.equal(header.attributes['aria-sort'], 'none');
onContent([content]);
assert.equal(
	observers.length,
	1,
	'Repeated content hooks must not add another observer or sorter.',
);
header.classList.add('headerSortUp');
observers[0].callback();
assert.equal(header.attributes['aria-sort'], 'ascending');
header.classList.values.delete('headerSortUp');
header.classList.add('headerSortDown');
observers[0].callback();
assert.equal(header.attributes['aria-sort'], 'descending');
