(() => {
	const INTERVAL = 60 * 1000;

	whale.ready(() => {
		const pageId = Number(mw.config.get('wgArticleId'));
		const revisionId = Number(mw.config.get('wgRevisionId'));
		const pageName = mw.config.get('wgPageName');
		const missing =
			pageId === 0 &&
			revisionId === 0 &&
			typeof pageName === 'string' &&
			pageName.trim() !== '' &&
			Boolean(document.querySelector('.whale-not-found'));
		const url = new URL(location.href);
		if (
			mw.config.get('wgAction') !== 'view' ||
			!mw.config.get('wgIsArticle') ||
			(!missing && pageId <= 0) ||
			!Number.isInteger(pageId) ||
			(!missing && revisionId <= 0) ||
			!Number.isInteger(revisionId) ||
			revisionId !== Number(mw.config.get('wgCurRevisionId')) ||
			url.searchParams.has('oldid') ||
			url.searchParams.has('diff') ||
			url.searchParams.has('veaction')
		)
			return;

		let timer = null;
		let pending = false;
		let notified = false;
		let suspended = false;
		let lastAttempt = -Infinity;
		const editorOpen = () =>
			Boolean(
				document.querySelector(
					'.ve-activated, .ve-activating, .ve-active, #wpTextbox1',
				),
			);
		const showNotice = (page, created) => {
			const notice = document.createElement('div');
			const message = document.createElement('span');
			const latest = document.createElement('a');
			const close = document.createElement('button');
			notice.className = 'whale-revision-notice';
			notice.setAttribute('role', 'status');
			notice.setAttribute('aria-atomic', 'true');
			message.textContent = mw
				.message(
					created
						? 'whale-revision-notice-created'
						: 'whale-revision-notice-message',
				)
				.text();
			latest.className = 'whale-btn whale-btn-primary';
			const target = new URL(
				mw.util.getUrl(page.title, { action: 'view' }),
				location.href,
			);
			if (url.searchParams.has('useskin'))
				target.searchParams.set('useskin', url.searchParams.get('useskin'));
			target.hash = location.hash;
			latest.href = target.href;
			latest.textContent = mw
				.message(
					created
						? 'whale-revision-notice-view-page'
						: 'whale-revision-notice-view-latest',
				)
				.text();
			close.type = 'button';
			close.className = 'whale-revision-notice-close';
			close.setAttribute('aria-label', mw.message('close').text());
			close.textContent = '×';
			close.addEventListener('click', () => notice.remove());
			notice.append(message, latest, close);
			document.body.append(notice);
		};
		const schedule = (delay = INTERVAL) => {
			window.clearTimeout(timer);
			if (!notified && !suspended && !document.hidden)
				timer = window.setTimeout(check, delay);
		};
		const check = async () => {
			window.clearTimeout(timer);
			if (notified || suspended || pending || document.hidden) return;
			if (editorOpen()) {
				schedule();
				return;
			}
			const remaining = INTERVAL - (Date.now() - lastAttempt);
			if (remaining > 0) {
				schedule(remaining);
				return;
			}
			pending = true;
			lastAttempt = Date.now();
			try {
				const api = await whale.getApi();
				if (suspended || document.hidden || editorOpen()) return;
				const response = await api.get({
					action: 'query',
					prop: 'info',
					...(missing ? { titles: pageName } : { pageids: pageId }),
					formatversion: 2,
					maxage: 0,
					smaxage: 0,
				});
				const page = response?.query?.pages?.find(
					(item) =>
						!item.missing &&
						!item.invalid &&
						(missing
							? Number.isInteger(item.pageid) && item.pageid > 0
							: item.pageid === pageId),
				);
				// VisualEditor may save and replace the displayed revision in place.
				const displayedRevision = Number(mw.config.get('wgRevisionId'));
				if (
					!suspended &&
					!editorOpen() &&
					typeof page?.title === 'string' &&
					Number.isInteger(page.lastrevid) &&
					Number.isInteger(displayedRevision) &&
					(displayedRevision > 0 || (missing && displayedRevision === 0)) &&
					page.lastrevid > displayedRevision
				) {
					notified = true;
					showNotice(page, displayedRevision === 0);
				}
			} catch {
				// A failed check must not interrupt reading; try again on the next tick.
			} finally {
				pending = false;
				schedule();
			}
		};
		// A returning tab checks once it is due, without a burst of catch-up requests.
		document.addEventListener('visibilitychange', () => {
			if (document.hidden) window.clearTimeout(timer);
			else check();
		});
		window.addEventListener('pagehide', () => {
			suspended = true;
			window.clearTimeout(timer);
		});
		window.addEventListener('pageshow', (event) => {
			if (event.persisted) {
				suspended = false;
				check();
			}
		});
		check();
	});
})();
