// Tabs: each tab is a link to its panel, so an address like /projects/#resilience opens that project.
for (const tabs of document.querySelectorAll('.tabs')) {
	const links = [...tabs.querySelectorAll('[role=tab]')];
	const select = (chosen) => {
		for (const link of links) {
			const selected = link === chosen;
			link.setAttribute('aria-selected', selected);
			link.tabIndex = selected ? 0 : -1;
			document.getElementById(link.getAttribute('aria-controls')).hidden = !selected;
		}
	};
	const fromAddress = () => links.find((link) => link.hash === location.hash) ?? links[0];

	tabs.classList.add('ready');
	select(fromAddress());
	addEventListener('hashchange', () => select(fromAddress()));
	tabs.addEventListener('click', (event) => {
		const link = event.target.closest('[role=tab]');
		if (!link) return;
		event.preventDefault();
		history.replaceState(null, '', link.hash);
		select(link);
	});
	tabs.addEventListener('keydown', (event) => {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
		const at = links.indexOf(event.target);
		if (!step || at < 0) return;
		event.preventDefault();
		const next = links[(at + step + links.length) % links.length];
		history.replaceState(null, '', next.hash);
		select(next);
		next.focus();
	});
}

// Games and 3D viewers are large, so they load only when asked for.
for (const player of document.querySelectorAll('.player')) {
	player.querySelector('button').addEventListener('click', () => {
		const frame = document.createElement('iframe');
		frame.src = player.dataset.src;
		frame.title = player.querySelector('button').textContent;
		frame.allow = 'autoplay; fullscreen; gamepad; accelerometer; gyroscope; magnetometer; pointer-lock';
		frame.allowFullscreen = true;
		player.replaceChildren(frame);
		// Not on iPhones, which cannot show part of a page full screen.
		if (player.dataset.src === '/play/resilience/' && document.fullscreenEnabled) {
			const full = document.createElement('button');
			full.type = 'button';
			full.className = 'button full';
			full.textContent = 'Full screen';
			full.addEventListener('click', async () => {
				await frame.requestFullscreen();
				frame.contentWindow.focus();
			});
			player.append(full);
		}
		frame.addEventListener('load', () => frame.contentWindow.focus());
	});
}
