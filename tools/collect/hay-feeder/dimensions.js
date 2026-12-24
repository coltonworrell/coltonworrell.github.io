{
	const shipped = /* the saved dimensions */ {};
	const network = window.fetch;
	window.fetch = async (address, options) => {
		if (address !== '/dimensions') return network(address, options);
		if (options?.method === 'POST') localStorage.setItem('hay-feeder-dimensions', options.body);
		return new Response(localStorage.getItem('hay-feeder-dimensions') ?? JSON.stringify(shipped));
	};
}