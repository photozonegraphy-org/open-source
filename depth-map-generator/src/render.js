'use strict';
function depthRender() {
    const clamp = (v) => Math.max(0, Math.min(1, v));
    function palette(d, style) {
        if (style === 'Terrain')
            return [
                255 * clamp(2.7 * d - 1),
                255 * clamp(1.7 - Math.abs(3 * d - 1.6)),
                255 * clamp(1.3 - 1.9 * d),
            ];
        if (style === 'Heat')
            return [255 * clamp(2 * d), 255 * clamp(2 * d - 0.5), 255 * clamp(1 - Math.abs(3 * d - 0.4))];
        if (style === 'Contours')
            return [d * 255, d * 255, d * 255].map((x) => ((d * 16) % 1 < 0.08 ? 20 : x));
        return [d * 255, d * 255, d * 255];
    }
    function image(a, d, w, h, s, mode, quality) {
        const out = new Uint8ClampedArray(w * h * 4),
            far = s.far / 100,
            near = s.near / 100,
            feather = s.feather / 100;
        const dots = quality ? 64 : 18,
            dx = [],
            dy = [];
        for (let i = 0; i < dots; i++) {
            const phi = i * 2.39996323,
                r = Math.sqrt((i + 0.5) / dots),
                blades = Number(s.aperture);
            const scale = blades
                ? (r * Math.cos(Math.PI / blades)) /
                  Math.cos((phi % ((2 * Math.PI) / blades)) - Math.PI / blades)
                : r;
            dx.push(scale * Math.cos(phi));
            dy.push(scale * Math.sin(phi));
        }
        const light = (s.direction * Math.PI) / 180,
            lx = Math.cos(light),
            ly = Math.sin(light),
            fog = [1, 3, 5].map((i) => parseInt(s.tint.slice(i, i + 2), 16));
        for (let i = 0, k = 0; i < d.length; i++, k += 4) {
            const z = d[i],
                x = i % w,
                y = (i / w) | 0;
            out[k + 3] = 255;
            if (mode === 'Map' || mode === 'Overlay') {
                const c = palette(z, s.palette),
                    alpha = mode === 'Map' ? 1 : s.mix / 100;
                for (let j = 0; j < 3; j++) out[k + j] = a[k + j] * (1 - alpha) + c[j] * alpha;
                continue;
            }
            const keep = feather
                ? clamp(Math.min(z - far, near - z) / feather + 1)
                : +(z >= far && z <= near);
            if (mode === 'Mask' || mode === 'Cutout') {
                for (let j = 0; j < 3; j++) out[k + j] = mode === 'Mask' ? keep * 255 : a[k + j];
                if (mode === 'Cutout') out[k + 3] = keep * 255;
                continue;
            }
            const gx = d[i + (x < w - 1 ? 1 : 0)] - d[i - (x ? 1 : 0)],
                gy = d[i + (y < h - 1 ? w : 0)] - d[i - (y ? w : 0)];
            if (mode === 'Normals') {
                const X = (-gx * s.bump * w) / 100,
                    Y = (gy * s.bump * w) / 100,
                    L = Math.hypot(X, Y, 1);
                out[k] = 127.5 * (1 + X / L);
                out[k + 1] = 127.5 * (1 + Y / L);
                out[k + 2] = 127.5 * (1 + 1 / L);
                continue;
            }
            const delta = z - s.focus / 100,
                r =
                    ((s.blur * Math.min(w, h)) / 800) *
                    clamp((Math.abs(delta) - s.band / 100) * 2.7) *
                    ((s.side === 'Behind' && delta > 0) || (s.side === 'In front' && delta < 0) ? 0 : 1);
            let red = a[k],
                green = a[k + 1],
                blue = a[k + 2],
                weight = 1;
            if (r > 0.35) {
                for (let j = 0; j < dots; j++) {
                    const u = Math.round(x + r * dx[j]),
                        v = Math.round(y + r * dy[j]);
                    if (u < 0 || u >= w || v < 0 || v >= h) continue;
                    const index = v * w + u,
                        b = 4 * index;
                    // Reject taps across depth boundaries to reduce foreground bleed.
                    const distance = Math.abs(d[index] - z);
                    if (distance > 0.18) continue;
                    const l = (a[b] + a[b + 1] + a[b + 2]) / 765;
                    const q = (1 - clamp(distance * 5)) * (1 + (s.spark / 10) * Math.pow(l, 6));
                    red += q * a[b];
                    green += q * a[b + 1];
                    blue += q * a[b + 2];
                    weight += q;
                }
            }
            red /= weight;
            green /= weight;
            blue /= weight;
            const lum = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
            const sat = 1 + keep * (s.sat / 100 - 1),
                grade = keep * s.warm,
                brightness = 1 + (s.ev / 100) * keep;
            const mist = clamp((s.fog / 100) * Math.pow(1 - z, s.falloff / 100));
            const shade = 1 - (s.light / 100) * Math.tanh((gx * lx + gy * ly) * w * 0.15);
            out[k] = ((lum + (red - lum) * sat) * brightness + grade) * shade * (1 - mist) + fog[0] * mist;
            out[k + 1] = (lum + (green - lum) * sat) * brightness * shade * (1 - mist) + fog[1] * mist;
            out[k + 2] =
                ((lum + (blue - lum) * sat) * brightness - grade) * shade * (1 - mist) + fog[2] * mist;
        }
        return out;
    }
    // Orthographic height field with triangle rasterization and a per-pixel depth buffer.
    function mesh(a, d, w, h, s) {
        const out = new Uint8ClampedArray(w * h * 4),
            buffer = new Float32Array(w * h).fill(-Infinity);
        const stride = Math.max(1, Math.round(Math.max(w, h) / 260)),
            yaw = (s.yaw * Math.PI) / 180,
            pitch = (s.pitch * Math.PI) / 180,
            scale = s.zoom / 100;
        const cs = Math.cos(yaw),
            sn = Math.sin(yaw),
            ct = Math.cos(pitch),
            st = Math.sin(pitch);
        function point(x, y) {
            const i = y * w + x,
                z = ((d[i] - 0.5) * s.height * Math.min(w, h)) / 100,
                u = x - w / 2,
                v = y - h / 2,
                b = -u * sn + z * cs;
            return [
                (u * cs + z * sn) * scale + w / 2,
                (v * ct - b * st) * scale + h / 2,
                v * st + b * ct,
                i * 4,
            ];
        }
        function triangle(A, B, C) {
            const ux = B[0] - A[0],
                uy = B[1] - A[1],
                vx = C[0] - A[0],
                vy = C[1] - A[1],
                det = ux * vy - uy * vx;
            if (Math.abs(det) < 1e-6) return;
            const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]))),
                x1 = Math.min(w - 1, Math.floor(Math.max(A[0], B[0], C[0]))),
                y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))),
                y1 = Math.min(h - 1, Math.floor(Math.max(A[1], B[1], C[1])));
            const uz = (B[2] - A[2]) * scale,
                vz = (C[2] - A[2]) * scale,
                nx = uy * vz - uz * vy,
                ny = uz * vx - ux * vz;
            const shade = 0.54 + (0.46 * (det - 0.45 * nx - 0.65 * ny)) / Math.hypot(nx, ny, det);
            for (let y = y0; y <= y1; y++)
                for (let x = x0; x <= x1; x++) {
                    const u = ((x - A[0]) * vy - (y - A[1]) * vx) / det,
                        v = ((y - A[1]) * ux - (x - A[0]) * uy) / det,
                        t = 1 - u - v;
                    if (Math.min(t, u, v) < -1e-6) continue;
                    const z = t * A[2] + u * B[2] + v * C[2],
                        i = y * w + x;
                    if (z <= buffer[i]) continue;
                    buffer[i] = z;
                    for (let j = 0; j < 3; j++) {
                        let val =
                            s.surface === 'Clay'
                                ? [196, 210, 223][j]
                                : a[A[3] + j] * t + a[B[3] + j] * u + a[C[3] + j] * v;
                        out[4 * i + j] = s.surface === 'Wire' && Math.min(t, u, v) < 0.09 ? 40 : val * shade;
                    }
                    out[i * 4 + 3] = 255;
                }
        }
        for (let y = 0; y < h - 1; y += stride) {
            let A = point(0, y),
                C = point(0, Math.min(h - 1, y + stride));
            for (let x = stride; x < w - 1 + stride; x += stride) {
                let B = point(Math.min(w - 1, x), y),
                    D = point(Math.min(w - 1, x), Math.min(h - 1, y + stride));
                triangle(A, B, C);
                triangle(C, B, D);
                A = B;
                C = D;
            }
        }
        return out;
    }
    // Joint bilateral refinement. Weight nearby depths by spatial distance and source color.
    function refine(a, d, w, h) {
        const z = new Float32Array(d.length),
            step = Math.max(1, Math.round(Math.min(w, h) / 450));
        const range = Float32Array.from({ length: 766 }, (_, i) => Math.exp((-i * i) / 4608));
        for (let y = 0, i = 0; y < h; y++)
            for (let x = 0; x < w; x++, i++) {
                const p = 4 * i;
                let weight = 0,
                    total = 0;
                for (let j = -2; j <= 2; j++) {
                    const v = y + j * step;
                    if (v < 0 || v >= h) continue;
                    for (let k = -2; k <= 2; k++) {
                        const u = x + k * step;
                        if (u < 0 || u >= w) continue;
                        const n = v * w + u,
                            q = n * 4;
                        const diff =
                            Math.abs(a[p] - a[q]) +
                            Math.abs(a[p + 1] - a[q + 1]) +
                            Math.abs(a[p + 2] - a[q + 2]);
                        const alpha = range[diff] / (1 + 0.45 * (j * j + k * k));
                        weight += alpha;
                        total += alpha * d[n];
                    }
                }
                z[i] = total / weight;
            }
        return z;
    }
    return { image, mesh, refine };
}
function depthFilterWorker() {
    const render = depthRender();
    self.onmessage = ({ data: { a, d, w, h, s, mode } }) => {
        try {
            const pixels =
                mode === 'Refine'
                    ? render.refine(a, d, w, h)
                    : mode === '3D'
                      ? render.mesh(a, d, w, h, s)
                      : render.image(a, d, w, h, s, mode, true);
            postMessage({ pixels }, [pixels.buffer]);
        } catch (e) {
            postMessage({ error: e.message });
        }
    };
}
