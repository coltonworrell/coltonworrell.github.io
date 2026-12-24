// Stands in for the app's server: answers its /api calls from files, and keeps the visitor's own choices in this browser.
{
	const network = window.fetch.bind(window);
	const files = {};
	const file = (name) => files[name] ??= network(`data/${name}.json`).then((response) => { if (!response.ok) throw new Error(`${name} is not in this snapshot`); return response.json(); });
	const recall = (key) => JSON.parse(localStorage.getItem(`property-finder-${key}`));
	const keep = (key, value) => localStorage.setItem(`property-finder-${key}`, JSON.stringify(value));

	const answers = {
		states: async () => (await file('app')).states,
		endpoints: async () => (await file('app')).endpoints,
		properties: async (state) => {
			const notes = recall('notes') ?? {};
			return { previousOpen: null, state, properties: (await file(`${state}/properties`)).map((property) => ({ ...property, ...notes[property.id] })) };
		},
		parcel: async (state, id) => (await file(`${state}/lots`))[id] ?? null,
		layer: (state, name) => file(`${state}/layer-${name}`),
		grid: (state, name) => file(`${state}/grid-${name}`),
		status: async (state) => {
			const { counts, lastRefresh } = await file('app');
			return { running: false, errors: [], log: [], runs: [], climate: { running: false }, unseenAlerts: 0, statesDone: 0, layersReady: true, counts: counts[state], byState: counts, lastRefresh };
		},
		settings: async (state, key, body) => (body ? keep(key, body) : recall(key)),
		meta: async (state, id, { status, ...rest }) => keep('notes', { ...recall('notes'), [id]: { ...rest, myStatus: status } }),
	};

	let state = null;
	window.fetch = async (address, options) => {
		const url = new URL(address, 'http://app');
		if (!url.pathname.startsWith('/api/')) return network(address, options);
		state = url.searchParams.get('state') ?? state;
		const [, , name, id] = url.pathname.split('/').map(decodeURIComponent);
		try {
			return new Response(JSON.stringify(await answers[name](state, id, options?.body && JSON.parse(options.body)) ?? null));
		} catch (error) {
			return new Response(JSON.stringify({ error: error.message }), { status: 404 });
		}
	};
}