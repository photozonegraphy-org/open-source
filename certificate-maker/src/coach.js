'use strict';
// All distances are measured on the current page, in 1200-unit document coordinates.
// Findings are advisory. No change is applied during inspection.
function certificateReview(doc, { box = (e) => e, isFrame, isRule, selected = -1 }) {
    const width = 1200,
        height = (width * doc.mh) / doc.mw,
        mm = doc.mw / width;
    const result = [],
        fmt = (v) => (Math.abs(v) * mm).toFixed(2) + ' mm';
    const unit = (d) => [Math.cos(d), Math.sin(d)];
    const axes = (a) => [unit(a), unit(a + Math.PI / 2)];
    function record(e, i) {
        const b = box(e, i),
            a = (e.angle * Math.PI) / 180,
            c = Math.abs(Math.cos(a)),
            s = Math.abs(Math.sin(a));
        const dx = (b.w * c + b.h * s) / 2,
            dy = (b.w * s + b.h * c) / 2;
        const label = e.logoLayer
            ? 'Logo'
            : e.signature
              ? 'Signature'
              : e.type === 'image'
                ? 'Image'
                : e.type === 'qr'
                  ? 'QR code'
                  : e.type === 'text'
                    ? '“' + e.txt.slice(0, 30) + '”'
                    : String(e.kind || 'Shape').split(' · ')[0];
        return {
            i,
            e,
            b,
            dx,
            dy,
            axes: axes(a),
            l: b.x - dx,
            r: b.x + dx,
            t: b.y - dy,
            bottom: b.y + dy,
            label: label + ' · layer ' + (i + 1),
        };
    }
    const layers = doc.items.map((e, i) => (e.hidden || !e.opacity ? null : record(e, i))).filter(Boolean);
    const priority = (l, n) => n + (l.i === selected ? 12 : 0);
    const editable = (l) => !l.e.locked && !l.e.group;
    const issue = (l, key, score, message, patch, action, category = 'Layout') => {
        result.push({
            i: l.i,
            key: key + '-' + l.i,
            score: priority(l, score),
            label: l.label,
            message,
            category,
            patch: editable(l) ? patch : null,
            action: editable(l) ? action : null,
        });
    };
    const foreground = layers.filter((l) => l.e.type === 'text' || l.e.type === 'image' || l.e.type === 'qr');
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
    const radius = (l, n) => (Math.abs(dot(l.axes[0], n)) * l.b.w + Math.abs(dot(l.axes[1], n)) * l.b.h) / 2;
    function overlaps(l, r) {
        if (l.r <= r.l || r.r <= l.l || l.bottom <= r.t || r.bottom <= l.t) return false;
        const delta = [l.b.x - r.b.x, l.b.y - r.b.y];
        return [...l.axes, ...r.axes].every((n) => Math.abs(dot(delta, n)) + 1 < radius(l, n) + radius(r, n));
    }
    const centers = foreground.filter((o) => o.e.type === 'text' && Math.abs(o.b.x - 600) * mm < 0.25);
    for (const l of layers) {
        const { b, e, dx, dy } = l;
        const rule = isRule(e),
            frame = isFrame(e);
        const bg = e.type === 'image' && b.w * b.h > width * height * 0.74;
        if (bg) continue;
        const visible = ['image', 'qr', 'text'].includes(e.type);
        const outside = [
            [-l.l, 'left'],
            [l.r - width, 'right'],
            [-l.t, 'top'],
            [l.bottom - height, 'bottom'],
        ].sort((a, b) => b[0] - a[0])[0];
        if (outside[0] * mm > 0.12 && (visible || rule || frame || selected === l.i)) {
            const move = (v, d, limit) => Math.max(d, Math.min(limit - d, v)) - v;
            issue(
                l,
                'clip',
                100,
                fmt(outside[0]) + ' extends past the ' + outside[1] + ' print edge.',
                dx <= 600 && dy <= height / 2
                    ? { x: e.x + move(b.x, dx, width), y: e.y + move(b.y, dy, height) }
                    : null,
                'Move inside page',
                'Print',
            );
        }
        const aligned = Math.round(e.angle / 90) * 90,
            d = e.angle - aligned;
        if ((rule || visible || frame) && Math.abs(d) >= 0.15 && Math.abs(d) <= 3.1) {
            const horizontal = (Math.abs(aligned) % 180 === 0) === b.w >= b.h;
            const diff = Math.abs(Math.sin((d * Math.PI) / 180)) * Math.max(b.w, b.h);
            const note = rule
                ? horizontal
                    ? ' The right end is ' + fmt(diff) + (d > 0 ? ' lower.' : ' higher.')
                    : ' The bottom end is ' + fmt(diff) + (d > 0 ? ' left.' : ' right.')
                : '';
            issue(
                l,
                'tilt',
                rule ? 95 : 85,
                Math.abs(d).toFixed(2) +
                    '° ' +
                    (d > 0 ? 'clockwise' : 'counterclockwise') +
                    ' from ' +
                    aligned +
                    '°.' +
                    note,
                { angle: aligned },
                'Straighten to ' + aligned + '°',
            );
        }
        if (e.type === 'qr' && b.w * mm < 16)
            issue(
                l,
                'qr',
                58,
                'This QR measures ' + fmt(b.w) + '. Test a printed copy at its final size.',
                null,
                null,
                'Print',
            );
        if (e.type === 'text' && e.txt && !e.txt.includes('{{') && b.h * mm < 1.3)
            issue(
                l,
                'small',
                54,
                'Rendered letters are only ' + fmt(b.h) + ' tall. Check readability at print size.',
                null,
                null,
                'Print',
            );
        if (
            (visible || rule) &&
            centers.length >= 2 &&
            Math.abs(b.x - 600) * mm >= 0.3 &&
            Math.abs(b.x - 600) * mm <= 2.5
        ) {
            issue(
                l,
                'center',
                62,
                fmt(b.x - 600) +
                    (b.x < 600 ? ' left' : ' right') +
                    ' of the shared center of ' +
                    centers.length +
                    ' text layers.',
                { x: e.x + 600 - b.x },
                'Match center',
            );
        }
        if (!visible || e.opacity < 60 || e.signature) continue;
        const others = foreground.filter(
            (r) =>
                r !== l &&
                !(e.group && r.e.group === e.group) &&
                r.e.opacity >= 60 &&
                r.b.w * r.b.h < width * height * 0.74,
        );
        const collision = others.find(
            (r) =>
                overlaps(l, r) &&
                (r.e.type === 'text' || r.e.type === 'qr') &&
                (e.type !== 'text' || (r.e.type === 'text' && r.i < l.i)),
        );
        if (collision) {
            const r = collision,
                gap = 1.8 / mm;
            const choices = [
                [r.l - l.r - gap, 0],
                [r.r - l.l + gap, 0],
                [0, r.t - l.bottom - gap],
                [0, r.bottom - l.t + gap],
            ];
            const clear = choices
                .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
                .find(([x, y]) => {
                    const shifted = {
                        ...l,
                        b: { ...b, x: b.x + x, y: b.y + y },
                        l: l.l + x,
                        r: l.r + x,
                        t: l.t + y,
                        bottom: l.bottom + y,
                    };
                    return (
                        shifted.l > 0 &&
                        shifted.r < width &&
                        shifted.t > 0 &&
                        shifted.bottom < height &&
                        !others.some((o) => overlaps(shifted, o))
                    );
                });
            issue(
                l,
                'overlap',
                91,
                'Its bounds overlap ' + r.label + '. Check the spacing.',
                clear ? { x: e.x + clear[0], y: e.y + clear[1] } : null,
                clear ? 'Move ' + fmt(Math.hypot(...clear)) + ' clear' : 'Inspect',
            );
        }
        if (e.type === 'image' || e.type === 'qr') {
            const anchor = others
                .filter(
                    (o) =>
                        o.e.type === e.type &&
                        Math.abs(o.b.y - b.y) * mm > 0.25 &&
                        Math.abs(o.b.y - b.y) * mm <= 2 &&
                        Math.abs(o.b.x - b.x) > 2 * dx &&
                        Math.abs(o.b.h - b.h) < 0.15 * b.h,
                )
                .sort((a, b) => Math.abs(a.b.y - b.y) - Math.abs(b.b.y - b.y))[0];
            if (anchor && (l.i === selected || (anchor.i < l.i && anchor.i !== selected)))
                issue(
                    l,
                    'row',
                    65,
                    'The center is ' +
                        fmt(anchor.b.y - b.y) +
                        (b.y > anchor.b.y ? ' below ' : ' above ') +
                        anchor.label +
                        '.',
                    { y: e.y + anchor.b.y - b.y },
                    'Align centers',
                );
        }
    }
    if (doc.rows.length > 1 && !layers.some((l) => l.e.txt?.includes('{{name}}')))
        result.push({
            key: 'batch',
            i: -1,
            score: 75,
            category: 'Automation',
            label: 'Recipient list',
            message: doc.rows.length + ' recipients but no visible name merge field.',
        });
    return result.sort((a, b) => b.score - a.score);
}
