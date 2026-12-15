'use strict';
(() => {
    const $ = (id) => document.getElementById(id),
        D = CertDesign,
        R = certificateRender(new URL('../', document.currentScript.src).href),
        editor = $('editor').href,
        dialog = $('preview'),
        params = new URLSearchParams(location.search),
        per = 200;
    const node = (tag, text = '', cls = '') => {
        const n = document.createElement(tag);
        n.className = cls;
        n.textContent = text;
        return n;
    };
    const key = 'pz-cert-stars';
    let stars = new Set();
    try {
        stars = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
    } catch {}
    const saved = (i) => stars.has('T' + i);
    let current,
        only = params.get('saved') === '1',
        page = Math.floor(+params.get('page')) || 1,
        timer;
    const normal = (s) =>
        s
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim();
    const meta = D.layouts.map(([name, title, head, script, theme, description], i) => {
        const m = D.library[i - 32],
            size =
                m?.size || ([15, 30, 31].includes(i) ? 'Badge' : [12, 17].includes(i) ? 'A4 portrait' : 'A4');
        const [w, h] = D.sizes[size],
            shape = w === h ? 'Square' : w > h ? 'Landscape' : 'Portrait',
            topic = m?.topic || description,
            style = m?.style || name.split(' · ')[0];
        return { i, name, title, theme, head, script, topic, size, style, shape, w, h };
    });
    const ids = meta.map((m) => m.i);
    const unique = (k) => [...new Set(meta.map((m) => m[k]))].sort();
    function list(id, title, values) {
        const select = $(id);
        select.add(new Option(title, ''));
        for (const v of values) select.add(new Option(v, v));
    }
    list('theme', 'All themes', D.themes.map((t) => t[0]).sort());
    list('purpose', 'All awards', unique('title'));
    list('size', 'All sizes', unique('size'));
    list('shape', 'All orientations', unique('shape'));
    const keys = ['q', 'theme', 'purpose', 'size', 'shape', 'sort'];
    for (const id of keys) if (params.has(id)) $(id).value = params.get(id);
    if (!$('sort').value) $('sort').selectedIndex = 0;
    function url() {
        const u = new URL(location.href);
        u.search = '';
        u.hash = '';
        for (const id of keys)
            if ($(id).value && $(id).value !== 'Featured') u.searchParams.set(id, $(id).value);
        if (page > 1) u.searchParams.set('page', page);
        if (only) u.searchParams.set('saved', '1');
        if (dialog.open) u.searchParams.set('preview', current);
        history.replaceState(null, '', u);
    }
    const jobs = new Set();
    let active = 0;
    async function paint(box, i, large = false) {
        const m = meta[i],
            width = large ? 1500 : 500;
        try {
            const doc = D.make(i);
            doc.link = 'https://example.org/verify/{code}';
            const scene = await R.build(
                doc,
                {
                    name: 'Alexandra Ellis',
                    course: 'For exceptional dedication and outstanding work',
                    date: '15 December 2026',
                    code: '2016345022',
                },
                0.5,
            );
            if (!box.isConnected || box.dataset.id !== String(i)) return;
            const c = R.raster(scene, (25.4 * width) / Math.max(m.w, m.h));
            c.setAttribute('aria-hidden', 'true');
            box.replaceChildren(c);
        } catch {
            if (box.isConnected && box.dataset.id === String(i)) box.textContent = 'Preview unavailable';
        }
    }
    function drain() {
        while (active < 3 && jobs.size) {
            const el = jobs.values().next().value;
            jobs.delete(el);
            if (!el.isConnected || el.firstElementChild) continue;
            active++;
            paint(el, +el.dataset.id).finally(() => {
                active--;
                requestAnimationFrame(drain);
            });
        }
    }
    const thumbnails = new IntersectionObserver(
        (rows) => {
            for (const r of rows)
                if (r.isIntersecting) jobs.add(r.target);
                else jobs.delete(r.target);
            drain();
        },
        { rootMargin: '300px' },
    );
    function clear(id) {
        const box = $(id);
        for (const el of box.querySelectorAll('.picture')) {
            thumbnails.unobserve(el);
            jobs.delete(el);
        }
        box.replaceChildren();
    }
    function pin(btn, i) {
        btn.textContent = saved(i) ? '★' : '☆';
        btn.setAttribute('aria-pressed', saved(i));
        btn.setAttribute('aria-label', 'Save ' + meta[i].name);
    }
    function toggle(i) {
        if (saved(i)) stars.delete('T' + i);
        else stars.add('T' + i);
        try {
            localStorage.setItem(key, JSON.stringify([...stars]));
        } catch {
            $('count').textContent = 'Saved for this visit only.';
        }
        for (const b of document.querySelectorAll('.tile[data-id="' + i + '"] .pin')) pin(b, i);
        if (i === current) $('save').textContent = saved(i) ? 'Remove from saved' : 'Save design';
        if (only) render();
    }
    function card(i) {
        const m = meta[i],
            tile = node('div', '', 'tile'),
            btn = node('button', '', 'card'),
            p = node('span', '', 'picture'),
            star = node('button', '', 'pin');
        p.dataset.id = tile.dataset.id = i;
        pin(star, i);
        btn.title = m.name;
        btn.append(
            p,
            node('b', m.title),
            node('small', m.style + ' · ' + m.size + ' · ' + D.themes[m.theme][0]),
        );
        btn.onclick = () => preview(i);
        star.onclick = () => toggle(i);
        tile.append(btn, star);
        thumbnails.observe(p);
        return tile;
    }
    const words = new Set();
    for (const value of [
        ...unique('title'),
        ...unique('size'),
        ...unique('topic'),
        ...unique('style'),
        ...D.themes.map((t) => t[0] + ' ' + t[4]),
        'landscape portrait square',
    ])
        for (const w of normal(value).split(' ')) words.add(w);
    function closest(w) {
        if (w.length < 5 || words.has(w)) return w;
        for (const v of words) {
            if (Math.abs(v.length - w.length) > 1) continue;
            let i = 0;
            while (i < v.length && v[i] === w[i]) i++;
            if (
                v.length === w.length
                    ? v.slice(i + 1) === w.slice(i + 1) ||
                      (w[i] === v[i + 1] && w[i + 1] === v[i] && v.slice(i + 2) === w.slice(i + 2))
                    : v.length > w.length
                      ? v.slice(i + 1) === w.slice(i)
                      : w.slice(i + 1) === v.slice(i)
            )
                return v;
        }
        return w;
    }
    let results = [];
    function render() {
        const terms = normal($('q').value)
            .split(' ')
            .filter(
                (w) =>
                    w &&
                    !/^(a|of|and|the|with|that|has|for|templates?|certificates?|designs?|elements?)$/.test(w),
            )
            .map(closest);
        const theme = $('theme').value,
            purpose = $('purpose').value,
            size = $('size').value,
            shape = $('shape').value;
        const palettes = D.themes.map((t) => normal(t[0] + ' ' + t[4]));
        const sort = $('sort').value;
        results = ids.filter((i) => {
            const m = meta[i];
            if (
                (only && !saved(i)) ||
                (theme && D.themes[m.theme][0] !== theme) ||
                (purpose && m.title !== purpose) ||
                (size && m.size !== size) ||
                (shape && m.shape !== shape)
            )
                return false;
            if (!terms.length) return true;
            const text = (m.search ??= normal(
                [m.name, m.title, m.topic, m.shape, m.size, palettes[m.theme], m.head, m.script].join(' '),
            ));
            return terms.every((w) => text.includes(w));
        });
        if (sort === 'Featured') {
            // Use a coprime stride so every layout appears exactly once.
            const n = results.length;
            let step = 7937;
            function gcd(a, b) {
                return b ? gcd(b, a % b) : a;
            }
            while (n && gcd(n, step) !== 1) step++;
            results = results.map((_, i) => results[(i * step + Math.min(182532, n - 1)) % n]);
        } else if (sort === 'Newest') results.reverse();
        else if (sort === 'Name A–Z') results.sort((a, b) => meta[a].name.localeCompare(meta[b].name));
        const pages = Math.max(1, Math.ceil(results.length / per));
        page = Math.max(1, Math.min(page, pages));
        const start = (page - 1) * per;
        clear('cards');
        $('cards').append(...results.slice(start, start + per).map(card));
        $('count').textContent = results.length
            ? start +
              1 +
              '–' +
              Math.min(start + per, results.length) +
              ' of ' +
              results.length.toLocaleString('en-US') +
              ' designs'
            : 'No matching designs. Try fewer filters or reset.';
        $('number').max = pages;
        $('number').value = page;
        $('total').textContent = 'of ' + pages;
        $('previous').disabled = page === 1;
        $('next').disabled = page >= pages;
        $('saved').setAttribute('aria-pressed', only);
        url();
    }
    function similar(m) {
        const buckets = Array.from({ length: 40 }, () => []);
        for (const o of meta) {
            if (o === m) continue;
            const score =
                10 * (m.style === o.style) +
                9 * (m.theme === o.theme) +
                5 * (m.title === o.title) +
                6 * (m.topic === o.topic) +
                3 * (m.size === o.size) +
                2 * (m.head === o.head) +
                2 * (m.shape === o.shape) +
                1 * (m.script === o.script);
            if (buckets[score].length < 40) buckets[score].push(o.i);
        }
        return buckets.reverse().flat().slice(0, 40);
    }
    const detail = dialog.querySelector('.details'),
        bar = node('div', '', 'previewBar'),
        caption = node('strong', 'Design preview'),
        back = node('button', '‹'),
        forward = node('button', '›'),
        zoom = node('button', '⤢');
    for (const [button, name] of [
        [back, 'Previous design'],
        [forward, 'Next design'],
        [zoom, 'Enlarge preview'],
    ]) {
        button.title = name;
        button.setAttribute('aria-label', name);
    }
    bar.append(caption, back, forward, zoom, $('close'));
    detail.before(bar);
    const pair = node('p');
    pair.id = 'fontPair';
    $('dimensions').after(pair);
    function zoomPreview() {
        const on = detail.classList.toggle('zoom');
        zoom.setAttribute('aria-pressed', String(on));
        zoom.setAttribute('aria-label', on ? 'Reduce preview' : 'Enlarge preview');
        dialog.scrollTop = 0;
    }
    $('hero').onclick = zoom.onclick = zoomPreview;
    function adjacent(step) {
        const idx = results.indexOf(current);
        if (!results.length) return;
        preview(results[(Math.max(0, idx) + step + results.length) % results.length]);
    }
    back.onclick = () => adjacent(-1);
    forward.onclick = () => adjacent(1);
    dialog.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            adjacent(e.key === 'ArrowLeft' ? -1 : 1);
        }
    });
    let outside = false;
    function backdrop(e) {
        const b = dialog.getBoundingClientRect();
        return (
            e.target === dialog &&
            (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
        );
    }
    dialog.addEventListener('pointerdown', (e) => {
        outside = e.button === 0 && backdrop(e);
    });
    dialog.addEventListener('click', (e) => {
        if (outside && backdrop(e)) dialog.close();
        outside = false;
    });
    function preview(i) {
        current = i;
        detail.classList.remove('zoom');
        zoom.setAttribute('aria-pressed', 'false');
        zoom.setAttribute('aria-label', 'Enlarge preview');
        const m = meta[i],
            t = D.themes[m.theme];
        $('family').textContent = m.style + ' / ' + m.shape;
        $('selectionTitle').textContent = m.title;
        $('subject').textContent = m.topic || m.name;
        pair.textContent =
            'Fonts · ' +
            [...new Set([m.head, m.script])]
                .map((s) => s.replaceAll('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase()))
                .join(' / ');
        back.disabled = forward.disabled = results.length < 2;
        $('dimensions').textContent =
            m.size + ' · ' + m.w + ' × ' + m.h + ' mm · ' + D.make(i).items.length + ' editable layers';
        $('palette').replaceChildren(
            ...t.slice(1, 4).map((color) => {
                const s = node('i');
                s.title = color;
                s.style.background = color;
                return s;
            }),
            node('span', t[0]),
        );
        $('use').href = editor + '?design=' + i;
        $('save').textContent = saved(i) ? 'Remove from saved' : 'Save design';
        $('share').textContent = 'Copy preview link';
        $('hero').dataset.id = i;
        $('hero').replaceChildren();
        paint($('hero'), i, true);
        clear('related');
        $('related').append(...similar(m).map(card));
        if (!dialog.open) dialog.showModal();
        dialog.scrollTop = 0;
        $('close').focus({ preventScroll: true });
        url();
    }
    $('save').onclick = () => toggle(current);
    $('share').onclick = async () => {
        try {
            await navigator.clipboard.writeText(location.href);
            $('share').textContent = 'Link copied';
        } catch {
            $('share').textContent = 'Copy the URL from the address bar';
        }
    };
    $('close').onclick = () => dialog.close();
    dialog.onclose = () => {
        menu.hidden = true;
        clear('related');
        $('hero').replaceChildren();
        url();
    };
    function reset() {
        clearTimeout(timer);
        page = 1;
        render();
    }
    $('filters').onsubmit = (e) => {
        e.preventDefault();
        reset();
    };
    $('filters').oninput = (e) => {
        clearTimeout(timer);
        timer = setTimeout(reset, e.target.id === 'q' ? 200 : 0);
    };
    $('filters').onreset = () => {
        only = false;
        $('sort').selectedIndex = 0;
        setTimeout(reset);
    };
    $('sort').onchange = reset;
    $('saved').onclick = () => {
        only = !only;
        reset();
    };
    function go(value) {
        page = Math.floor(value) || 1;
        render();
        $('filters').scrollIntoView({ block: 'start' });
    }
    $('number').onchange = (e) => go(+e.target.value);
    $('previous').onclick = () => go(page - 1);
    $('next').onclick = () => go(page + 1);
    const menu = $('galleryMenu');
    document.addEventListener(
        'contextmenu',
        (e) => {
            e.preventDefault();
            const tile = e.target.closest('.tile'),
                i = tile ? +tile.dataset.id : dialog.open ? current : null;
            menu.replaceChildren();
            (dialog.open ? dialog : document.querySelector('.tz')).append(menu);
            function action(label, fn) {
                const b = node('button', label);
                b.onclick = () => {
                    menu.hidden = true;
                    fn();
                };
                menu.append(b);
            }
            if (i !== null) {
                action('Preview design', () => preview(i));
                action(saved(i) ? 'Remove from saved' : 'Save design', () => toggle(i));
                action('Customize', () => location.assign(editor + '?design=' + i));
            }
            if (dialog.open) action('Close preview', () => dialog.close());
            else {
                action('Search designs', () => $('q').focus());
                action('Reset filters', () => $('filters').reset());
                action('Open editor', () => location.assign(editor));
            }
            menu.hidden = false;
            menu.style.left = Math.max(2, Math.min(innerWidth - menu.offsetWidth - 6, e.clientX)) + 'px';
            menu.style.top = Math.max(2, Math.min(innerHeight - menu.offsetHeight - 6, e.clientY)) + 'px';
            menu.firstChild.focus({ preventScroll: true });
        },
        true,
    );
    document.addEventListener(
        'pointerdown',
        (e) => {
            if (!menu.contains(e.target)) menu.hidden = true;
        },
        true,
    );
    document.addEventListener('keydown', (e) => {
        if (!menu.hidden && e.key === 'Escape') {
            e.preventDefault();
            menu.hidden = true;
        }
    });
    document.addEventListener('scroll', () => (menu.hidden = true), true);
    render();
    if (params.has('preview') && meta[+params.get('preview')]) preview(+params.get('preview'));
})();
