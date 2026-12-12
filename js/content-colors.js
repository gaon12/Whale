(() => {
	const prepareColors = (root = document) => {
		const surfaces = [
			...(root.matches?.('[style]') ? [root] : []),
			...root.querySelectorAll('[style]'),
		];
		for (const surface of surfaces) {
			if (!surface.closest('#mw-content-text')) continue;
			surface.classList.remove(
				'whale-authored-light-surface',
				'whale-authored-dark-surface',
			);
			const background = surface.style.backgroundColor;
			if (!background || background.includes('var(')) continue;
			const channels = getComputedStyle(surface).backgroundColor.match(
				/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/,
			);
			// Transparent surfaces depend on the surrounding page's theme.
			if (!channels || (channels[4] && Number(channels[4]) < 1)) continue;
			const linear = channels.slice(1, 4).map((channel) => {
				const value = Number(channel) / 255;
				return value <= 0.04045
					? value / 12.92
					: ((value + 0.055) / 1.055) ** 2.4;
			});
			const luminance =
				linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
			const light = luminance > 0.179;
			surface.classList.toggle('whale-authored-light-surface', light);
			surface.classList.toggle('whale-authored-dark-surface', !light);
		}
	};

	whale.ready(() => {
		prepareColors();
		mw.hook('wikipage.content').add(($content) => {
			prepareColors($content?.[0] || document);
		});
	});
})();
