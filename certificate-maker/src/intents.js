'use strict';
// Compile a request against the current page. No DOM or storage writes here:
// previews, voice and automation run exactly the same operations on snapshots.
function certificateIntents({ D, fonts, inks, isRule, isFrame, dictionary, multiEdit }) {
    const colors = ['navy', 'gold', 'teal', 'black', 'burgundy', 'red', 'blue', 'green', 'purple', 'coral'];
    const styles = ['regular', 'italic', 'bold', 'underlined', 'bold italic'];
    const heights = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36];
    const roles = ['heading', 'issuer', 'name', 'course', 'date', 'code', 'caption', 'all text'];
    const faces = new Map(fonts.map(([id, label]) => [label.toLowerCase(), id]));
    const family = fonts.filter(([id]) => !id.includes('--')).map((r) => r[1]);
    const featured = [
        'Inter',
        'Cinzel',
        'Lora',
        'Montserrat',
        'Great Vibes',
        'Bodoni Moda',
        'EB Garamond',
        'Playfair Display',
        'Libre Baskerville',
        'Cormorant Garamond',
    ];
    const samples = [...new Set([...featured.filter((s) => faces.has(s.toLowerCase())), ...family])].slice(
        0,
        100,
    );
    const artNames = new Map(D.seriesNames.map((n) => [n.toLowerCase(), n]));
    const serial = (i) => String(i + 1).padStart(4, '0');
    const sizes = heights.flatMap((n) => styles.map((style) => n + ' pt ' + style));
    const suffixes = Array.from({ length: 10000 }, (_, i) => serial(i));
    // Faceted search skips entire runs without constructing a million strings.
    const places = [
        'top left',
        'top center',
        'top right',
        'middle left',
        'center',
        'middle right',
        'bottom left',
        'bottom center',
        'bottom right',
        'open space',
    ];
    const badges = [
        'plain',
        'round',
        'square',
        'diamond',
        'pentagon',
        'hexagon',
        'octagon',
        'decagon',
        'dodecagon',
        'star',
    ];
    const variants = badges.flatMap((frame) =>
        [8, 12, 16, 20, 25].flatMap((mm) => places.map((place) => frame + ' ' + mm + ' mm at ' + place)),
    );
    const marks = new Map(D.science.map((v) => [v.title.toLowerCase(), v]));
    const codes = new Map(
        D.science.filter((v) => v.token).map((v) => [v.token.normalize('NFKC').toLowerCase(), v]),
    );
    const simpleNames = new Map([
        ['square', 'Rectangle'],
        ['circle', 'Oval'],
        ['straight line', 'Line'],
        ['horizontal line', 'Line'],
        ['line', 'Line'],
        ['vertical line', 'Line'],
        ['rectangle', 'Rectangle'],
        ['triangle', 'Triangle'],
        ['hexagon', 'Hexagon'],
        ['star', 'Star'],
        ['oval', 'Oval'],
        ['diamond', 'Diamond'],
    ]);
    function scienceEdit(input, work, state) {
        const recipe = input.match(/^place (\w+) (.+?) as (\w+) (\d+) mm at (.+)$/i);
        let name,
            ink,
            mm,
            position,
            variant = 0,
            basic;
        if (recipe) {
            name = recipe[2].toLowerCase();
            ink = inks[recipe[1].toLowerCase()];
            variant = badges.indexOf(recipe[3].toLowerCase());
            mm = +recipe[4];
            position = recipe[5].toLowerCase();
            if (typeof ink !== 'string' || variant < 0 || !marks.has(name) || !places.includes(position))
                throw Error('Check the symbol, color and placement.');
        } else {
            const m = input
                .toLowerCase()
                .match(/^(?:please )?(?:add|put|insert|draw|place|create) (?:an? |the )?(.+?)[.!]?$/);
            if (!m || /^text\b/.test(m[1])) return;
            let q = m[1]
                .trim()
                .replace(
                    /(?: at| in| on| to)?(?: the)? (top left|top right|top center|middle right|middle left|center|bottom right|bottom left|bottom center|open space)(?: corner)?$/,
                    (_, v) => {
                        position = v;
                        return '';
                    },
                );
            q = q
                .replace(/(?: with)?(?: a)?(?: width of)? (\d+(?:\.\d+)?)\s*mm\b/, (_, v) => {
                    mm = +v;
                    return '';
                })
                .trim();
            q = q
                .replace(/^(\w+|#[\da-f]{6}) /, (whole, v) => {
                    if (!Object.hasOwn(inks, v) && !v.startsWith('#')) return whole;
                    ink = inks[v] || v;
                    return '';
                })
                .replace(/^(?:shape|symbol|icon|formula)(?: for| of)? /, '')
                .replace(/ (?:shape|icon|formula)$/, '')
                .trim();
            q = q
                .replace(/^(?:math|mathematics|physics|chemistry|geometric) /, '')
                .replace(/\b(?:trianlge|trianlges|triangel)\b/, 'triangle')
                .replace(/\bhexagonal shape\b/, 'hexagon')
                .replace(/\b(?:stright|staight)\b/, 'straight');
            basic = simpleNames.get(q);
            const alias = {
                'right angle triangle': 'right triangle',
                'atomic oxygen': 'oxygen o',
                einstein: 'mass energy equivalence',
                'speed of light formula': 'speed of light',
                sum: 'summation',
                'triangle right': 'right triangle',
                'pi symbol': 'pi',
                'infinity symbol': 'infinity',
                'delta symbol': 'delta',
                'square root symbol': 'square root',
                'chemical formula for water': 'water',
                'newtons second law': 'newton second law',
                'ohms law': 'ohm law',
            };
            name = Object.hasOwn(alias, q) ? alias[q] : q;
            if (!basic && !marks.has(name)) {
                const match =
                    codes.get(name.normalize('NFKC')) ||
                    D.science.find(
                        (v) => v.subject === 'Periodic table' && v.title.toLowerCase().startsWith(name + ' '),
                    );
                if (!match) return;
                name = match.title.toLowerCase();
            }
        }
        const height = (work.mh * 1200) / work.mw,
            unit = Math.min(height, 1200);
        const shape = marks.get(name),
            kind = basic || shape.title + ' · ' + D.scienceStyles[variant];
        const linear = kind === 'Line',
            v = mm == null ? (linear ? unit * 0.38 : unit * 0.155) : (mm * 1200) / work.mw;
        if (!v || v > Math.min(height, 1200)) throw Error('Choose a smaller width for this page.');
        const width = v,
            depth = linear ? Math.max(0.8, v * 0.008) : v;
        const dx = Math.min(600, width / 2 + unit * 0.055),
            dy = Math.min(height / 2, depth / 2 + unit * 0.055);
        let x = 600,
            y = height / 2;
        if (position === 'open space') {
            // Prefer blank areas, then minimize covered content when a page is full.
            let min = Infinity;
            for (let i = 0; i < 9; i++)
                for (let j = 0; j < 9; j++) {
                    const px = dx + ((1200 - 2 * dx) * i) / 8,
                        py = dy + ((height - 2 * dy) * j) / 8;
                    let cost = Math.hypot(i - 4, j - 4) * 0.001;
                    for (const e of work.items) {
                        if (e.hidden || isFrame(e)) continue;
                        const a = (e.angle * Math.PI) / 180,
                            c = Math.abs(Math.cos(a)),
                            s = Math.abs(Math.sin(a));
                        const u = Math.max(0, (e.w * c + e.h * s + width) / 2 + 7 - Math.abs(px - e.x));
                        const v = Math.max(0, (e.h * c + e.w * s + depth) / 2 + 7 - Math.abs(py - e.y));
                        cost += u * v * (e.type === 'text' || e.type === 'qr' ? 4 : 1);
                    }
                    if (cost < min) {
                        min = cost;
                        x = px;
                        y = py;
                    }
                }
        } else if (position) {
            x = position.endsWith('left') ? dx : position.endsWith('right') ? 1200 - dx : 600;
            y = position.startsWith('top') ? dy : position.startsWith('bottom') ? height - dy : height / 2;
        }
        const obj = D.shape(kind, x, y, width, depth, ink || D.themes[work.theme][2]);
        if (name === 'vertical line') obj.angle = 90;
        work.items.push(obj);
        select(work, state, [obj]);
        return 'Added ' + kind;
    }

    function recipes(category, words, offset, limit) {
        let total = 0;
        const results = [],
            cache = new Map();
        function run(prefix, entries, query = words) {
            const remaining = query.filter((t) => !prefix.toLowerCase().includes(t));
            let options = entries;
            if (remaining.length) {
                const k = entries.length + '|' + remaining.join(' ');
                options = cache.get(k);
                if (!options) {
                    options = entries.filter((v) => remaining.every((s) => v.includes(s)));
                    cache.set(k, options);
                }
            }
            const start = Math.max(0, offset - total),
                end = Math.min(options.length, offset + limit - total);
            for (let j = start; j < end; j++) results.push(prefix + options[j]);
            total += options.length;
        }
        if (category === 'All' || category === 'Typography') {
            for (const name of samples)
                for (const color of colors)
                    for (const role of roles)
                        run('Style ' + role + ' in ' + color + ' with ' + name + ' at ', sizes);
        }
        if (category === 'All' || category === 'Artwork') {
            for (const name of D.seriesNames)
                for (const color of colors.slice(0, 5)) run('Insert ' + color + ' ' + name + ' ', suffixes);
        }
        if (category === 'All' || category === 'Science') {
            for (const v of D.science) {
                const key = (v.subject + ' ' + v.title + ' ' + v.token.normalize('NFKC')).toLowerCase();
                const terms = words.filter((t) => !key.includes(t));
                for (const color of colors) run('Place ' + color + ' ' + v.title + ' as ', variants, terms);
            }
        }
        return { total, results };
    }
    function rolesFor(work) {
        const text = work.items.filter((o) => o.type === 'text'),
            h = (work.mh * 1200) / work.mw;
        const byRole = new Map();
        for (const e of text) {
            const field = e.txt.match(/\{\{(name|course|date|code)\}\}/i)?.[1];
            if (field || e.role) byRole.set(e, field || e.role);
        }
        const mark = (role, match) => {
            if ([...byRole.values()].includes(role)) return;
            const found = text.find((e) => !byRole.has(e) && match(e));
            if (found) byRole.set(found, role);
        };
        mark('title', (e) => e.txt === D.layouts[work.index]?.[1]);
        mark('title', (e) => e.y < h * 0.47 && /^(?:certificate (?:of|for)|award (?:of|for))/i.test(e.txt));
        mark('caption', (e) =>
            /\b(?:presented to|awarded to|recognizes|certif(?:y|ies) that|honou?ring|in recognition of)\b/i.test(
                e.txt,
            ),
        );
        mark(
            'issuer',
            (e) =>
                e.y < h * 0.275 &&
                /institute|school|council|foundation|college|society|academy|university|association/i.test(
                    e.txt,
                ),
        );
        // Older templates predate role tags. Resolve the largest headline above the name.
        const upper = text
            .filter((e) => !byRole.has(e) && e.y < h * 0.46 && e.y > h * 0.2)
            .sort((a, b) => b.h - a.h);
        mark('title', (e) => e === upper[0] && e.h >= Math.min(h, 1200) * 0.035);
        mark('issuer', (e) => e.y < h * 0.25);
        return byRole;
    }
    function select(work, state, list) {
        state.i = work.items.indexOf(list[0]);
        state.group = list;
    }
    function grouped(work, list) {
        const ids = new Set(list.map((o) => o.group).filter(Boolean));
        return ids.size
            ? work.items.filter((o) => list.includes(o) || (!o.hidden && !o.locked && ids.has(o.group)))
            : list;
    }
    const aliases = {
        title: 'title',
        titles: 'title',
        'head text': 'title',
        head: 'title',
        headline: 'title',
        header: 'title',
        'main title': 'title',
        heading: 'title',
        headings: 'title',
        'certificate title': 'title',
        'certificate heading': 'title',
        organization: 'issuer',
        organisation: 'issuer',
        company: 'issuer',
        issuer: 'issuer',
        school: 'issuer',
        name: 'name',
        'recipient name': 'name',
        winner: 'name',
        recipient: 'name',
        student: 'name',
        'main text': 'name',
        'student name': 'name',
        body: 'course',
        'body text': 'course',
        description: 'course',
        course: 'course',
        program: 'course',
        date: 'date',
        'issue date': 'date',
        caption: 'caption',
        subtitle: 'caption',
        id: 'code',
        code: 'code',
        'certificate id': 'code',
        'serial number': 'code',
        subject: 'subject',
    };
    function resolve(work, state, what, verb) {
        if (!what.includes('"') && !what.includes('“')) {
            const except = what.split(/\s+(?:except(?: for)?|excluding|but not)\s+/i);
            if (except.length === 2) {
                const skip = new Set(resolve(work, state, except[1], verb));
                const rest = resolve(work, state, except[0], verb).filter((e) => !skip.has(e));
                if (!rest.length) throw Error('No matching layers after exclusions.');
                return rest;
            }
        }
        const roles = rolesFor(work),
            list = new Set();
        const terms = what.match(/(?:["“][^"”]*["”]|[^,&"“])+/g) || [];
        const targets = terms.flatMap((term) =>
            term.split(/\s+and\s+(?=(?:[^"“”]*["“”][^"“”]*["“”])*[^"“”]*$)/i),
        );
        for (let term of targets) {
            let raw = term
                .trim()
                .toLowerCase()
                .replace(/^(?:(?:all|every|the|my|both|these|each|of)\s+)+/, '')
                .replace(/\s+(?:from|on) (?:the )?(?:page|certificate|canvas)$/, '');
            if (!raw) continue;
            const tint = raw.match(/^([a-z]+|#[a-f0-9]{6}) (.+)$/);
            const ink =
                tint &&
                (tint[1].startsWith('#') ? tint[1] : Object.hasOwn(inks, tint[1]) ? inks[tint[1]] : null);
            if (ink) raw = tint[2];
            let test;
            if (Object.hasOwn(aliases, raw)) test = (e) => roles.get(e) === aliases[raw];
            else if (/^["“].+["”]$/.test(raw)) test = (e) => e.txt?.toLowerCase() === raw.slice(1, -1);
            else if (/^(?:q\s*r(?:\s*codes?)?|verification (?:codes?|qr))$/.test(raw))
                test = (e) => e.type === 'qr';
            else if (/^(?:text(?:s| boxes| layers| elements)?|typography|words|writing|copy)$/.test(raw))
                test = (e) => e.type === 'text';
            else if (/^(?:border(?:s| lines?)?|frames?|outlines?)$/.test(raw))
                test = (e) =>
                    isFrame(e) ||
                    (isRule(e) &&
                        (e.x < 85 || e.x > 1115 || Math.min(e.y, (work.mh * 1200) / work.mw - e.y) < 85));
            else if (/^(?:rules?|lines?|dividers?|separators?)$/.test(raw)) test = isRule;
            else if (/^(?:photos?|images?|pictures?)$/.test(raw)) test = (e) => e.type === 'image';
            else if (/^logos?$/.test(raw))
                test = (e) =>
                    (e.type === 'image' && (e.logoLayer || /logo/i.test(e.name || ''))) ||
                    /logo| icon$/i.test(e.kind || '');
            else if (/^(?:shapes?|graphics?|artwork|decorations?)$/.test(raw))
                test = (e) => e.type === 'shape';
            else if (/^(?:all|everything|layers?|objects?|elements?)$/.test(raw)) test = () => true;
            else if (
                /^(?:them|selection|selected(?: layers?| objects?| items?| elements?)?|it|these|this(?: layer| item| group)?|group)$/.test(
                    raw,
                )
            )
                test = (e) => state.group?.includes(e) || e === work.items[state.i];
            else if (/^layer \d+$/.test(raw)) test = (e) => work.items[Number(raw.slice(6)) - 1] === e;
            else if (/^(?:locked|hidden)(?: layers?| items?| elements?)?$/.test(raw))
                test = (e) => e[raw.split(' ')[0]];
            else {
                const key = raw.replace(/^circles?$/, 'oval').replace(/^squares?$/, 'rectangle');
                test = (e) =>
                    !!e.kind &&
                    [
                        e.kind.toLowerCase(),
                        e.kind.toLowerCase() + 's',
                        D.ornaments.get(e.kind)?.science?.title.toLowerCase(),
                    ].includes(key);
            }
            let found = work.items.filter(
                (e) =>
                    (verb === 'show' ? e.hidden : !e.hidden) &&
                    (verb === 'unlock' ? e.locked : !e.locked) &&
                    (!ink || e.ink.toLowerCase() === ink) &&
                    test(e),
            );
            if (!found.length)
                throw Error(
                    'No matching editable layer for “' +
                        term.trim() +
                        '”. Check Layers for hidden or locked items.',
                );
            if (
                found.length > 1 &&
                /^(?:remove|delete|erase|clear)$/.test(verb) &&
                !/^(?:all|both|every|each|these)\b/i.test(term.trim()) &&
                !/(?:s|selection|group|selected|everything|all|it|them)$/.test(raw)
            ) {
                if (found.includes(work.items[state.i])) found = [work.items[state.i]];
                else throw Error('Several layers match. Select one or say “remove all ' + raw + '”.');
            }
            for (const e of found) list.add(e);
        }
        if (!list.size) throw Error('Specify a layer or selection.');
        return [...list];
    }

    function format(work, state, target, color, font, pt, style) {
        const id = font && faces.get(font.toLowerCase());
        if (font && !id) throw Error('Font not found. Check the typeface name in Text.');
        if (pt && (+pt < 1 || +pt > 500)) throw Error('Use a size between 1 and 500 pt.');
        const targets = resolve(work, state, target, 'style');
        for (const e of targets) {
            if (color) {
                if (e.type === 'image') throw Error('Use image effects for uploaded artwork.');
                e.ink = color;
            }
            if (font || pt || style) {
                if (e.type !== 'text') throw Error('Choose text layers to change typography.');
                if (id) e.font = id;
                if (pt) e.h = Math.min((1200 * work.mh) / work.mw, (((+pt * 25.4) / 72) * 1200) / work.mw);
                if (style) {
                    if (font || style === 'regular') e.bold = e.italic = e.underline = e.strike = false;
                    if (style.includes('bold')) e.bold = true;
                    if (style.includes('italic')) e.italic = true;
                    if (style.includes('underline')) e.underline = true;
                    if (style.includes('strike')) e.strike = true;
                }
            }
        }
        select(work, state, targets);
        return 'Styled ' + targets.length + ' layer(s)';
    }
    function writeField(work, state, role, copy) {
        const txt = copy.trim().replace(/^["“]|["”]$/g, '');
        if (!txt || txt.length > 500) throw Error('Use 1–500 characters.');
        const roles = rolesFor(work);
        let e = [...roles].find(([, r]) => role === r)?.[0];
        if (e?.locked || e?.hidden) throw Error('Unlock and show the ' + role + ' first.');
        if (!e) {
            const h = (1200 * work.mh) / work.mw,
                title = role === 'title';
            e =
                state.saved?.get(role) ||
                D.text(
                    txt,
                    600,
                    (title ? 0.33 : role === 'caption' ? 0.45 : 0.18) * h,
                    920,
                    Math.min(1200, h) * (title ? 0.068 : 0.023),
                    title ? 'cinzel' : 'inter',
                    D.themes[work.theme][2],
                );
            delete e.group;
            work.items.push(e);
        }
        e.txt = txt;
        e.role = role;
        select(work, state, [e]);
        return 'Updated ' + role;
    }
    const correct = dictionary(
        'select selection selected locked hidden everything except excluding duplicate object objects layer elements photos shape image selected artwork decorations logos square squares circles stars remove delete erase clear show hide lock unlock group ungroup change heading title certificate participation issuer issued border borders frame frames texts text layers lines shapes images codes recipients name main head given written make replace award achievement completion'.split(
            ' ',
        ),
    );
    function normalize(input) {
        const cleaned = input
            .trim()
            .replace(/^(?:(?:could|can|would) you |please[ ,]+|i (?:want|need)(?: you)? to )+/i, '')
            .replace(/[.!?]$/, '');
        const words = cleaned.replace(/^([a-z]+)/i, (w) => (w.length >= 5 ? correct(w.toLowerCase()) : w));
        if (!/^(?:select|remove|delete|erase|clear|show|hide|lock|unlock|group|ungroup)\b/i.test(words))
            return words;
        return words.replace(/["“][^"”]*["”]|[a-z]+/gi, (w) =>
            w.length < 5 || /^["“]/.test(w) ? w : correct(w.toLowerCase()),
        );
    }
    function run(input, work, state) {
        let m;
        if (/^(?:please )?(?:add|put|insert|draw|place|create) /i.test(input)) {
            const action = scienceEdit(input, work, state);
            if (action) return action;
        }
        if (
            (m = input.match(
                /^(?:make|turn|set|rotate) (?:the )?(.+?) (?:to )?(horizontal|vertical|straight|upright|level)$/i,
            ))
        ) {
            const targets = resolve(work, state, m[1], 'rotate');
            for (const e of targets) e.angle = m[2].toLowerCase() === 'vertical' ? 90 : 0;
            select(work, state, targets);
            return 'Adjusted orientation of ' + targets.length + ' layer(s)';
        }
        if ((m = input.match(/^(?:straighten|level) (?:the )?(.+)$/i))) {
            const targets = resolve(work, state, m[1], 'rotate');
            for (const e of targets) e.angle = isRule(e) ? Math.round(e.angle / 90) * 90 : 0;
            select(work, state, targets);
            return 'Straightened ' + targets.length + ' layer(s)';
        }
        if (
            (m = input.match(/^insert (\w+) ([a-z]+ [a-z]+) (\d{1,5})$/i)) &&
            artNames.has(m[2].toLowerCase())
        ) {
            const ink = inks[m[1].toLowerCase()],
                name = artNames.get(m[2].toLowerCase());
            if (typeof ink !== 'string' || +m[3] < 1 || +m[3] > 10000)
                throw Error('Choose a color and a design number from 1 to 10000.');
            const h = (1200 * work.mh) / work.mw,
                s = Math.min(h, 1200),
                k = name + ' ' + serial(+m[3] - 1),
                frame = name.endsWith('border'),
                band = /band|divider/.test(name);
            const e = D.shape(
                k,
                600,
                h / 2,
                frame ? 1152 : band ? 720 : s * 0.19,
                frame ? h * 0.95 : band ? s * 0.05 : s * 0.19,
                ink,
            );
            if (frame) work.items.unshift(e);
            else work.items.push(e);
            select(work, state, [e]);
            return 'Added ' + k;
        }
        if (
            (m = input.match(
                /^style (.+?) in (\w+|#[a-f0-9]{6}) with (.+?) at (\d+(?:\.\d+)?) pt (regular|bold italic|bold|italic|underlined)$/i,
            ))
        ) {
            const color = m[2].toLowerCase(),
                v = color.startsWith('#') ? color : inks[color];
            if (typeof v !== 'string') throw Error('Choose a listed color or six-digit hex.');
            return format(work, state, m[1], v, m[3], m[4], m[5].toLowerCase());
        }
        if (
            /^(?:add|insert|place|draw|create)\b/i.test(input) &&
            !/^create (?:an? )?certificate of /i.test(input)
        )
            return;
        const s = normalize(input)
            .replace(/^(?:get rid of|take out|discard) /i, 'remove ')
            .replace(/^pick /i, 'select ');
        const request = s
            .replace(/^(?:create|design|give me) (?:a |an )?certificate of /i, 'make certificate of ')
            .replace(
                /^make (?:this |the )?certificate (?:into |to )?(?:a |an )?(?=(?:appreciation|participation|completion|achievement) certificate\b)(\w+) certificate/i,
                'make certificate of $1',
            );
        const rewrite = request.match(
            /^(?:make|change|rewrite|set|turn|convert|update|replace|write)\s+(?:the |this |a )?(?:cert[a-z]{4,14}\s+(?:(?:written|read|say|title|heading|text|wording)\s+)*(?:(?:to|into|as|with|be)\s+)?)?(?:a |an )?(cert[a-z]{4,14} of .+?)(?:,?\s+(?:(?:given|issued|presented|awarded|provided) )?(?:by|from)\s+(.+))?$/i,
        );
        if (rewrite) {
            const recipient = rewrite[1].match(
                /^(.+?),?\s+(?:awarded to|presented to|for recipient|for student|in the name of)\s+(.+)$/i,
            );
            if (recipient) {
                const value = recipient[2].trim().replace(/^["“]|["”]$/g, '');
                if (!value || value.length > 500) throw Error('Check recipient spelling.');
                work.rows[work.indexRow].name = value;
            }
            const title = (recipient?.[1] || rewrite[1])
                .replace(/^cert[a-z]+ of /i, 'Certificate of ')
                .replace(/\b[a-z]{4,}\b/gi, (w) => {
                    const word = correct(w.toLowerCase());
                    return [
                        'participation',
                        'achievement',
                        'completion',
                        'appreciation',
                        'recognition',
                        'attendance',
                        'merit',
                        'service',
                        'excellence',
                    ].includes(word)
                        ? word[0].toUpperCase() + word.slice(1)
                        : w;
                });
            const log = writeField(work, state, 'title', title) + (recipient ? ' and recipient' : '');
            return rewrite[2] ? log + ' and ' + writeField(work, state, 'issuer', rewrite[2]) : log;
        }
        if (
            (m = s.match(
                /^(?:change|update|set|edit|replace|rename|write|make)\s+(?:the\s+)?(issuer|organization|organisation|title|heading|head text|caption|certificate title)\s+(?:to |with |read |say |as |:\s*)(.+)$/i,
            ))
        )
            return writeField(work, state, aliases[m[1].toLowerCase()], m[2]);
        if ((m = s.match(/^(?:issued|given|awarded|presented) by (.+)$/i)))
            return writeField(work, state, 'issuer', m[1]);
        if ((m = s.match(/^(?:change|replace|rename|rewrite) ["“]([^"”]+)["”] (?:to|with) (.+)$/i))) {
            const text = resolve(work, state, '"' + m[1] + '"', 'replace');
            const value = m[2].replace(/^["“]|["”]$/g, '');
            if (!value || value.length > 500) throw Error('Use 1–500 characters.');
            for (const e of text) e.txt = value;
            select(work, state, text);
            return 'Replaced matching text';
        }
        if (
            (m = s.match(/^(?:bring|send|move) (.+?) (?:to (?:the )?)?(front|back|forward|backward)$/i)) ||
            (m = s.match(/^duplicate (.+)$/i))
        ) {
            const target = grouped(
                work,
                resolve(work, state, /^to(?: the)?$/i.test(m[1]) ? 'selection' : m[1], 'arrange'),
            );
            const picked = new Set(target),
                ordered = work.items.filter((e) => picked.has(e));
            if (!m[2]) {
                const groups = new Map();
                const copies = ordered.map((e) => {
                    if (e.group && !groups.has(e.group)) groups.set(e.group, crypto.randomUUID());
                    return { ...e, x: e.x + 18, y: e.y + 18, group: groups.get(e.group) };
                });
                work.items.push(...copies);
                select(work, state, copies);
                return 'Duplicated ' + copies.length + ' layer(s)';
            }
            const dir = m[2].toLowerCase(),
                layers = work.items;
            if (dir === 'forward' || dir === 'backward') {
                const step = dir === 'forward' ? 1 : -1;
                for (let i = step > 0 ? layers.length - 2 : 1; i >= 0 && i < layers.length; i -= step) {
                    if (picked.has(layers[i]) && !picked.has(layers[i + step]))
                        [layers[i], layers[i + step]] = [layers[i + step], layers[i]];
                }
            } else {
                const remaining = layers.filter((e) => !picked.has(e));
                work.items = dir === 'front' ? [...remaining, ...ordered] : [...ordered, ...remaining];
            }
            select(work, state, ordered);
            return 'Reordered ' + target.length + ' layer(s)';
        }
        if (
            (m = s.match(
                /^(align|distribute)(?: (.+?))? (left|right|top|bottom|across|down|horizontally|vertically|center|middle)$/i,
            ))
        ) {
            const target = resolve(work, state, m[2] || 'selection', 'align');
            if (target.length < 2) throw Error('Select at least two layers.');
            const dir = m[3].toLowerCase(),
                horizontal = /left|right|across|horizontally|center/.test(dir);
            const key = horizontal ? 'x' : 'y',
                size = horizontal ? 'w' : 'h';
            const span = (e) => {
                const a = (e.angle * Math.PI) / 180;
                return (
                    (Math.abs(Math.cos(a)) * e[size] + Math.abs(Math.sin(a)) * e[horizontal ? 'h' : 'w']) / 2
                );
            };
            if (m[1].toLowerCase() === 'distribute') {
                target.sort((a, b) => a[key] - b[key]);
                const start = target[0][key],
                    end = target.at(-1)[key];
                target.forEach((e, i) => (e[key] = start + ((end - start) * i) / (target.length - 1)));
            } else {
                const lo = Math.min(...target.map((e) => e[key] - span(e))),
                    hi = Math.max(...target.map((e) => e[key] + span(e)));
                for (const e of target)
                    e[key] = /left|top/.test(dir)
                        ? lo + span(e)
                        : /right|bottom/.test(dir)
                          ? hi - span(e)
                          : (hi + lo) / 2;
            }
            select(work, state, target);
            return 'Arranged ' + target.length + ' layers';
        }
        if (
            (m = s.match(
                /^(select|remove|delete|erase|clear|show|hide|lock|unlock|group|ungroup)(?:\s+(.+))?$/i,
            )) &&
            !/^remove (?:underline|italic|highlight)\b/i.test(s)
        ) {
            const action = m[1].toLowerCase(),
                what = m[2] || 'selection';
            let targets = resolve(work, state, what, action);
            if (
                ['select', 'group', 'ungroup', 'lock', 'hide'].includes(action) &&
                !/(?:except|excluding|but not)/i.test(what)
            )
                targets = grouped(work, targets);
            if (action === 'select') state.selectedOnly = true;
            if (['remove', 'delete', 'erase', 'clear'].includes(action)) {
                const roles = rolesFor(work);
                state.saved ??= new Map();
                for (const e of targets) if (roles.has(e)) state.saved.set(roles.get(e), e);
                work.items = work.items.filter((e) => !targets.includes(e));
                state.destructive = true;
                select(work, state, []);
                return 'Removed ' + targets.length + ' layer(s)';
            }
            if (action === 'group' || action === 'ungroup') {
                if (action === 'group' && targets.length < 2)
                    throw Error('Select at least two layers to group.');
                const id = crypto.randomUUID();
                for (const e of targets)
                    if (action === 'group') e.group = id;
                    else delete e.group;
            }
            if (action === 'lock' || action === 'unlock')
                for (const e of targets) e.locked = action === 'lock';
            if (action === 'hide' || action === 'show') for (const e of targets) e.hidden = action === 'hide';
            select(
                work,
                state,
                targets.filter((e) => !e.hidden && !e.locked),
            );
            return action + ' · ' + targets.length + ' layer(s)';
        }
        if (
            (m = s.match(
                /^(?:make|color|recolor|paint|style|set|change)\s+(?:the )?(.+?)\s+(?:color |colour )?(?:in |to )?(#[a-f0-9]{6}|[a-z]+|bold italic)$/i,
            ))
        ) {
            const key = m[2].toLowerCase(),
                target = m[1].toLowerCase(),
                style = /^(regular|bold|bold italic|italic|underlined?|strikethrough)$/.test(key)
                    ? key
                    : null;
            const color = key.startsWith('#') ? key : Object.hasOwn(inks, key) ? inks[key] : null;
            if (
                (color || style) &&
                !/^(?:page|background|paper|page background|page color|background color|paper color)$/.test(
                    target,
                ) &&
                !/^(?:change|set) (?:the )?(?:name|date|course|recipient|text|program|issue date) to /i.test(
                    s,
                )
            )
                return format(work, state, target, color, null, null, style);
        }
        if ((m = s.match(/^(?:bold|italic|underline|strike|strikethrough) (?:the )?(.+)$/i)))
            return format(work, state, m[1], null, null, null, s.split(' ')[0].toLowerCase());
        if (
            (m = s.match(
                /^(?:make|set|change|resize) (?:the )?(.+?) (?:font size |size )?(?:to |at )?(\d+(?:\.\d+)?)\s*(?:pt|points?)$/i,
            )) &&
            !/^(?:font|text|type)$/i.test(m[1])
        )
            return format(work, state, m[1], null, null, m[2]);
        if ((m = s.match(/^(?:set|change) (?:the )?(.+?) (?:font|typeface) to (.+)$/i)))
            return format(work, state, m[1], null, m[2]);
        if (
            (m = s.match(
                /^(move|nudge|shift|scale|resize|rotate|shrink|enlarge|make)\s+(?:the )?(.+?)\s+((?:up|down|left|right|by|to|larger|smaller|bigger|top|bottom|center|-?\d).*)$/i,
            )) &&
            !/^(?:it|this|group|selection|selected|selected (?:item|layer|object)|opacity|font size|width|height|name|text|background|paper)$/i.test(
                m[2],
            ) &&
            !/^(?:make|set|change) .*? to /i.test(s) &&
            !/\b(?:front|back)\b/i.test(m[3])
        ) {
            const layers = grouped(work, resolve(work, state, m[2], 'move'));
            select(work, state, layers);
            return multiEdit(
                (m[1] + ' ' + m[3]).toLowerCase().replace(/^rotate by /, 'rotate '),
                work,
                state,
            );
        }
    }
    return { recipes, run, resolve, rolesFor };
}
