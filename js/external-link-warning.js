(() => {
	let pendingUrl = '';
	let decodedVisible = false;
	let trustedOrigins = new Set();
	let trustedDomains = [];
	let warnInterwiki = false;
	let warnWikiDomain = false;
	let warnSubdomains = true;
	const wikiHost = new URL(location.href).hostname.replace(/\.$/, '');

	const getModal = () => document.getElementById('whale-external-link-modal');
	const getUrlBox = () =>
		getModal()?.querySelector('[data-whale-external-url]');
	const getContinueLink = () =>
		getModal()?.querySelector('[data-whale-external-continue]');
	const getToggle = () =>
		getModal()?.querySelector('[data-whale-external-toggle]');

	const decodeUrl = (url) => {
		try {
			return decodeURI(url);
		} catch {
			return url;
		}
	};

	const getMessage = (key) => mw.message(key).text();
	const readList = (modal, attribute) => {
		try {
			const values = JSON.parse(modal.getAttribute(attribute) || '[]');
			return Array.isArray(values) ? values : [];
		} catch {
			return [];
		}
	};

	const normalizeDomain = (entry) => {
		if (typeof entry !== 'string') return null;
		const value = entry.trim();
		const wildcard = value.startsWith('*.');
		const domain = wildcard ? value.slice(2) : value;
		if (!domain || /[\s/:?#@\\%*]/u.test(domain)) return null;
		try {
			const host = new URL(`https://${domain}`).hostname.replace(/\.$/, '');
			if (
				host.length > 253 ||
				host
					.split('.')
					.some(
						(label) =>
							label.length > 63 ||
							!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label),
					)
			)
				return null;
			return { host, wildcard };
		} catch {
			return null;
		}
	};

	const setDisplayedUrl = () => {
		const urlBox = getUrlBox();
		const toggle = getToggle();
		if (!urlBox || !toggle) {
			return;
		}

		const decodedUrl = decodeUrl(pendingUrl);
		const canToggle = decodedUrl !== pendingUrl;

		urlBox.textContent = decodedVisible && canToggle ? decodedUrl : pendingUrl;
		toggle.hidden = !canToggle;
		toggle.textContent = getMessage(
			decodedVisible
				? 'whale-external-link-show-original'
				: 'whale-external-link-show-decoded',
		);
	};

	const isExternalLink = (link) => {
		if (!link || link.closest('#whale-external-link-modal')) {
			return false;
		}

		const href = link.getAttribute('href');
		if (!href || href.startsWith('#')) {
			return false;
		}

		try {
			const url = new URL(href, location.href);
			if (url.protocol !== 'http:' && url.protocol !== 'https:') {
				return false;
			}
			const classes = (link.getAttribute('class') || '').split(/\s+/);
			const relations = (link.getAttribute('rel') || '').split(/\s+/);
			const interwiki =
				classes.includes('extiw') ||
				relations.includes('mw:WikiLink/Interwiki');
			// Internal article and interface links always keep normal navigation.
			if (
				!interwiki &&
				(relations.includes('mw:WikiLink') ||
					(url.origin === location.origin && !classes.includes('external')))
			)
				return false;
			if (interwiki && !warnInterwiki) return false;

			const host = url.hostname.replace(/\.$/, '');
			if (host === wikiHost && !warnWikiDomain) return false;
			if (host.endsWith(`.${wikiHost}`) && !warnSubdomains) return false;
			const trustedDomain = trustedDomains.some((domain) =>
				domain.wildcard
					? host.endsWith(`.${domain.host}`)
					: host === domain.host,
			);
			return !trustedOrigins.has(url.origin) && !trustedDomain;
		} catch {
			return false;
		}
	};

	const openWarning = (link, event) => {
		const modal = getModal();
		const continueLink = getContinueLink();
		if (!modal || !continueLink) {
			return false;
		}

		pendingUrl = new URL(link.getAttribute('href'), location.href).href;
		decodedVisible = false;

		continueLink.href = pendingUrl;
		continueLink.target =
			event.button === 1 || event.ctrlKey || event.metaKey || event.shiftKey
				? '_blank'
				: link.target || '_self';
		setDisplayedUrl();
		document.dispatchEvent(
			new CustomEvent('whale:openModal', {
				detail: { modal, trigger: link },
			}),
		);
		return true;
	};

	whale.ready(() => {
		const modal = getModal();
		if (!modal) {
			return;
		}
		warnInterwiki = modal.getAttribute('data-whale-warn-interwiki') === 'true';
		warnWikiDomain =
			modal.getAttribute('data-whale-warn-wiki-domain') === 'true';
		warnSubdomains =
			modal.getAttribute('data-whale-warn-subdomains') !== 'false';
		trustedOrigins = new Set(
			readList(modal, 'data-whale-trusted-origins').flatMap((origin) => {
				if (typeof origin !== 'string') return [];
				try {
					const url = new URL(origin);
					return ['http:', 'https:'].includes(url.protocol) ? [url.origin] : [];
				} catch {
					return [];
				}
			}),
		);
		trustedDomains = readList(modal, 'data-whale-trusted-domains')
			.map(normalizeDomain)
			.filter(Boolean);
		const onLinkClick = (event) => {
			if (
				event.defaultPrevented ||
				(event.type === 'click' ? event.button !== 0 : event.button !== 1)
			) {
				return;
			}
			const toggle = whale.closest(
				event.target,
				'[data-whale-external-toggle]',
			);
			if (toggle) {
				event.preventDefault();
				decodedVisible = !decodedVisible;
				setDisplayedUrl();
				return;
			}

			const link = whale.closest(event.target, 'a[href]');
			if (!isExternalLink(link)) {
				return;
			}

			if (openWarning(link, event)) {
				event.preventDefault();
			}
		};
		document.addEventListener('click', onLinkClick);
		document.addEventListener('auxclick', onLinkClick);
	});
})();
