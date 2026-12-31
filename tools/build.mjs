// Assembles the website into _site/. No dependencies: node tools/build.mjs
//
//   src/pages/*.html      one page each; the first line holds its settings as <!--{ JSON }-->
//   src/layout.html       the frame around every page
//   src/projects.json     every project, in tab order
//   src/projects/*.html   what a project's tab says
//   src/assets, public    copied as they are
//   builds/<id>/          a project's finished build (tools/publish.ps1 makes it; the deploy downloads it)
//
// SITE_DOWNLOADS is set by the deploy: the address of the GitHub release that holds the big files.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, '_site');
const downloadsAddress = process.env.SITE_DOWNLOADS || '/downloads';
const read = (...path) => readFileSync(join(root, ...path), 'utf8');
const escape = (text) => String(text ?? '').replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]);
const megabytes = (bytes) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${Math.round(bytes / 1e6)} MB`);
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' });

rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
cpSync(join(root, 'public'), site, { recursive: true });
cpSync(join(root, 'src', 'assets'), join(site, 'assets'), { recursive: true });

const projects = JSON.parse(read('src', 'projects.json')).map((project) => {
	const folder = join(root, 'builds', project.id);
	const build = existsSync(join(folder, 'build.json')) ? JSON.parse(readFileSync(join(folder, 'build.json'), 'utf8')) : null;
	const address = `/${project.gated ? 'workshop/run' : 'play'}/${project.id}/`;
	if (build && existsSync(join(folder, 'web'))) {
		cpSync(join(folder, 'web'), join(site, address), { recursive: true });
		if (project.gated) addGate(join(site, address));
	}
	if (build && !process.env.SITE_DOWNLOADS && existsSync(join(folder, 'downloads'))) {
		cpSync(join(folder, 'downloads'), join(site, 'downloads'), { recursive: true });
	}
	return { ...project, build, address };
});

/** Pages behind the passkey send visitors who have not entered it to the passkey form. */
function addGate(folder) {
	for (const entry of readdirSync(folder, { withFileTypes: true, recursive: true })) {
		if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
		const file = join(entry.parentPath, entry.name);
		const html = readFileSync(file, 'utf8');
		const tags = '<meta name="robots" content="noindex"><script src="/assets/gate.js" data-guard></script>';
		const gated = html.replace(/<head[^>]*>|<meta charset[^>]*>/i, (tag) => tag + tags);
		if (gated === html) throw new Error(`No place for the passkey check in ${file}`);
		writeFileSync(file, gated);
	}
}

const playArea = ({ play, name, address, build }) => (!play || !build ? '' : `
	<div class="player ${play.shape ?? ''}" data-src="${address}${play.page ?? ''}">
		<img src="${play.picture}" alt="${escape(play.alt)}" loading="lazy">
		<button type="button" class="button">${escape(play.label)}</button>
	</div>
	<p class="note">${play.note ? `${escape(play.note)} ` : ''}<a href="${address}${play.page ?? ''}">Open ${escape(name)} full screen</a></p>`);

const downloadList = ({ build }) => (!build?.downloads?.length ? '' : `
	<ul class="downloads">${build.downloads.map(({ file, label, size }) => `
		<li><a class="button" href="${downloadsAddress}/${encodeURIComponent(file)}" download>${escape(label)}</a> <span>${escape(file)}, ${megabytes(size)}</span></li>`).join('')}
	</ul>`);

const buildLine = ({ build }) => (build ? `<p class="note">${build.version ? `Version ${escape(build.version)}, updated` : 'Updated'} ${day(build.published)}.</p>` : '');

const panel = (project) => `
	<section class="panel" id="${project.id}" role="tabpanel" aria-labelledby="tab-${project.id}">
		<h2>${escape(project.name)}</h2>
		${read('src', 'projects', project.text ?? `${project.id}.html`)
			.replaceAll('{{play}}', () => playArea(project))
			.replaceAll('{{downloads}}', () => downloadList(project))}
		${buildLine(project)}
	</section>`;

const tabs = (chosen, label) => `
	<div class="tabs">
		<div role="tablist" aria-label="${label}">${chosen.map(({ id, name }) => `
			<a role="tab" id="tab-${id}" href="#${id}" aria-controls="${id}">${escape(name)}</a>`).join('')}
		</div>
		${chosen.map(panel).join('')}
	</div>`;

const cards = (chosen) => `
	<ul class="cards">${chosen.map(({ id, name, summary, picture, pictureAlt }) => `
		<li><a href="/projects/#${id}"><img src="${picture}" alt="${escape(pictureAlt)}" loading="lazy"><h3>${escape(name)}</h3><p>${escape(summary)}</p></a></li>`).join('')}
	</ul>`;

const isPublic = ({ gated }) => !gated;
const parts = {
	'project-tabs': () => tabs(projects.filter(isPublic), 'Projects'),
	'project-cards': () => cards(projects.filter(isPublic)),
	'workshop-tabs': () => tabs([
		...projects.filter(({ gated, ownTab }) => gated && !ownTab),
		...projects.filter(({ alsoInWorkshop }) => alsoInWorkshop).map((project) => ({ ...project, text: `${project.id}.workshop.html` })),
	], 'Workshop'),
	year: () => String(new Date().getFullYear()),
};

const layout = read('src', 'layout.html');
for (const name of readdirSync(join(root, 'src', 'pages'))) {
	const source = read('src', 'pages', name);
	const [, settings, body] = source.match(/^<!--(\{.*?\})-->\s*([\s\S]*)$/) ?? [];
	if (!settings) throw new Error(`${name} must start with <!--{ "title": ... }-->`);
	const page = JSON.parse(settings);
	const fill = (html) => html.replace(/\{\{([\w-]+)\}\}/g, (token, part) => (parts[part] ? parts[part]() : token));
	const html = fill(layout
		.replaceAll('{{title}}', escape(page.title))
		.replaceAll('{{description}}', escape(page.description))
		.replaceAll('{{path}}', page.path)
		.replaceAll('{{head}}', page.hidden ? '<meta name="robots" content="noindex">' : '')
		.replaceAll('{{class}}', page.class ?? '')
		.replace(`href="${page.path}"`, `href="${page.path}" aria-current="page"`)
		.replace('{{body}}', () => body));
	const leftover = html.match(/\{\{[\w-]+\}\}/);
	if (leftover) throw new Error(`${name} uses ${leftover[0]}, which nothing fills in`);
	const file = page.path.endsWith('/') ? join(site, page.path, 'index.html') : join(site, page.path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, html);
}

for (const { name, build } of projects) if (!build) console.warn(`No build of ${name} yet: its tab has no play area or downloads.`);
console.log(`Built _site with ${projects.filter(({ build }) => build).length} of ${projects.length} project builds.`);
