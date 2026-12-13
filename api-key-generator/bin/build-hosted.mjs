// Build a single file for the website with no external runtime resources.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const load = async (file) =>
    (await readFile(new URL('../' + file, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const hash = (data) => "'sha256-" + createHash('sha256').update(data).digest('base64') + "'";
const output = process.argv[2];
if (!output || !output.endsWith('api-key-generator.html'))
    throw Error('Supply an output path ending in api-key-generator.html');
const base = 'https://opensource.photozonegraphy.com/api-key-generator/';
const site = 'https://photozonegraphy.com/tools/api-key-generator';
const font = await readFile(new URL('../assets/manrope-latin-wght-normal.woff2', import.meta.url));
const css = (await load('assets/keys.css')).replace(
    'manrope-latin-wght-normal.woff2',
    'data:font/woff2;base64,' + font.toString('base64'),
);
const notice = await load('assets/manrope-LICENSE.txt');
const scripts = await Promise.all(['src/engine.js', 'src/app.js'].map(load));
const html = (await load('index.html'))
    .replaceAll(base, site)
    .replace('</head>', () => '<!-- Manrope font license\n' + notice + '\n-->\n</head>')
    .replace('href="./llms.txt"', 'href="' + base + 'llms.txt"')
    .replace(
        /<nav>[\s\S]*?<\/nav>/,
        '<nav><div><a href="https://photozonegraphy.com/">PhotoZone Graphy</a><a href="/tools">All tools</a><a href="' +
            base +
            '">Standalone edition ↗</a></div></nav>',
    )
    .replace(
        "script-src 'self'; style-src 'self'; font-src 'self'",
        'script-src ' + scripts.map(hash).join(' ') + '; style-src ' + hash(css) + '; font-src data:',
    )
    .replace(/<link rel="stylesheet" href="assets\/keys.css"\s*\/?>/, () => '<style>' + css + '</style>')
    .replace(/<script defer src="src\/(engine|app).js"><\/script>/g, '')
    .replace('</body>', () => scripts.map((s) => '<script>' + s + '</script>').join('\n') + '\n</body>');
if (
    html.includes('<script defer') ||
    html.includes('href="assets/') ||
    !html.includes('data:font/woff2;base64,')
)
    throw Error('Check template and font references.');
await writeFile(output, html);
