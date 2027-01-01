// The address lookup for the website snapshot, which has no server: the same lookup as the app's /api/poi,
// run in the browser. The app's own files do the work (copied into lib/ by export.mjs): geocode.js finds the
// address, poi-core.js measures distances with this snapshot's map layers, and details.js and hazard-lookups.js
// ask the same public services the app asks (they all answer browsers).
import { geocode, pointLabel } from './lib/geocode.js';
import { inRings } from './lib/geo-math.js';
import { indexLayers, localMetrics, toPoi, NOT_FOUND, outsideMessage } from './lib/poi-core.js';
import { floodZone, fireClass } from './lib/hazard-lookups.js';
import { lookupDetails } from './lib/details.js';

const indexes = {};
const optional = (file, name) => file(name).catch(() => null);

async function layersFor(state, file) {
	return (indexes[state] ??= (async () => {
		const names = ['trails', 'trailheads', 'beaches', 'parks', 'forests', 'stateLands', 'tracts', 'lahar', 'volcanoes'];
		const loaded = await Promise.all(names.map((name) => optional(file, `${state}/layer-${name}`)));
		return indexLayers(Object.fromEntries(names.map((name, i) => [name, loaded[i] ?? undefined])));
	})());
}

/** Nearest value of one of the snapshot's climate grids (the app interpolates the same samples). */
async function gridValue(state, kind, lon, lat, file) {
	const g = await optional(file, `${state}/grid-${kind}`);
	if (!g) return null;
	const i = Math.round((lon - g.w) / g.step), j = Math.round((lat - g.s) / g.step);
	return i >= 0 && i < g.nx && j >= 0 && j < g.ny ? g.values[j * g.nx + i] : null;
}

/** Elevation from the same Terrarium terrain tiles the app uses, decoded in a canvas. */
async function elevation(lon, lat) {
	const z = 12, n = 2 ** z;
	const xf = ((lon + 180) / 360) * n;
	const yf = ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
	const x = Math.floor(xf), y = Math.floor(yf);
	const img = new Image();
	img.crossOrigin = 'anonymous';
	img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
	await img.decode();
	const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	ctx.drawImage(img, 0, 0);
	const [r, g, b] = ctx.getImageData(Math.min(255, Math.floor((xf - x) * 256)), Math.min(255, Math.floor((yf - y) * 256)), 1, 1).data;
	return Math.round(r * 256 + g + b / 256 - 32768);
}

async function stateFor(hit, enabled, file) {
	if (hit.state && enabled.includes(hit.state)) return hit.state;
	for (const state of enabled) {
		const outline = await optional(file, `${state}/layer-outline`);
		const rings = (outline?.features || []).flatMap((f) => (f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat()));
		if (rings.length && inRings(hit.lon, hit.lat, rings)) return state;
	}
	return null;
}

/** params: URLSearchParams with q, or lat and lon. file: the snapshot's file loader. */
export async function lookup(params, file) {
	const q = params.get('q'), lat = +params.get('lat'), lon = +params.get('lon');
	const hit = q ? await geocode(q) : pointLabel(lat, lon);
	if (!hit || !Number.isFinite(hit.lat) || !Number.isFinite(hit.lon)) return { found: false, error: NOT_FOUND };
	const app = await file('app');
	const enabled = app.states.enabled;
	const state = await stateFor(hit, enabled, file);
	if (!state) return { found: false, error: outsideMessage(enabled.map((s) => app.states.states[s].name)) };
	const safe = (promise) => promise.catch(() => null);
	const [L, fz, fire, elev, rain, solar, details] = await Promise.all([
		layersFor(state, file), safe(floodZone(hit.lon, hit.lat)), safe(fireClass(hit.lon, hit.lat)), safe(elevation(hit.lon, hit.lat)),
		gridValue(state, 'rain', hit.lon, hit.lat, file), gridValue(state, 'solar', hit.lon, hit.lat, file), lookupDetails(state, hit.lon, hit.lat),
	]);
	const metrics = {
		flood_zone: fz?.zone ?? null, flood_sfha: fz?.sfha ?? null, fire_class: fire, elevation_m: elev,
		...localMetrics(L, hit.lon, hit.lat), rain_in: rain, solar_kwh: solar,
	};
	return { found: true, label: hit.label, state, poi: toPoi(hit, state, metrics, details) };
}
