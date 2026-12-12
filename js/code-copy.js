(() => {
	const RESET_DELAY_MS = 2000;
	const LANGUAGE_NAMES = {
		bash: 'Bash',
		c: 'C',
		'c++': 'C++',
		cpp: 'C++',
		'c#': 'C#',
		csharp: 'C#',
		css: 'CSS',
		html: 'HTML',
		java: 'Java',
		javascript: 'JavaScript',
		js: 'JavaScript',
		json: 'JSON',
		lua: 'Lua',
		php: 'PHP',
		powershell: 'PowerShell',
		python: 'Python',
		py: 'Python',
		ruby: 'Ruby',
		rust: 'Rust',
		sh: 'Shell',
		shell: 'Shell',
		sql: 'SQL',
		typescript: 'TypeScript',
		ts: 'TypeScript',
		xml: 'XML',
		yaml: 'YAML',
	};
	let feedbackSequence = 0;

	const getMessage = (key) => mw.message(key).text();

	const setButtonLabel = (button, label) => {
		button.textContent = label;
		button.setAttribute('aria-label', label);
	};

	const createCopyButton = () => {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'whale-code-copy';
		button.setAttribute('aria-live', 'polite');
		setButtonLabel(button, getMessage('whale-code-copy'));
		return button;
	};

	const createWrapButton = () => {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'whale-code-wrap';
		const label = getMessage('whale-code-wrap');
		button.setAttribute('aria-label', label);
		button.setAttribute('title', label);
		button.setAttribute('aria-pressed', 'false');
		return button;
	};

	const getLanguageName = (wrapper) => {
		const prefix = 'mw-highlight-lang-';
		const languageClass = wrapper.className
			.split(/\s+/)
			.find((name) => name.startsWith(prefix));
		const language = languageClass?.slice(prefix.length) || '';
		return Object.hasOwn(LANGUAGE_NAMES, language)
			? LANGUAGE_NAMES[language]
			: language;
	};

	const createCopyToolbar = (wrapper) => {
		const toolbar = document.createElement('div');
		toolbar.className = 'whale-code-toolbar';
		const language = getLanguageName(wrapper);
		if (language) {
			const label = document.createElement('span');
			label.className = 'whale-code-language';
			label.textContent = language;
			toolbar.append(label);
		}
		toolbar.append(createWrapButton(), createCopyButton());
		return toolbar;
	};

	const prepareCodeBlock = (pre) => {
		// Source editors may use pre elements for their own rendering.
		// Add controls to rendered code, not to the editor's internal lines.
		if (
			pre.dataset.whaleCodeCopyReady === 'true' ||
			pre.closest(
				'.CodeMirror, .cm-editor, .ace_editor, [contenteditable="true"]',
			)
		) {
			return;
		}

		let wrapper = pre.closest('.mw-highlight');
		if (wrapper) {
			wrapper.classList.add('whale-code-block');
		} else {
			if (!pre.parentNode) {
				return;
			}

			wrapper = document.createElement('div');
			wrapper.className = 'whale-code-block';
			pre.parentNode.insertBefore(wrapper, pre);
			wrapper.append(pre);
		}

		wrapper.prepend(createCopyToolbar(wrapper));
		pre.dataset.whaleCodeCopyReady = 'true';
	};

	const prepareCodeBlocks = (root) => {
		if (!root) {
			return;
		}

		if (root.matches?.('pre')) {
			prepareCodeBlock(root);
		}
		root.querySelectorAll?.('pre').forEach(prepareCodeBlock);
	};

	const showCopyResult = (button, messageKey) => {
		const token = String(++feedbackSequence);
		button.dataset.whaleCodeCopyFeedback = token;
		button.dataset.whaleCodeCopyState =
			messageKey === 'whale-code-copied' ? 'copied' : 'failed';
		setButtonLabel(button, getMessage(messageKey));

		window.setTimeout(() => {
			if (button.dataset.whaleCodeCopyFeedback !== token) {
				return;
			}

			delete button.dataset.whaleCodeCopyFeedback;
			delete button.dataset.whaleCodeCopyState;
			setButtonLabel(button, getMessage('whale-code-copy'));
		}, RESET_DELAY_MS);
	};

	whale.ready(() => {
		prepareCodeBlocks(document.getElementById('mw-content-text') || document);

		mw.hook?.('wikipage.content')?.add(($content) => {
			prepareCodeBlocks($content?.[0] || document);
		});

		document.addEventListener('click', async (event) => {
			const wrap = whale.closest(event.target, '.whale-code-wrap');
			if (wrap) {
				const wrapper = wrap.closest('.whale-code-block');
				const pre = wrapper?.querySelector('pre');
				if (pre) {
					const enabled = wrapper.dataset.whaleCodeWrap !== 'true';
					wrapper.dataset.whaleCodeWrap = String(enabled);
					wrap.setAttribute('aria-pressed', String(enabled));
					pre.scrollLeft = 0;
				}
				return;
			}
			const button = whale.closest(event.target, '.whale-code-copy');
			if (!button) {
				return;
			}

			const pre = button.closest('.whale-code-block')?.querySelector('pre');
			if (!pre) {
				return;
			}

			let copied = false;
			try {
				copied = await whale.copyText(pre.textContent || '');
			} catch {
				copied = false;
			}

			showCopyResult(
				button,
				copied ? 'whale-code-copied' : 'whale-code-copy-failed',
			);
		});
	});
})();
