// Turns the property finder into files that need no server: node export.mjs <project> <copy of it> <output>
import { cpSync, mkdirSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [project, copy, output] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(copy, file)));
const write = (file, data) => {
	mkdirSync(dirname(join(output, file)), { recursive: true });
	writeFileSync(join(output, file), typeof data === 'string' ? data : JSON.stringify(data));
};

// Uses only what the app has already downloaded. Old map layers count as fresh, so nothing asks for new ones.
globalThis.fetch = async () => { throw Object.assign(new Error('the export stays offline'), { fatal: true }); };
for (const file of readdirSync(join(copy, 'data', 'geo'), { recursive: true })) utimesSync(join(copy, 'data', 'geo', file), new Date(), new Date());
const original = new DatabaseSync(join(project, 'data', 'properties.db'), { readOnly: true });
await backup(original, join(copy, 'data', 'properties.db'));
original.close();

const { config } = await load('lib/util.js');
const { db, getSetting } = await load('lib/db.js');
db.exec('DELETE FROM user_meta; DELETE FROM alerts;');
const { buildProperties } = await load('lib/properties.js');
const { loadGeodata, layersFor, distanceGrid, volcanoesFor, VOLC_HAZARDS } = await load('lib/geodata.js');
const { climateGrid } = await load('lib/climate.js');
const { FEMA_MAPSERVER, WHP_IMAGESERVER } = await load('lib/hazards.js');
const { SOIL_WMS, USE_CODES, TAX_RATE_EST, NHD, TIGER_ROADS } = await load('lib/details.js');
const { publicStates } = await load('lib/states.js');
const { hoaStatus, hasRoadAccess, roadAccessUnclear } = await load('public/shared.js');

/** Listing descriptions belong to their sites. Only the facts that the filters read from them are kept. */
function facts(property) {
	const { remarks, hoaFee } = property;
	const hoa = hoaFee ? null : hoaStatus({ remarks });
	const found = [
		hasRoadAccess({ remarks, roadAccess: 'touches' }) ? hasRoadAccess({ remarks, roadAccess: 'none' }) && 'road access' : 'landlocked',
		hoa && (hoa === 'yes' ? 'HOA' : 'no HOA'),
	].filter(Boolean);
	return found.length ? `The listing mentions: ${found.join(', ')}.` : null;
}

const states = config.states;
const counts = {};
for (const state of states) {
	await loadGeodata(state, () => {});
	const lots = {};
	const properties = buildProperties({ state, withGeometry: true }).filter(({ active }) => active).map((property) => {
		const kept = { ...property, remarks: facts(property) };
		for (const rule of [hoaStatus, hasRoadAccess, roadAccessUnclear]) {
			if (rule(kept) !== rule(property)) throw new Error(`${rule.name} no longer gives the same answer for ${property.id}: update facts() in export.mjs`);
		}
		if (kept.parcel) {
			const { geometry, ...parcel } = kept.parcel;
			kept.parcel = parcel;
			if (geometry) lots[kept.id] = geometry;
		}
		return kept;
	});
	if (!properties.length) throw new Error(`There are no listings for ${state}. Start the app once so it can collect them.`);
	counts[state] = { props: properties.length, active: properties.length };
	write(`data/${state}/properties.json`, properties);
	write(`data/${state}/lots.json`, lots);

	const layers = layersFor(state);
	const maps = {
		trails: layers.allTrailsFC, trailheads: layers.allTrailheadsFC, beaches: layers.beachesFC, parks: layers.parksFC, forests: layers.forestsFC,
		tracts: layers.tractsFC, outline: layers.outlineFC, lahar: layers.laharFC, stateLands: layers.stateLandsFC,
	};
	for (const [name, map] of Object.entries(maps)) if (map?.features.length) write(`data/${state}/layer-${name}.json`, map);
	write(`data/${state}/layer-volcanoes.json`, volcanoesFor(state));
	for (const kind of ['trail', 'trailhead', 'park', 'forest', 'dnr', 'beach', 'volcano']) {
		const grid = distanceGrid(state, kind);
		if (grid.values.some((value) => value !== null)) write(`data/${state}/grid-${kind}.json`, grid);
	}
	for (const kind of ['rain', 'solar']) {
		const grid = climateGrid(state, kind);
		if (grid) write(`data/${state}/grid-${kind}.json`, grid);
	}
	console.log(`${state}: ${properties.length} listings`);
}
write('data/app.json', {
	states: { enabled: states, states: publicStates() },
	endpoints: { fema: FEMA_MAPSERVER, whp: WHP_IMAGESERVER, volcHazards: VOLC_HAZARDS, soilWms: SOIL_WMS, nhd: NHD, roads: TIGER_ROADS, useCodes: USE_CODES, taxRate: TAX_RATE_EST },
	lastRefresh: getSetting('last_refresh'),
	counts,
	// The Raspberry Pi relay behind the "Update listings" button (public address; the PC's token stays on the PC).
	relay: config.relay?.url || null,
});

// The app's own page, with its server calls answered by server.js and nothing that only works on Colton's PC.
const page = (file, changes) => {
	let text = readFileSync(join(copy, 'public', file), 'utf8');
	for (const [from, to] of changes) {
		if (!text.includes(from)) throw new Error(`${file} no longer contains "${from}": update the changes in export.mjs`);
		text = text.replaceAll(from, to);
	}
	write(file, text);
};
page('index.html', [
	['"/vendor/', '"vendor/'],
	['"/style.css"', '"style.css"'],
	['  <script type="module" src="/app.js">', '  <script src="server.js"></script>\n  <script type="module" src="app.js">'],
	['</head>', `  <style>${config.relay?.url ? '' : '#btnRefresh, '}#btnAlerts, #btnLog, #btnSettings, #exportCsv { display: none; }</style>\n</head>`],
]);
page('app.js', [
	["'/tiles/terrarium/{z}/{x}/{y}.png'", "'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'"],
	['const img = new Image();', "const img = new Image(); img.crossOrigin = 'anonymous';"],
	['Still downloading this data. Try again in a few minutes.', 'This snapshot has no such data for this state.'],
	['<div>Still downloading.</div>', '<div>This snapshot has no such data for this state.</div>'],
	['Looking these up in the background. Check back in a few minutes.', 'Not in this snapshot.'],
	["'downloading…'", "'not in this snapshot'"],
]);
page('shared.js', []);
page('style.css', []);
cpSync(join(project, 'node_modules', 'leaflet', 'dist'), join(output, 'vendor', 'leaflet'), { recursive: true, filter: (file) => !file.endsWith('.map') && !file.endsWith('-src.js') && !file.endsWith('.esm.js') });
cpSync(join(dirname(fileURLToPath(import.meta.url)), 'server.js'), join(output, 'server.js'));
// The address lookup runs in the browser with the app's own lookup code (files with no Node imports).
for (const file of ['http.js', 'geo-math.js', 'hazard-lookups.js', 'details.js', 'geocode.js', 'states.js', 'poi-core.js']) cpSync(join(copy, 'lib', file), join(output, 'lib', file));
cpSync(join(dirname(fileURLToPath(import.meta.url)), 'poi.js'), join(output, 'poi.js'));
process.exit(0);