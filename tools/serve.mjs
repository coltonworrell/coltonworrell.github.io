// Shows the built site at http://localhost:4173: node tools/serve.mjs [folder] [port]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', '_site');
const port = Number(process.argv[3] ?? 4173);
const types = {
	'.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
	'.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
	'.ico': 'image/x-icon', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8',
};

createServer((request, response) => {
	const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
	let file = join(folder, path);
	if (existsSync(file) && statSync(file).isDirectory()) {
		if (!/[\\/]$/.test(path)) return response.writeHead(301, { location: `${request.url}/` }).end();
		file = join(file, 'index.html');
	}
	const found = existsSync(file);
	if (!found) file = join(folder, '404.html');
	if (!existsSync(file)) return response.writeHead(404).end('Not found');
	response.writeHead(found ? 200 : 404, { 'content-type': types[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-length': statSync(file).size, 'cache-control': 'no-store' });
	createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
