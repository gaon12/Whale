(() => {
	whale.ready(() => {
		document.querySelectorAll('.whale-contrib-grid').forEach((grid, index) => {
			const days = [...grid.querySelectorAll('button.whale-contrib-day')];
			if (!days.length) {
				return;
			}

			const tooltip = document.createElement('div');
			tooltip.id = `whale-contrib-tooltip-${index}`;
			tooltip.className = 'whale-contrib-tooltip';
			tooltip.setAttribute('role', 'tooltip');
			tooltip.hidden = true;
			document.body.append(tooltip);
			let activeDay = null;

			const hide = () => {
				activeDay?.removeAttribute('aria-describedby');
				activeDay = null;
				tooltip.hidden = true;
			};

			const show = (day) => {
				hide();
				activeDay = day;
				tooltip.textContent = day.getAttribute('aria-label');
				tooltip.hidden = false;
				day.setAttribute('aria-describedby', tooltip.id);
				const cell = day.getBoundingClientRect();
				const box = tooltip.getBoundingClientRect();
				const center = cell.left + cell.width / 2;
				const left = Math.max(
					8,
					Math.min(
						center - box.width / 2,
						document.documentElement.clientWidth - box.width - 8,
					),
				);
				const above = cell.top - box.height - 10;
				tooltip.style.left = `${left}px`;
				tooltip.style.top = `${above >= 8 ? above : cell.bottom + 10}px`;
				tooltip.dataset.side = above >= 8 ? 'above' : 'below';
				tooltip.style.setProperty(
					'--whale-contrib-tooltip-arrow',
					`${center - left}px`,
				);
			};

			for (const [dayIndex, day] of days.entries()) {
				day.tabIndex = dayIndex === 0 ? 0 : -1;
				// The custom tooltip replaces the browser's delayed title popup.
				day.removeAttribute('title');
			}
			const getDay = (target) => target.closest?.('button.whale-contrib-day');
			const showPointerDay = (event) => {
				const day = getDay(event.target);
				if (day && day !== activeDay) show(day);
			};
			grid.addEventListener('pointerover', showPointerDay);
			grid.addEventListener('pointermove', showPointerDay);
			grid.addEventListener('pointerout', (event) => {
				if (
					activeDay !== document.activeElement &&
					!activeDay?.contains(event.relatedTarget)
				)
					hide();
			});
			grid.addEventListener('focusin', (event) => {
				const day = getDay(event.target);
				if (!day) return;
				for (const item of days) item.tabIndex = item === day ? 0 : -1;
				show(day);
				// Focus can scroll the grid. Restore its tooltip after that scroll.
				window.requestAnimationFrame(() => {
					if (document.activeElement === day) show(day);
				});
			});
			grid.addEventListener('focusout', hide);
			grid.addEventListener('keydown', (event) => {
				if (event.key === 'Escape') {
					hide();
					return;
				}
				const dayIndex = days.indexOf(getDay(event.target));
				const offsets = {
					ArrowUp: -1,
					ArrowDown: 1,
					ArrowLeft: -7,
					ArrowRight: 7,
					Home: -days.length,
					End: days.length,
				};
				if (dayIndex < 0 || !Object.hasOwn(offsets, event.key)) return;
				event.preventDefault();
				days[
					Math.max(0, Math.min(days.length - 1, dayIndex + offsets[event.key]))
				].focus();
			});
			document.addEventListener('click', (event) => {
				const day = getDay(event.target);
				if (day && grid.contains(day)) show(day);
				else hide();
			});
			document.addEventListener('scroll', hide, true);
			document.addEventListener('keydown', (event) => {
				if (event.key === 'Escape') hide();
			});
			window.addEventListener('resize', hide);
		});
	});
})();
