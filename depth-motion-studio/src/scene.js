'use strict';
// Kept self-contained so an exported scene needs no scripts, network or ML runtime.
function depthScene(out, photo, map, planes = 14) {
    const W = photo.width,
        H = photo.height,
        N = W * H,
        L = planes - 1,
        p = out.getContext('2d', { alpha: false }),
        layers = [];
    function canvas(w, h) {
        return Object.assign(document.createElement('canvas'), { width: w, height: h });
    }
    const src = photo.getContext('2d').getImageData(0, 0, W, H),
        colors = new Uint32Array(src.data.buffer),
        gray = map.getContext('2d').getImageData(0, 0, W, H).data;
    const ids = new Uint8Array(N),
        q = new Int32Array(N),
        dest = new Uint32Array(N),
        img = new ImageData(new Uint8ClampedArray(dest.buffer), W, H);
    let min = L,
        max = 0;
    for (let i = 0; i < N; i++) {
        const v = (ids[i] = Math.round((gray[4 * i] * L) / 255));
        if (v < min) min = v;
        if (v > max) max = v;
    }
    // Extend the far side of each depth discontinuity behind nearer samples.
    // This fills newly exposed strips without stretching the moving subject.
    for (let z = min; z <= max; z++) {
        dest.fill(0);
        let tail = 0,
            x0 = W,
            y0 = H,
            x1 = 0,
            y1 = 0;
        for (let i = 0; i < N; i++)
            if (ids[i] === z) {
                dest[i] = colors[i];
                const x = i % W,
                    y = (i / W) | 0;
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
                if (
                    (x && ids[i - 1] > z) ||
                    (x + 1 < W && ids[i + 1] > z) ||
                    ids[i - W] > z ||
                    ids[i + W] > z
                )
                    q[tail++] = i;
            }
        if (x0 > x1) continue;
        let head = 0,
            pad = z === min ? W + H : Math.ceil(Math.max(W, H) * 0.16);
        for (let step = 0; step < pad && head < tail; step++) {
            const end = tail;
            while (head < end) {
                const i = q[head++],
                    x = i % W;
                if (x && ids[i - 1] > z && !dest[i - 1]) {
                    dest[i - 1] = dest[i];
                    q[tail++] = i - 1;
                }
                if (x + 1 < W && ids[i + 1] > z && !dest[i + 1]) {
                    dest[i + 1] = dest[i];
                    q[tail++] = i + 1;
                }
                if (ids[i - W] > z && !dest[i - W]) {
                    dest[i - W] = dest[i];
                    q[tail++] = i - W;
                }
                if (ids[i + W] > z && !dest[i + W]) {
                    dest[i + W] = dest[i];
                    q[tail++] = i + W;
                }
            }
        }
        x0 = Math.max(0, x0 - pad);
        y0 = Math.max(0, y0 - pad);
        let layer = canvas(Math.min(W, x1 + pad + 1) - x0, Math.min(H, y1 + pad + 1) - y0);
        layer.getContext('2d').putImageData(img, -x0, -y0);
        layers.push({ layer, x0, y0, d: z / L });
    }
    function render(t, s, px = 0, py = 0) {
        const a = Math.PI * 2 * ((t % 1) * (s.reverse ? -1 : 1) + s.phase / 360),
            u = Math.sin(a),
            v = Math.cos(a);
        let x = u,
            y = v,
            k = (1 - v) / 2;
        switch (s.path) {
            case 'Slider':
                y = 0;
                break;
            case 'Crane':
                x = 0;
                y = u;
                break;
            case 'Diagonal':
                y = u;
                break;
            case 'Figure eight':
                y = Math.sin(2 * a);
                break;
            case 'Dolly in':
                x = y = 0;
                break;
            case 'Dolly out':
                x = y = 0;
                k = 1 - k;
                break;
            case 'Drift':
                x = 0.7 * u + 0.3 * Math.sin(2 * a);
                y = 0.75 * v - 0.25 * Math.cos(3 * a);
                break;
            case 'Still':
                x = y = k = 0;
                break;
        }
        const w = out.width,
            h = out.height,
            cover = Math.max(w / W, h / H),
            power = s.intensity / 100;
        const dx = ((x * s.travel + px * s.response) / 100) * power,
            dy = ((y * s.lift + py * s.response) / 100) * power;
        const angle = (u * s.roll * Math.PI) / 180,
            margin = s.safe
                ? (2 * (Math.max(s.travel, s.lift) + (s.pointer || s.tilt ? s.response : 0)) * power) / 100 +
                  ((s.roll * Math.PI) / 180) * Math.max(h / w, w / h) +
                  0.005
                : 0;
        const zoom = 1 + s.crop / 100 + margin;
        p.setTransform(1, 0, 0, 1, 0, 0);
        p.fillStyle = '#10141a';
        p.fillRect(0, 0, w, h);
        const grade = s.exposure !== 100 || s.contrast !== 100 || s.saturation !== 100 || s.mono || s.sepia;
        const filter =
            'brightness(' +
            s.exposure +
            '%) contrast(' +
            s.contrast +
            '%) saturate(' +
            s.saturation +
            '%) grayscale(' +
            s.mono +
            '%) sepia(' +
            s.sepia +
            '%)';
        for (const { layer, x0, y0, d } of layers) {
            const z = d - s.pivot / 100,
                scale = cover * (zoom + ((k * s.push) / 100) * (1 + z * 0.6 * power));
            p.setTransform(1, 0, 0, 1, w / 2, h / 2);
            p.rotate(angle);
            p.translate(dx * w * z, dy * h * z);
            p.scale(scale, scale);
            p.drawImage(
                layer,
                x0 - W / 2 + ((s.panX / 100) * (W - w / cover)) / 2,
                y0 - H / 2 + ((s.panY / 100) * (H - h / cover)) / 2,
            );
        }
        p.setTransform(1, 0, 0, 1, 0, 0);
        if (grade) {
            p.filter = filter;
            p.drawImage(out, 0, 0);
            p.filter = 'none';
        }
        if (s.shade) {
            let g = p.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
            g.addColorStop(0.36, '#0000');
            g.addColorStop(1, 'rgba(0,0,0,' + s.shade / 100 + ')');
            p.fillStyle = g;
            p.fillRect(0, 0, w, h);
        }
        if (s.bars) {
            p.fillStyle = '#000';
            p.fillRect(0, 0, w, (h * s.bars) / 100);
            p.fillRect(0, h - (h * s.bars) / 100, w, (h * s.bars) / 100);
        }
    }
    return {
        render,
        count: layers.length,
        dispose() {
            for (const l of layers) l.layer.width = 1;
            layers.length = 0;
        },
    };
}
function depthInput(target, change) {
    let start = null;
    const clamp = (n) => Math.max(-1, Math.min(1, n));
    function point(e) {
        let b = target.getBoundingClientRect();
        change(
            clamp(((e.clientX - b.left) * 2) / b.width - 1),
            clamp(((e.clientY - b.top) * 2) / b.height - 1),
            'pointer',
        );
    }
    target.addEventListener('pointermove', point);
    target.addEventListener('pointerleave', () => change(0, 0, 'pointer'));
    function tilt(e) {
        if (e.beta == null || e.gamma == null) return;
        start ??= [e.gamma, e.beta];
        let a = ((screen.orientation?.angle || 0) * Math.PI) / 180,
            x = e.gamma - start[0],
            y = e.beta - start[1];
        change(
            clamp((x * Math.cos(a) + y * Math.sin(a)) / 22),
            clamp((y * Math.cos(a) - x * Math.sin(a)) / 22),
            'tilt',
        );
    }
    return async (enable) => {
        window.removeEventListener('deviceorientation', tilt);
        start = null;
        if (!enable) return;
        if (!window.DeviceOrientationEvent || !window.isSecureContext)
            throw Error('Motion requires HTTPS and a compatible device.');
        if (
            DeviceOrientationEvent.requestPermission &&
            (await DeviceOrientationEvent.requestPermission()) !== 'granted'
        )
            throw Error('Motion permission denied.');
        window.addEventListener('deviceorientation', tilt);
    };
}
