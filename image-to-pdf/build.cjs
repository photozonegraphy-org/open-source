// Rebuild after editing the sources. All paths are relative to this package.
const fs = require('node:fs');
const path = require('node:path');
const files = [
    'vendor/jspdf/jspdf.umd.min.js',
    'vendor/jszip/jszip.min.js',
    'src/img2pdf-core.js',
    'src/effects.js',
    'src/editor.js',
    'src/sheets.js',
];
const code = files.map((file) => fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\n;\n');
function embed(script) {
    const frame = document.createElement('iframe');
    frame.src = new URL('index.html', script.src).href;
    frame.title = 'Image to PDF converter';
    frame.style.cssText = 'width:100%;height:85vh;border:0;display:block';
    (script.parentNode === document.head ? document.body : script.parentNode).append(frame);
}
fs.writeFileSync(
    path.join(__dirname, 'img2pdf-source.js'),
    '(() => { const script = document.currentScript; function start(){ if (!document.querySelector(".pdf-workspace #editorOverlay")) { (' +
        embed.toString() +
        ')(script); return; }\n' +
        code +
        '\n} if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start(); })();\n',
);
