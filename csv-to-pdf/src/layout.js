'use strict';
const Report = (() => {
    const paper = {
        A4: [595.28, 841.89],
        Letter: [612, 792],
        Legal: [612, 1008],
        A3: [841.89, 1190.55],
        A5: [419.53, 595.28],
    };
    const visible = (scope, n) => scope === 'Every page' || (scope === 'First page' && n === 1);
    function wrap(value, width, measure) {
        const lines = [];
        for (const paragraph of value.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')) {
            let line = '';
            for (const token of paragraph.match(/\S+|[^\S\n]+/gu) || []) {
                if (measure(line + token) <= width) {
                    line += token;
                    continue;
                }
                if (line) {
                    lines.push(line.trimEnd());
                    line = '';
                }
                if (!token.trim()) continue;
                if (measure(token) <= width) {
                    line = token;
                    continue;
                }
                const units =
                    typeof Intl.Segmenter === 'function'
                        ? Array.from(new Intl.Segmenter().segment(token), (u) => u.segment)
                        : Array.from(token);
                for (const ch of units) {
                    if (measure(line + ch) > width) {
                        if (!line || measure(ch) > width)
                            throw Error(
                                'A character needs more space. Increase column width or reduce type size.',
                            );
                        lines.push(line);
                        line = '';
                    }
                    line += ch;
                }
            }
            lines.push(line.trimEnd());
        }
        return lines;
    }
    function layout(o, cols, rows, metrics) {
        let [w, h] = paper[o.paper];
        if (
            o.orientation === 'Landscape' ||
            (o.orientation === 'Auto' && cols.length * 85 > w - o.margin * 2)
        )
            [w, h] = [h, w];
        const m = o.margin,
            inner = w - 2 * m,
            edge = h - m,
            pages = [],
            pad = o.pad,
            font = o.size;
        const min = 2 * pad + Math.max(32, font * 2.8);
        const count = Math.min(o.band, Math.floor(inner / min));
        if (count < 2 && cols.length > 1) throw Error('Use smaller margins or a wider page.');
        const groups = [cols.slice(0, count)];
        for (let i = count; i < cols.length;) {
            const key = o.repeat ? [cols[0]] : [];
            groups.push(key.concat(cols.slice(i, i + count - key.length)));
            i += count - key.length;
        }
        const width = (s, f, z) => metrics(s, f, z).width;
        const lineHeight = (f, z) => Math.ceil(metrics('Ag', f, z).height * 1.09);
        const split = (s, f, z, span) => wrap(s, span, (t) => width(t, f, z));
        let page, y, bottom;
        const rect = (x, top, a, b, c) => page.push(['rect', x, top, a, b, c]);
        function text(s, f, z, c, x, top, span, align = 'Left') {
            if (!s) return;
            const { width: a, height: b } = metrics(s, f, z);
            if (a > span + 0.1 || top + b > h || top < 0)
                throw Error('Text exceeds the page. Reduce type size or shorten the header or footer.');
            page.push([
                'text',
                s,
                f,
                z,
                c,
                x + (span - a) * (align === 'Right' ? 1 : align === 'Center' ? 0.5 : 0),
                top,
            ]);
        }
        function block(s, f, z, c, x, top, span, align) {
            if (!s) return top;
            for (const line of split(s, f, z, span)) {
                text(line, f, z, c, x, top, span, align);
                top += lineHeight(f, z);
            }
            return top;
        }
        function photo(img, x, top, a, b, right = false) {
            const scale = Math.min(a / img.w, b / img.h);
            page.push([
                'image',
                img.data,
                x + (right ? a - img.w * scale : 0),
                top,
                img.w * scale,
                img.h * scale,
            ]);
        }
        for (const [g, group] of groups.entries()) {
            const weights = group.map(
                (c) =>
                    c.weight ||
                    Math.max(
                        4,
                        Math.min(
                            32,
                            Math.max(c.name.length, ...rows.slice(0, 80).map((r) => r[c.id].length)),
                        ),
                    ),
            );
            let x = m;
            const columns = group.map((c, i) => {
                const span =
                    min + ((inner - min * group.length) * weights[i]) / weights.reduce((a, b) => a + b, 0);
                const result = { ...c, x, span };
                x += span;
                return result;
            });
            const lh = Math.max(lineHeight('body', font), lineHeight('bold', font));
            const cells = (r, head = false) =>
                columns.map((c) =>
                    split(head ? c.name : r[c.id], head || c.bold ? 'bold' : 'body', font, c.span - 2 * pad),
                );
            const header = cells(null, true),
                length = (lines) => Math.max(...lines.map((l) => l.length));
            const headHeight = length(header) * lh + 2 * pad + 4;
            function draw(lines, start, num, index, head = false) {
                const height = num * lh + 2 * pad + (head ? 4 : 0);
                rect(m, y, inner, height, head ? o.header : o.zebra && index % 2 ? o.stripe : o.fill);
                columns.forEach((c, i) => {
                    if (o.grid === 'Grid' && i) rect(c.x, y, 0.55, height, o.rule);
                    for (let j = 0; j < num; j++)
                        text(
                            lines[i][start + j],
                            head || c.bold ? 'bold' : 'body',
                            font,
                            head ? o.headText : o.ink,
                            c.x + pad,
                            y + pad + (head ? 2 : 0) + j * lh,
                            c.span - 2 * pad,
                            c.align,
                        );
                });
                y += height;
                if (!head && o.grid !== 'None') rect(m, y - 0.5, inner, 0.5, o.rule);
            }
            function begin() {
                page = [];
                pages.push(page);
                const n = pages.length;
                if (n > 300) throw Error('More than 300 pages. Filter the rows or use a larger sheet.');
                rect(0, 0, w, h, o.page);
                rect(0, 0, w, 5, o.accent);
                y = m;
                if (visible(o.brandScope, n)) {
                    const logo = o.logo
                        ? Math.min(o.logoSize * 2, inner * 0.32, (o.logoSize * o.logo.w) / o.logo.h) + 12
                        : 0;
                    if (logo) photo(o.logo, m, y, logo - 12, o.logoSize);
                    const a = (inner - logo) * (o.contact ? 0.61 : 1);
                    const nameEnd = block(o.company, 'display', 15, o.heading, m + logo, y, a);
                    y = Math.max(
                        block(o.tagline, 'body', 9, o.muted, m + logo, nameEnd, a),
                        logo ? y + Math.min(o.logoSize, ((logo - 12) * o.logo.h) / o.logo.w) : y,
                        block(
                            o.contact,
                            'body',
                            9,
                            o.muted,
                            m + logo + a + 8,
                            y,
                            inner - logo - a - 8,
                            'Right',
                        ),
                    );
                    if (y > m) {
                        y += 13;
                        rect(m, y, inner, 0.9, o.rule);
                        y += 15;
                    }
                }
                if (visible(o.titleScope, n)) {
                    if (o.reference) y = block(o.reference, 'bold', 9, o.accent, m, y, inner) + 4;
                    if (o.title) y = block(o.title, 'display', o.titleSize, o.heading, m, y, inner) + 7;
                    if (o.intro) y = block(o.intro, 'body', o.introSize, o.ink, m, y, inner) + 10;
                }
                if (groups.length > 1)
                    y =
                        block(
                            'Column group ' + (g + 1) + ' / ' + groups.length,
                            'bold',
                            9,
                            o.accent,
                            m,
                            y,
                            inner,
                        ) + 6;
                y += n === 1 || o.offsetAll ? o.offset : 0;
                const footer = visible(o.footerScope, n) ? o.footer : '';
                const footTop =
                    edge - Math.max(1, split(footer, 'body', 8, inner - 95).length) * lineHeight('body', 8);
                rect(m, footTop - 10, inner, 0.8, o.rule);
                block(footer, 'body', 8, o.muted, m, footTop, inner - 95);
                if (o.numbers) page.push(['number', w - m, footTop, o.accent]);
                bottom = footTop - 22;
                // Reserve a stable last-page slot so pagination never changes when signing.
                if (
                    (visible(o.signScope, n) || o.signScope === 'Last page') &&
                    (o.signature || o.signer || o.role)
                ) {
                    const span = inner * 0.55;
                    const lines = (s, f, z) => (s ? split(s, f, z, span).length * lineHeight(f, z) : 0);
                    const sh =
                        (o.signature ? o.signSize + 4 : 0) +
                        lines(o.signer, 'bold', 10) +
                        lines(o.role, 'body', 8);
                    bottom -= sh + 12;
                    if (o.signScope === 'Last page') page.push(['last']);
                    const sx = o.signAlign === 'Right' ? w - m - span : m;
                    let sy = bottom + 12;
                    if (o.signature) {
                        photo(o.signature, sx, sy, span, o.signSize, o.signAlign === 'Right');
                        sy += o.signSize + 4;
                    }
                    sy = block(o.signer, 'bold', 10, o.heading, sx, sy, span, o.signAlign);
                    block(o.role, 'body', 8, o.muted, sx, sy, span, o.signAlign);
                    page.push(['end']);
                }
                if (y + headHeight + lh + pad * 2 > bottom)
                    throw Error(
                        'Too little room for the table. Shorten the text, reduce spacing or choose a larger page.',
                    );
                draw(header, 0, length(header), 0, true);
            }
            begin();
            let empty = true;
            rows.forEach((r, i) => {
                const lines = cells(r),
                    num = length(lines);
                if (!empty && y + lh * num + 2 * pad > bottom) begin();
                let start = 0;
                while (start < num) {
                    const take = Math.min(num - start, Math.floor((bottom - y - 2 * pad) / lh));
                    if (take <= 0) throw Error('Insufficient space for a table row.');
                    draw(lines, start, take, i);
                    start += take;
                    if (start < num) begin();
                }
                empty = false;
            });
        }
        return { pages, w, h, groups: groups.length };
    }
    return { wrap, layout };
})();
if (typeof module !== 'undefined') module.exports = Report;
