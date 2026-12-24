// The workshop's passkey. It keeps casual visitors out and is not real security: the site's files are public.
{
	const remembered = 'workshop-open';
	const passkeyHash = '615ed7fb1504b0c724a296d7a69e6c7b2f9ea2c57c1d8206c5afdf392ebdfd25';
	const isOpen = () => localStorage.getItem(remembered) === passkeyHash;

	if (document.currentScript.hasAttribute('data-guard')) {
		// On a 3D viewer or app: back to the form, which returns here afterwards.
		if (!isOpen()) location.replace(`/workshop/?next=${encodeURIComponent(location.pathname)}`);
	} else {
		const form = document.querySelector('#passkey-form');
		const message = form.querySelector('[role=alert]');
		const show = () => document.body.classList.toggle('open', isOpen());
		show();

		form.addEventListener('submit', async (event) => {
			event.preventDefault();
			const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(form.passkey.value.trim()));
			const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
			if (hash !== passkeyHash) {
				message.textContent = 'That passkey is not right.';
				form.passkey.select();
				return;
			}
			localStorage.setItem(remembered, hash);
			const next = new URLSearchParams(location.search).get('next');
			if (next?.startsWith('/workshop/run/')) location.replace(next);
			else show();
		});

		document.querySelector('#lock').addEventListener('click', () => {
			localStorage.removeItem(remembered);
			form.reset();
			message.textContent = '';
			show();
		});
	}
}
