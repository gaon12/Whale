(() => {
	const anchorSelector = [
		'.toc ul li > a[href^="#"]',
		'#fixed-toc ul li > a[href^="#"]',
		'.mw-cite-backlink > a[href^="#"]',
		'.mw-cite-backlink > * > a[href^="#"]',
		'#preftoc li > a[href^="#"]',
	].join(',');

	const getPageTarget = () => whale.getAnchorTarget(window.location.hash);

	// The browser cannot scroll to closed content. Open it, then scroll.
	const showHiddenPageTarget = () => {
		const target = getPageTarget();
		if (target && whale.isHidden(target)) {
			whale.scrollToTarget(target);
		}
	};

	if (document.readyState === 'complete') {
		// The page loaded first. Wait until layout.js can open closed content.
		window.setTimeout(showHiddenPageTarget);
	} else {
		window.addEventListener('load', () => {
			whale.scrollToTarget(getPageTarget());
		});
	}
	window.addEventListener('hashchange', showHiddenPageTarget);

	document.addEventListener('click', (event) => {
		const headlineNumber = whale.closest(event.target, '.mw-headline-number');
		if (headlineNumber) {
			event.preventDefault();
			whale.scrollToTarget(document.getElementById('toctitle'));
			return;
		}

		const link = whale.closest(event.target, anchorSelector);
		const target = whale.getAnchorTarget(link?.getAttribute('href'));

		if (!target) {
			// Open closed content first. The browser then follows the link itself.
			const pageLink = whale.closest(event.target, 'a[href^="#"]');
			const pageTarget = whale.getAnchorTarget(pageLink?.getAttribute('href'));
			if (pageTarget && whale.isHidden(pageTarget)) {
				whale.revealTarget(pageTarget);
			}
			return;
		}

		event.preventDefault();

		if (link.closest('#preftoc')) {
			window.scrollTo({ top: 0, behavior: 'smooth' });
			return;
		}

		whale.scrollToTarget(target);
	});
})();
