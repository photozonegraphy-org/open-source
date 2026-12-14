'use strict';
const CertDesign = (() => {
    const themes = [
        ['Maritime', '#ffffff', '#122d49', '#ad803d', 'navy blue and antique gold'],
        ['Forest', '#ffffff', '#113e37', '#a18141', 'forest green with brass accents'],
        ['Garnet', '#ffffff', '#621c33', '#b1874a', 'burgundy maroon gold'],
        ['Carbon', '#f7f8f9', '#141619', '#545d66', 'black and white grey monochrome'],
        ['Cobalt', '#ffffff', '#152445', '#244dca', 'vivid blue white'],
        ['Violet', '#f6f4ff', '#342761', '#8055ad', 'lavender purple'],
        ['Copper', '#fffafa', '#412023', '#b85532', 'rust copper orange'],
        ['Midnight', '#122438', '#ffffff', '#e2be79', 'dark navy background gold'],
        ['Emerald', '#103a31', '#ffffff', '#abdaca', 'dark green background'],
        ['Onyx', '#1c1c20', '#ffffff', '#ecbe75', 'black background gold'],
        ['Cherry', '#ffffff', '#231e25', '#b41942', 'red cherry'],
        ['Teal', '#f3fafb', '#10394b', '#037876', 'teal turquoise'],
        ['Azure', '#ecf4ff', '#102b50', '#1c70b2', 'sky blue light'],
        ['Orchid', '#fcf6fa', '#55203f', '#af4579', 'rose pink'],
    ];
    const layouts = [
        [
            'Academy',
            'Certificate of Achievement',
            'cinzel',
            'cormorant-garamond',
            0,
            'formal academic university graduation honors elegant engraved double line border laurel crown',
        ],
        [
            'Folio',
            'Certificate of Completion',
            'inter',
            'libre-baskerville',
            4,
            'modern corporate course training workshop clean asymmetric typography minimalist left aligned',
        ],
        [
            'Heritage',
            'Certificate of Merit',
            'eb-garamond',
            'great-vibes',
            1,
            'vintage heritage traditional ornate calligraphy distinguished award',
        ],
        [
            'Exhibition',
            'Exhibition Selection',
            'bodoni-moda',
            'playfair-display',
            3,
            'fine art gallery photography exhibition photo contest jury selection editorial',
        ],
        [
            'Gala',
            'Award of Excellence',
            'cinzel',
            'cormorant-garamond',
            7,
            'dark luxury golden gala winner first prize prestigious award',
        ],
        [
            'Field',
            'Certificate of Appreciation',
            'marcellus',
            'allura',
            1,
            'nature environment volunteer gratitude charity appreciation botanical leaves',
        ],
        [
            'Summit',
            'Participation Award',
            'oswald',
            'montserrat',
            10,
            'sport race competition championship bold geometric athletic participation',
        ],
        [
            'Ledger',
            'Certificate of Service',
            'libre-baskerville',
            'baskervville',
            2,
            'official professional service recognition traditional law formal',
        ],
        [
            'Studio',
            'Design Fellowship',
            'space-grotesk',
            'space-grotesk',
            5,
            'creative contemporary design studio innovation colorful design fellowship',
        ],
        [
            'Milestone',
            'Course Completion',
            'inter',
            'inter',
            11,
            'technology digital engineering software course training online professional',
        ],
        [
            'Guild',
            'Certificate of Membership',
            'cinzel-decorative',
            'eb-garamond',
            9,
            'exclusive club guild membership dark art deco geometric border',
        ],
        [
            'Encore',
            'Certificate of Excellence',
            'prata',
            'parisienne',
            13,
            'music dance arts recital festival classic graceful script',
        ],
        [
            'Scholar',
            'Diploma of Achievement',
            'eb-garamond',
            'eb-garamond',
            0,
            'portrait diploma school student academic formal traditional',
        ],
        [
            'Collective',
            'Community Award',
            'montserrat',
            'lora',
            8,
            'community team group collaboration recognition contemporary arch',
        ],
        [
            'Junior',
            'Award of Achievement',
            'bangers',
            'nunito',
            12,
            'children kids school playful fun stars classroom',
        ],
        ['Medallion', 'EXCELLENCE', 'cinzel', 'marcellus', 2, 'round badge seal medal square emblem'],
        ...[
            [
                'Atlas',
                'Fellowship Award',
                'marcellus',
                'baskervville',
                0,
                'travel explorer geography research international fellowship achievement compass',
            ],
            [
                'Faculty',
                'Diploma of Honor',
                'eb-garamond',
                'cinzel',
                2,
                'traditional academic portrait university school diploma honors graduation cap',
            ],
            [
                'Podium',
                'First Prize',
                'oswald',
                'montserrat',
                9,
                'first place champion winner sports competition trophy',
            ],
            [
                'Recital',
                'Performance Award',
                'prata',
                'great-vibes',
                7,
                'concert music instrument orchestra violin piano performance award',
            ],
            [
                'Press',
                'Editorial Selection',
                'bodoni-moda',
                'eb-garamond',
                3,
                'journalism editorial newspaper magazine literature book publisher award',
            ],
            [
                'Frame No. 1',
                'Selected Photographer',
                'space-grotesk',
                'inter',
                10,
                'photo exhibition editorial photography camera minimalist monochrome red photographer',
            ],
            [
                'Foundry',
                'Innovation Award',
                'archivo',
                'space-grotesk',
                4,
                'startup innovation product development engineering technology bold geometric blue',
            ],
            [
                'Trail',
                'Expedition Leader',
                'oswald',
                'marcellus',
                1,
                'outdoor hiking adventure camp leadership mountains wilderness landscape',
            ],
            [
                'Orchard',
                'Certificate of Gratitude',
                'cormorant-garamond',
                'parisienne',
                1,
                'gratitude garden organic nature floral botanical wedding anniversary',
            ],
            [
                'Patron',
                'Patron of the Arts',
                'cinzel',
                'baskervville',
                2,
                'contribution arts donation elegant ornate traditional patron sponsorship',
            ],
            [
                'Charter',
                'Charter Member',
                'marcellus',
                'eb-garamond',
                8,
                'club association founder special member charter society membership',
            ],
            [
                'Meridian',
                'Training Certificate',
                'inter',
                'lora',
                11,
                'clean professional corporate training education course completion',
            ],
            [
                'Pulse',
                'Volunteer Recognition',
                'montserrat',
                'lora',
                13,
                'volunteering health care support kindness heart charity recognition',
            ],
            [
                'Signal',
                'Design Distinction',
                'space-grotesk',
                'montserrat',
                5,
                'design creative contemporary geometric festival playful abstract illustration',
            ],
            [
                'Sprint',
                'FINISHER',
                'oswald',
                'oswald',
                6,
                'marathon running athletics finisher sport race medal badge',
            ],
            [
                'Laureate',
                'LAUREATE',
                'cinzel',
                'baskervville',
                7,
                'luxury academic honors gold round badge seal award',
            ],
        ],
    ];
    const elements = [
        'Rectangle',
        'Oval',
        'Line',
        'Diamond',
        'Triangle',
        'Hexagon',
        'Star',
        'Rosette',
        'Seal',
        'Laurel',
        'Branch',
        'Sunburst',
        'Ribbon',
        'Banner',
        'Shield',
        'Book',
        'Crown',
        'Camera',
        'Aperture',
        'Corner',
        'Flourish',
        'Divider',
        'Cross',
        'Wave',
        'Orbit',
        'Frame',
        'Deco',
        'Stamp',
        'Star ring',
        'Grid',
        'Leaf',
        'Check',
        'Engraving',
        'Braid',
        'Fan',
        'Pillar',
        'Sun',
        'Gem',
        'Plus ring',
        'Petals',
        ...[
            'Compass',
            'Trophy',
            'Nib',
            'Graduation cap',
            'Summit',
            'Script mark',
            'Quatrefoil',
            'Filigree',
            'Spiral',
            'Maze',
            'Decagon',
            'Chevron',
            'Facets',
            'Crosshair',
            'Music',
            'Oak sprig',
            'Shutter',
            'Diamond chain',
            'Rays',
            'Steps',
            'Roundel',
            'Wings',
            'Heart',
            'Lightning',
        ],
    ];
    const sizes = {
        A4: [297, 210],
        Letter: [279.4, 215.9],
        A3: [420, 297],
        A5: [210, 148],
        Legal: [355.6, 215.9],
        Tabloid: [431.8, 279.4],
        B5: [250, 176],
        '8 × 10 in': [254, 203.2],
        '5 × 7 in': [177.8, 127],
        Square: [210, 210],
        Badge: [100, 100],
        'Business card': [85, 55],
        Wide: [320, 180],
    };
    const shape = (kind, x, y, w, h, ink, extra = {}) => ({
        type: 'shape',
        kind,
        x,
        y,
        w,
        h,
        ink,
        angle: 0,
        opacity: 100,
        ...extra,
    });
    const text = (txt, x, y, w, h, font, ink, spacing = 0, align = 'Center') => ({
        type: 'text',
        txt,
        x,
        y,
        w,
        h,
        font,
        ink,
        spacing,
        align,
        angle: 0,
        opacity: 100,
    });
    const qr = (x, y, w) => ({ type: 'qr', x, y, w, h: w, angle: 0, opacity: 100, ink: '#10191f', ecc: 'M' });
    function make(
        index,
        theme = layouts[index][4],
        size = index === 15 || index >= 30 ? 'Badge' : 'A4',
        portrait = index === 12 || index === 17,
        extra = {},
    ) {
        const [, , head, script] = layouts[index],
            title = extra.title || layouts[index][1],
            [, paper, ink, gold] = themes[theme];
        let [mw, mh] = sizes[size] || [297, 210];
        if (portrait) [mw, mh] = [mh, mw];
        const W = 1200,
            H = (1200 * mh) / mw,
            S = Math.min(W, H),
            items = [],
            p = index % 4,
            modern = [1, 3, 6, 8, 9].includes(index);
        const art = (kind, x, y, w, h, color = gold, extra = {}) =>
            items.push(shape(kind, x * W, y * H, w * W, h * H, color, extra));
        const word = (txt, x, y, w, h, f = 'inter', color = ink, space = 0, left = false) =>
            items.push(
                text(
                    txt,
                    x * W,
                    y * H,
                    w * W,
                    Math.min(h * H, h * 1030),
                    f,
                    color,
                    space,
                    left ? 'Left' : 'Center',
                ),
            );
        const frame = (m, c, thick = 1) =>
            art('Frame', 0.5, 0.5, 1 - (2 * m * S) / W, 1 - (2 * m * S) / H, c, { stroke: thick });
        if (index >= 16) {
            const n = index - 16,
                icon = [
                    'Compass',
                    'Graduation cap',
                    'Trophy',
                    'Music',
                    'Nib',
                    'Shutter',
                    'Facets',
                    'Summit',
                    'Oak sprig',
                    'Filigree',
                    'Quatrefoil',
                    'Steps',
                    'Heart',
                    'Orbit',
                    'Lightning',
                    'Wings',
                ][n];
            const motif = (x, y, r, color = gold, kind = icon) =>
                items.push(shape(kind, x * W, y * H, r * S, r * S, color));
            const school = extra.org || 'THE PHOTOGRAPHY INSTITUTE';
            if (n >= 14) {
                art(n === 14 ? 'Hexagon' : 'Oval', 0.5, 0.5, 0.98, 0.98, ink);
                art(n === 14 ? 'Hexagon' : 'Oval', 0.5, 0.5, 0.932, 0.932, gold);
                art(n === 14 ? 'Hexagon' : 'Oval', 0.5, 0.5, 0.907, 0.907, paper);
                if (n === 15) motif(0.5, 0.5, 0.84, gold, 'Star ring');
                motif(0.5, 0.265, 0.15);
                word(title, 0.5, 0.413, 0.62, 0.092, head, ink, 4);
                word('{{name}}', 0.5, 0.53, 0.68, 0.061, script, ink);
                word('{{course}}', 0.5, 0.605, 0.55, 0.028, 'inter', ink);
                word('{{date}}', 0.5, 0.683, 0.4, 0.024, 'inter', gold, 2);
                art('Divider', 0.5, 0.742, 0.24, 0.017);
            } else if (n < 4 || n === 8 || n === 9) {
                if (n === 0 || n === 9) {
                    frame(0.038, ink, 3);
                    frame(0.052, gold, 1.3);
                    for (let x of [0.083, 0.917])
                        for (let y of [0.09, 0.91]) motif(x, y, 0.07, gold, n ? 'Quatrefoil' : 'Compass');
                } else if (n === 1) {
                    frame(0.036, gold, 2);
                    frame(0.06, ink, 5);
                    for (let y of [0.11, 0.89]) art('Diamond chain', 0.5, y, 0.34, 0.019);
                } else if (n === 8) {
                    for (let i = 0; i < 4; i++)
                        items.push(
                            shape(
                                'Oak sprig',
                                (i % 2 ? 0.89 : 0.11) * W,
                                (i < 2 ? 0.16 : 0.84) * H,
                                0.19 * S,
                                0.19 * S,
                                gold,
                                { angle: [0, 90, -90, 180][i] },
                            ),
                        );
                } else {
                    frame(0.047, gold, 2);
                    for (let x of [0.085, 0.915]) {
                        art('Rectangle', x, 0.5, 0.003, 0.74);
                        for (let y of [0.14, 0.86]) motif(x, y, 0.042, gold, 'Diamond');
                    }
                }
                motif(0.5, 0.17, n === 1 ? 0.1 : 0.145);
                word(school, 0.5, 0.282, 0.67, 0.02, 'inter', ink, 3.5);
                word(title, 0.5, 0.374, 0.77, 0.074, head, ink, n === 2 ? 4 : 0);
                word('P R E S E N T E D   T O', 0.5, 0.46, 0.57, 0.014, 'inter', gold);
                word('{{name}}', 0.5, 0.552, 0.72, 0.087, script, ink);
                word('{{course}}', 0.5, 0.657, 0.65, 0.031, 'lora', ink);
                art('Divider', 0.5, 0.718, 0.32, 0.014);
                word('{{date}}', 0.31, 0.797, 0.25, 0.022, 'inter', ink);
                word('ID  {{code}}', 0.69, 0.797, 0.25, 0.02, 'inter', ink, 1.5);
                word('DATE OF ISSUE', 0.31, 0.845, 0.26, 0.014, 'inter', gold, 2);
                word('CERTIFICATE NUMBER', 0.69, 0.845, 0.26, 0.014, 'inter', gold, 2);
            } else {
                const offset = n === 6 || n === 10 ? 0.27 : 0.092;
                if (n === 6 || n === 10) {
                    art('Rectangle', 0.1, 0.5, 0.2, 1, ink);
                    for (let i = 0; i < 5; i++)
                        motif(0.1, 0.15 + i * 0.175, 0.116, paper, i % 2 ? 'Diamond' : icon);
                }
                if (n === 4) {
                    art('Line', 0.5, 0.069, 0.84, 0.008, ink);
                    art('Line', 0.5, 0.084, 0.84, 0.002, ink);
                    art('Line', 0.5, 0.92, 0.84, 0.006, ink);
                }
                if (n === 5) {
                    art('Rectangle', 0.045, 0.5, 0.026, 0.86, gold);
                    art('Line', 0.5, 0.225, 0.81, 0.002, ink);
                }
                if (n === 7) {
                    art('Rectangle', 0.5, 0.87, 1, 0.26, ink);
                    motif(0.75, 0.417, 0.34, gold);
                }
                if (n === 11) {
                    art('Rectangle', 0.5, 0.038, 1, 0.076, ink);
                    art('Line', 0.5, 0.731, 0.82, 0.003);
                }
                if (n === 12 || n === 13) {
                    art('Rectangle', 0.5, 0.947, 1, 0.106, gold);
                    motif(0.814, 0.3, 0.19, gold);
                    motif(0.918, 0.156, 0.071, ink);
                } else if (n !== 6 && n !== 7 && n !== 10) motif(0.847, 0.15, 0.106);
                const span = (n === 7 ? 0.54 : n >= 12 ? 0.67 : 0.91) - offset;
                const label = (txt, y, height, font, color = ink, k = 0) =>
                    word(txt, offset + span / 2, y, span, height, font, color, k, true);
                label(school, 0.155, 0.02, 'inter', ink, 2.8);
                label(title, 0.32, 0.082, head);
                label('AWARDED TO', 0.445, 0.019, 'inter', gold, 3);
                label('{{name}}', 0.53, 0.078, script);
                label('{{course}}', 0.65, 0.031, 'lora');
                const fg = n === 7 ? paper : ink;
                word('{{date}}', offset + 0.12, 0.815, 0.24, 0.023, 'inter', fg, 0, true);
                word('ID  {{code}}', offset + 0.405, 0.815, 0.22, 0.019, 'inter', fg, 1, true);
                if (n === 10) motif(0.815, 0.815, 0.109, gold, 'Filigree');
                else items.push(qr(W * 0.834, H * 0.808, 0.129 * S));
            }
        } else if (index === 15) {
            art('Rosette', 0.5, 0.5, 0.98, 0.98, ink);
            art('Oval', 0.5, 0.5, 0.89, 0.89, gold);
            art('Oval', 0.5, 0.5, 0.85, 0.85, paper);
            art('Star ring', 0.5, 0.5, 0.795, 0.795);
            art('Crown', 0.5, 0.301, 0.19, 0.12, ink);
            word(title, 0.5, 0.43, 0.63, 0.069, head, ink, 3);
            word('{{name}}', 0.5, 0.535, 0.62, 0.079, script);
            word('{{course}}', 0.5, 0.626, 0.56, 0.034, 'inter', ink);
            word('{{date}}', 0.5, 0.69, 0.5, 0.028, 'inter', gold, 3);
        } else if (modern) {
            const bar = index === 1 || index === 8;
            if (bar) {
                art('Rectangle', 0.068, 0.5, 0.136, 1, ink);
                art('Rectangle', 0.142, 0.5, 0.012, 1);
                for (let i = 0; i < 6; i++)
                    art(
                        index === 1 ? 'Diamond' : 'Oval',
                        0.068,
                        0.145 + i * 0.142,
                        0.034,
                        (0.034 * W) / H,
                        gold,
                    );
            }
            if (index === 3) {
                frame(0.045, ink, 1);
                art('Line', 0.5, 0.21, 0.78, 0.002, ink);
                art('Camera', 0.835, 0.142, 0.085, 0.081, ink);
            }
            if (index === 6) {
                art('Rectangle', 0.5, 0.023, 1, 0.046);
                for (let i = 0; i < 3; i++)
                    art('Banner', 0.75 + i * 0.075, 0.12, 0.06, 0.18, i === 1 ? ink : gold);
            }
            if (index === 9) {
                art('Grid', 0.83, 0.165, 0.185, 0.155);
                art('Line', 0.5, 0.737, 0.81, 0.002, ink);
                art('Rectangle', 0.5, 0.987, 1, 0.026);
            }
            const x = bar ? 0.209 : 0.105,
                d = 0.902 - x;
            word(
                extra.org || 'THE PHOTOGRAPHY INSTITUTE',
                x + d * 0.38,
                0.14,
                d * 0.76,
                0.023,
                'inter',
                ink,
                3,
                true,
            );
            word(title, x + d / 2, 0.315, d, 0.085, head, ink, 0, true);
            word('Presented to', x + 0.21, 0.438, 0.42, 0.026, 'inter', gold, 0, true);
            word('{{name}}', x + d / 2, 0.527, d, 0.086, script, ink, 0, true);
            word('{{course}}', x + d / 2, 0.65, d, 0.036, 'inter', ink, 0, true);
            word('{{date}}', x + 0.12, 0.836, 0.24, 0.024, 'inter', ink, 0, true);
            word('DATE OF ISSUE', x + 0.12, 0.885, 0.24, 0.016, 'inter', gold, 2, true);
            word('Program Director', x + 0.386, 0.836, 0.25, 0.027, 'cormorant-garamond', ink, 0, true);
            word('AUTHORIZED BY', x + 0.386, 0.885, 0.25, 0.016, 'inter', gold, 2, true);
            word('ID  {{code}}', 0.814, 0.93, 0.23, 0.016, 'inter', ink, 1);
            items.push(qr(W * 0.815, H * 0.822, 0.144 * S));
        } else {
            frame(0.033, index === 14 ? gold : ink, index === 0 ? 5 : 3);
            frame(0.048, gold, 1.8);
            if ([2, 4, 7, 10, 12].includes(index)) frame(0.067, gold);
            if (index === 2 || index === 7) {
                for (let y of [0.056, 0.944]) art('Braid', 0.5, y, 0.735, 0.013, gold);
            }
            for (let i = 0; i < 4; i++) {
                const right = i % 2,
                    bottom = i > 1;
                items.push(
                    shape(
                        index === 14 ? 'Star' : index === 10 ? 'Deco' : 'Corner',
                        right ? W - 0.096 * S : 0.096 * S,
                        bottom ? H - 0.096 * S : 0.096 * S,
                        0.115 * S,
                        0.115 * S,
                        gold,
                        { angle: [0, 90, 270, 180][i] },
                    ),
                );
            }
            if (index === 5 || index === 13)
                for (let i = 0; i < 2; i++)
                    art('Branch', i ? 0.91 : 0.09, 0.5, 0.085, 0.47, gold, { angle: i ? 180 : 0 });
            const motif = [
                'Laurel',
                'Book',
                'Crown',
                'Camera',
                'Sunburst',
                'Leaf',
                'Star',
                'Book',
                'Orbit',
                'Grid',
                'Deco',
                'Flourish',
                'Book',
                'Leaf',
                'Star',
                'Seal',
            ][index];
            items.push(shape(motif, W * 0.5, H * 0.143, 0.133 * S, 0.099 * S, gold));
            word(extra.org || 'THE PHOTOGRAPHY INSTITUTE', 0.5, 0.225, 0.76, 0.023, 'inter', ink, 3.7);
            word(
                title,
                0.5,
                0.338,
                index === 5 || index === 13 ? 0.71 : 0.815,
                0.09,
                head,
                ink,
                index === 0 ? 1 : 0,
            );
            art(index === 11 ? 'Flourish' : 'Divider', 0.5, 0.416, 0.29, 0.018);
            word('THIS CERTIFICATE IS PRESENTED TO', 0.5, 0.47, 0.7, 0.018, 'inter', gold, 2.8);
            word('{{name}}', 0.5, 0.567, index === 5 || index === 13 ? 0.7 : 0.745, 0.096, script, ink);
            word('{{course}}', 0.5, 0.674, 0.69, 0.032, 'lora', ink);
            const y = 0.818;
            art('Line', 0.247, y, 0.215, 0.0016, ink);
            art('Line', 0.753, y, 0.215, 0.0016, ink);
            word('{{date}}', 0.247, 0.786, 0.235, 0.023, 'inter', ink);
            word('DATE OF ISSUE', 0.247, 0.852, 0.24, 0.016, 'inter', ink, 2);
            word('Program Director', 0.753, 0.78, 0.236, 0.034, 'cormorant-garamond', ink);
            word('AUTHORIZED BY', 0.753, 0.852, 0.24, 0.016, 'inter', ink, 2);
            items.push(
                shape(
                    index === 4 || index === 10 || index === 2 ? 'Engraving' : 'Seal',
                    0.5 * W,
                    0.806 * H,
                    0.155 * S,
                    0.155 * S,
                    gold,
                ),
            );
            items.push(shape('Star', 0.5 * W, 0.806 * H, 0.052 * S, 0.052 * S, gold));
            word('ID  {{code}}', 0.5, 0.909, 0.42, 0.015, 'inter', ink, 1.5);
        }
        return { index, theme, paper, mw, mh, items };
    }
    return { themes, layouts, elements, sizes, shape, text, qr, make };
})();
