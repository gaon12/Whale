(() => {
	// Change only the words. Replacing the whole button would remove its icon.
	const showButtonMessage = (button, message) => {
		const label = button.querySelector('.tools-share-label');
		if (!label) {
			return;
		}
		const original = button.dataset.originalLabel || label.textContent;
		button.dataset.originalLabel = original;
		label.textContent = message;
		window.setTimeout(() => {
			label.textContent = original;
		}, 1600);
	};

	const getShareData = () => {
		let host = mw.config.get('wgServer');
		const namespace = mw.config.get('wgNamespaceNumber');
		let title = mw.config.get('wgTitle');
		const siteName = mw.config.get('wgSiteName');

		if (host.startsWith('//')) {
			host = location.protocol + host;
		}

		if (namespace) {
			title = `${mw.config.get('wgFormattedNamespaces')[namespace]}:${title}`;
		}

		return {
			title,
			text: `${title} - ${siteName}`,
			url: `${host}${mw.config.get('wgScriptPath')}/index.php?curid=${mw.config.get('wgArticleId')}`,
			hashtags: [siteName.replace(/ /g, '_')],
		};
	};

	whale.ready(() => {
		document.addEventListener('click', async (event) => {
			const button = whale.closest(event.target, '.tools-share');
			if (!button) {
				return;
			}

			event.preventDefault();
			const shareData = getShareData();

			if (navigator.share) {
				navigator.share(shareData).catch((error) => {
					console.error('Share API error: ', error);
				});
				return;
			}

			try {
				if (await whale.copyText(shareData.url)) {
					showButtonMessage(button, mw.msg('whale-share-copied'));
				}
			} catch (error) {
				console.error('Clipboard API error: ', error);
			}
		});
	});
})();
