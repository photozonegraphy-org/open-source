#!/usr/bin/env node
import http from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
if (args.includes('--help')) {
    console.log(
        'photozone-depth-map-generator [--port 43827]\nOpen the printed URL in a browser. Press Ctrl+C to stop.',
    );
    process.exit(0);
}
const port = args.length === 0 ? 43827 : Number(args[1]);
if (
    (args.length && (args.length !== 2 || args[0] !== '--port')) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
) {
    console.error('Supply --port followed by a port number from 1 to 65535.');
    process.exit(1);
}
const root = await realpath(fileURLToPath(new URL('../../', import.meta.url)));
const types = {
    '.md': 'text/plain; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.onnx': 'application/octet-stream',
    '.wasm': 'application/wasm',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
};
const server = http.createServer(async (req, res) => {
    try {
        if (!['GET', 'HEAD'].includes(req.method)) {
            res.writeHead(405, { Allow: 'GET, HEAD' }).end();
            return;
        }
        if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) {
            res.writeHead(403).end();
            return;
        }
        const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        if (pathname === '/') {
            res.writeHead(302, { Location: '/depth-map-generator/' }).end();
            return;
        }
        const entry =
            pathname === '/depth-motion-studio/'
                ? 'depth-motion-studio/index.html'
                : pathname.endsWith('/')
                  ? pathname.slice(1) + 'index.html'
                  : pathname.slice(1);
        if (
            !/^depth-motion-studio\/(?:index\.html|assets\/[\w.-]+|src\/[\w.-]+|vendor\/(?:depth\.onnx|encoder\.mjs))$/.test(
                entry,
            ) &&
            !/^bg-remover\/vendor\/(modnet|u2netp)\.onnx$/.test(entry) &&
            !/^content-aware-fill\/vendor\/ort(?:\.wasm\.min\.js|-wasm-simd-threaded\.(?:wasm|mjs))$/.test(
                entry,
            ) &&
            !/^depth-map-generator\/(index\.html|llms\.txt|README\.md|LICENSE|THIRD_PARTY_NOTICES\.md|(?:assets|fonts|src|vendor)\/.+)$/.test(
                entry,
            )
        )
            throw Error();
        const file = await realpath(path.resolve(root, entry));
        if (!file.startsWith(path.join(root, entry.split('/')[0]) + path.sep)) throw Error();
        const data = await readFile(file);
        const mime =
            types[path.extname(file)] || (entry === 'LICENSE' ? 'text/plain' : 'application/octet-stream');
        res.writeHead(200, {
            'Content-Type': mime,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'no-cache',
        });
        res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
        res.writeHead(404).end();
    }
});
server.on('error', (e) => {
    console.error('Could not start the depth-map-generator editor: ' + e.message);
    process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () =>
    console.log('Open http://127.0.0.1:' + port + '/ in your browser. Press Ctrl+C to stop.'),
);
