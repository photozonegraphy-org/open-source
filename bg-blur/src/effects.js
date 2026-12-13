/*! PhotoZone Graphy Background Blur | MIT */
function photoZoneBlur() {
    'use strict';
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
        rad = (x) => (x * Math.PI) / 180;
    // Running sums with repeated edge pixels. Cost does not increase with radius.
    function box(input, w, h, r, passes) {
        let src = new Uint8ClampedArray(input),
            dst = new Uint8ClampedArray(src.length);
        function sweep(lines, length, stride, step) {
            for (let y = 0; y < lines; y++) {
                const start = y * stride;
                for (let c = 0; c < 4; c++) {
                    const offset = start + c;
                    let sum = 0;
                    for (let i = -r; i <= r; i++) sum += src[offset + clamp(i, 0, length - 1) * step];
                    for (let x = 0; x < length; x++) {
                        dst[offset + x * step] = sum / (2 * r + 1);
                        sum +=
                            src[offset + Math.min(length - 1, x + r + 1) * step] -
                            src[offset + Math.max(0, x - r) * step];
                    }
                }
            }
            const tmp = src;
            src = dst;
            dst = tmp;
        }
        for (let i = 0; i < passes; i++) {
            sweep(h, w, 4 * w, 4);
            sweep(w, h, 4, 4 * w);
        }
        return src;
    }
    function focus(w, h, s) {
        const alpha = new Uint8ClampedArray(w * h),
            a = rad(s.axis),
            cos = Math.cos(a),
            sin = Math.sin(a);
        const short = Math.min(w, h),
            r = Math.max(0.5, (short * s.zone) / 100),
            fall = Math.max(0.01, (short * s.transition) / 100);
        const pins = (s.pins.length ? s.pins : [[s.centerX, s.centerY]]).map(([x, y]) => [
            (w * x) / 100,
            (h * y) / 100,
        ]);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                let best = 0;
                for (const [cx, cy] of pins) {
                    const dx = x + 0.5 - cx,
                        dy = y + 0.5 - cy,
                        u = dx * cos + dy * sin,
                        v = dy * cos - dx * sin;
                    const d =
                        s.zoneType === 'tilt'
                            ? Math.abs(v)
                            : s.zoneType === 'linear'
                              ? v
                              : s.zoneType === 'square'
                                ? Math.max((Math.abs(u) * 100) / s.stretch, Math.abs(v))
                                : Math.sqrt(((u * 100) / s.stretch) ** 2 + v * v);
                    const t = clamp((d - r) / fall, 0, 1);
                    best = Math.max(best, 1 - t * t * (3 - 2 * t));
                }
                alpha[y * w + x] = 255 * best;
            }
        return alpha;
    }
    function aperture(shape, n) {
        const taps = [];
        // Low-discrepancy samples inside a shaped aperture.
        for (let i = 1; taps.length < n; i++) {
            const x = 2 * ((i * 0.754877666) % 1) - 1,
                y = 2 * ((i * 0.569840296) % 1) - 1;
            const d = x * x + y * y;
            if (
                shape === 'heart'
                    ? (d - 0.65) ** 3 + x * x * y * y * y > 0
                    : shape === 'hexagon'
                      ? Math.abs(x) > 0.866 || Math.abs(x) * 0.577 + Math.abs(y) > 1
                      : shape === 'star'
                        ? Math.sqrt(d) > 0.69 + 0.29 * Math.cos(5 * (Math.atan2(y, x) + Math.PI / 2))
                        : shape === 'ring'
                          ? d > 1 || d < 0.65
                          : d > 1
            )
                continue;
            taps.push([x, y]);
        }
        return taps;
    }
    function adjust(data, w, h, s, part, offset = 0, full = h) {
        if (s.target !== 'all' && s.target !== part) return data;
        if (
            s.brightness === 100 &&
            s.contrast === 100 &&
            s.saturation === 100 &&
            !(
                s.exposure ||
                s.clarity ||
                s.warmth ||
                s.grain ||
                s.vignette ||
                s.shadows ||
                s.highlights ||
                s.hue
            )
        )
            return data;
        const contrast = s.contrast / 100,
            exposure = (2 ** (s.exposure / 100) * s.brightness) / 100,
            sat = s.saturation / 100;
        const angle = rad(s.hue),
            co = Math.cos(angle),
            si = Math.sin(angle),
            temp = s.warmth * 0.8;
        const detail = s.clarity ? box(data, w, h, 1, 1) : null;
        for (let i = 0; i < w * h; i++) {
            const k = i * 4,
                r = data[k],
                g = data[k + 1],
                b = data[k + 2];
            const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            const u = (b - l) * sat,
                v = (r - l) * sat;
            const R = u * si + v * co,
                B = u * co - v * si,
                G = -(0.2126 * R + 0.0722 * B) / 0.7152;
            const shade = l / 255;
            const tone =
                ((l - 127.5) * contrast + 127.5) * exposure +
                s.shadows * (1 - shade) ** 2 +
                s.highlights * shade ** 2;
            const vignette =
                1 -
                (s.vignette / 100) *
                    Math.min(
                        1,
                        2 *
                            ((((i % w) + 0.5) / w - 0.5) ** 2 +
                                ((Math.floor(i / w) + offset + 0.5) / full - 0.5) ** 2),
                    );
            const grain = s.grain * ((Math.imul(i + offset * w + 1, 2654435761) >>> 16) / 65535 - 0.5);
            const scale = contrast * exposure;
            data[k] = (tone + R * scale + temp) * vignette + grain;
            data[k + 1] = (tone + G * scale) * vignette + grain;
            data[k + 2] = (tone + B * scale - temp) * vignette + grain;
            if (detail)
                for (let c = 0; c < 3; c++)
                    data[k + c] += (((c === 0 ? r : c === 1 ? g : b) - detail[k + c]) * s.clarity) / 100;
        }
        return data;
    }
    function effect(data, w, h, s, mask) {
        const type = s.effect,
            amount = s.strength / 100,
            protect = s.protect === 'on' && mask;
        const radius = Math.max(1, Math.round((Math.max(w, h) * s.radiusBlur) / 1440));
        const out = new Uint8ClampedArray(data.length);
        if (!s.radiusBlur || !s.strength) return new Uint8ClampedArray(data);
        // Normalize by surviving coverage so protected subject colors don't bleed into the backdrop.
        const weighted = new Uint8ClampedArray(data.length);
        for (let i = 0; i < w * h; i++) {
            const p = i * 4,
                a = (data[p + 3] / 255) * (protect ? 1 - mask[i] / 255 : 1);
            for (let c = 0; c < 3; c++) weighted[p + c] = data[p + c] * a;
            weighted[p + 3] = 255 * a;
        }
        const soft = ['gaussian', 'box', 'glow', 'frost', 'double', 'bokeh'].includes(type)
            ? box(
                  weighted,
                  w,
                  h,
                  type === 'bokeh' || type === 'frost' ? Math.max(1, Math.round(radius / 5)) : radius,
                  type === 'box' ? 1 : 3,
              )
            : null;
        const theta = rad(s.direction),
            cs = Math.cos(theta),
            sn = Math.sin(theta),
            cx = (w * s.originX) / 100,
            cy = (h * s.originY) / 100;
        const N = Number(s.samples),
            taps = type === 'bokeh' ? aperture(s.shape, N) : [];
        const curve = [];
        for (let k = 0; k < N; k++) {
            const t = (k / (N - 1)) * 2 - 1,
                d = t * s.radiusBlur * 0.004;
            curve.push([Math.cos(d), Math.sin(d), t * radius * 2 * cs, t * radius * 2 * sn, d]);
        }
        const block = Math.max(2, radius * 2);
        if (type === 'pixel') {
            for (let y = 0; y < h; y += block)
                for (let x = 0; x < w; x += block) {
                    const bottom = Math.min(h, y + block),
                        right = Math.min(w, x + block),
                        sum = [0, 0, 0, 0];
                    for (let j = y; j < bottom; j++)
                        for (let i = x; i < right; i++)
                            for (let c = 0; c < 4; c++) sum[c] += weighted[(j * w + i) * 4 + c];
                    for (let j = y; j < bottom; j++)
                        for (let i = x; i < right; i++) {
                            const p = 4 * (j * w + i);
                            for (let c = 0; c < 3; c++)
                                out[p + c] = sum[3]
                                    ? data[p + c] * (1 - amount) + (amount * 255 * sum[c]) / sum[3]
                                    : data[p + c];
                            out[p + 3] = data[p + 3];
                        }
                }
            return out;
        }
        const input = soft || weighted;
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const p = 4 * (y * w + x),
                    u = x - cx,
                    v = y - cy;
                let red = 0,
                    green = 0,
                    blue = 0,
                    total = 0;
                if (soft && type !== 'bokeh') {
                    let q = p;
                    if (type === 'frost') {
                        const seed = Math.imul(p + 1, 1597334677) >>> 0;
                        q =
                            4 *
                            (clamp(x + Math.round(((seed & 65535) / 32768 - 1) * radius), 0, w - 1) +
                                w * clamp(y + Math.round(((seed >>> 16) / 32768 - 1) * radius), 0, h - 1));
                    }
                    red = input[q];
                    green = input[q + 1];
                    blue = input[q + 2];
                    total = input[q + 3];
                } else {
                    for (let k = 0; k < N; k++) {
                        const t = curve[k];
                        let xx = x,
                            yy = y;
                        switch (type) {
                            case 'bokeh':
                                xx += taps[k][0] * 2 * radius;
                                yy += taps[k][1] * 2 * radius;
                                break;
                            case 'motion':
                                xx += t[2];
                                yy += t[3];
                                break;
                            case 'spin':
                                xx = cx + t[0] * u - t[1] * v;
                                yy = cy + t[1] * u + t[0] * v;
                                break;
                            case 'zoom':
                                xx += u * t[4];
                                yy += v * t[4];
                                break;
                            case 'twist':
                                xx = cx + (t[0] * u - t[1] * v) * (1 + t[4]);
                                yy = cy + (t[1] * u + t[0] * v) * (1 + t[4]);
                                break;
                            case 'cross':
                                xx += k % 2 ? t[2] : -t[3];
                                yy += k % 2 ? t[3] : t[2];
                                break;
                        }
                        const q = 4 * (clamp(Math.round(yy), 0, h - 1) * w + clamp(Math.round(xx), 0, w - 1));
                        const weight =
                            type === 'bokeh' &&
                            input[q + 3] &&
                            (Math.max(input[q], input[q + 1], input[q + 2]) * 255) / input[q + 3] >
                                s.threshold
                                ? 1 + s.boost / 10
                                : 1;
                        red += weight * input[q];
                        green += weight * input[q + 1];
                        blue += weight * input[q + 2];
                        total += weight * input[q + 3];
                    }
                }
                for (let c = 0; c < 3; c++) {
                    const a = data[p + c];
                    let b = total > 1 ? (255 * (c === 0 ? red : c === 1 ? green : blue)) / total : a;
                    if (type === 'glow') b = 255 - ((255 - a) * (255 - b)) / 255;
                    if (type === 'double') b = 0.45 * a + 0.55 * b;
                    out[p + c] = a + (b - a) * amount;
                }
                out[p + 3] = data[p + 3];
            }
        return out;
    }
    function process({ data, mask, w, h, s }) {
        const blur = adjust(effect(data, w, h, s, mask), w, h, s, 'blur');
        return { blur, sharp: adjust(data, w, h, s, 'sharp') };
    }
    if (typeof module === 'object' && module.exports)
        module.exports = { box, focus, effect, adjust, process, aperture };
    else if (typeof document !== 'undefined') window.PZBlur = { box, focus, effect, adjust, process };
    else
        self.onmessage = ({ data }) => {
            try {
                const result = process(data);
                self.postMessage(result, [result.sharp.buffer, result.blur.buffer]);
            } catch (e) {
                self.postMessage({ error: e.message });
            }
        };
}
photoZoneBlur();
