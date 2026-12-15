'use strict';
function certArt(kind, w, h) {
    const paths = [],
        pi = Math.PI,
        T = pi * 2,
        n = (v) => Math.round(v * 1000) / 1000,
        xy = (x, y) => n(x * w) + ' ' + n(y * h),
        line = (points) => points.map(([x, y], i) => (i ? 'L' : 'M') + xy(x, y)).join(''),
        ring = (r, count = 96, inner = r, phase = -pi / 2, cx = 0, cy = 0) =>
            Array.from({ length: count }, (_, i) => {
                let t = (T * i) / count + phase,
                    k = i % 2 ? inner : r;
                return [cx + Math.cos(t) * k, cy + Math.sin(t) * k];
            }),
        poly = (ps) => paths.push([line(ps) + 'Z', true]),
        stroke = (ps, width = 1.7) => paths.push([line(ps), false, width]),
        box = [
            [-0.5, -0.5],
            [0.5, -0.5],
            [0.5, 0.5],
            [-0.5, 0.5],
        ],
        loop = (r, t = 1.6) => stroke(ring(r, 96).concat([[0, -r]]), t);
    const spec = CertDesign.ornaments.get(kind);
    if (spec?.science) {
        const { science: mark, finish } = spec;
        const unit = Math.min(w, h),
            part = (finish - 1) % 14,
            detail = Math.floor((finish - 1) / 14);
        const zoom = finish ? (part === 2 ? 0.48 : part >= 8 ? 0.53 : 0.61) : 0.97;
        for (const [d, fill] of mark.paths) {
            let index = 0;
            const path = d.replace(/-?\d+(?:\.\d+)?/g, (value) =>
                String(n((+value * zoom * (index++ % 2 ? h : w)) / 100)),
            );
            paths.push([path, fill, fill ? 0 : Math.max(0.3, unit * 0.022 * zoom)]);
        }
        if (!finish) return paths;
        const sides = [72, 4, 4, 5, 6, 8, 10, 12, 16, 24, 32, 40, 52, 64][part],
            angle = part === 1 ? pi / 4 : part === 4 ? 0 : -pi / 2;
        const inner = part === 12 ? 0.93 : part === 13 ? 0.74 : part >= 8 ? 0.82 : 1;
        const width = Math.max(0.25, unit * 0.012);
        const contour = (radius, weight = 1) => {
            const r = radius * (part === 1 ? 1.38 : 1),
                points = ring(r, sides, r * inner, angle);
            stroke([...points, points[0]], width * weight);
        };
        contour(detail === 5 ? 0.407 : 0.477);
        if (detail === 1) contour(0.437, 0.65);
        if (detail >= 2) {
            const amount = [0, 0, 4, 24, 8, 32, 4][detail];
            for (let j = 0; j < amount; j++) {
                const a = (T * j) / amount + pi / 4,
                    rad = (r) => [r * Math.cos(a), r * Math.sin(a)];
                if (detail === 2 || detail === 5) {
                    const [x, y] = rad(detail === 5 ? 0.469 : 0.37);
                    poly(ring(detail === 5 ? 0.009 : 0.017, 8, detail === 5 ? 0.009 : 0.017, 0, x, y));
                } else if (detail === 6) {
                    stroke(
                        Array.from({ length: 11 }, (_, i) => [
                            0.36 * Math.cos(a + (i - 5) * 0.074),
                            0.36 * Math.sin(a + (i - 5) * 0.074),
                        ]),
                        width,
                    );
                } else stroke([rad(0.343), rad(detail === 4 && j % 2 ? 0.427 : 0.38)], width * 0.85);
            }
        }
        return paths;
    }
    if (spec?.symbol) {
        const square = kind === 'PhotoZone Graphy icon';
        const raw = certificateSymbols[square ? 'PhotoZone Graphy logo' : kind];
        if (square) poly(box);
        const d = raw
            .map(
                ([cmd, ...v]) =>
                    cmd +
                    v
                        .map((p, j) => n(p * (j % 2 ? h * (square ? 0.235 : 1) : w * (square ? 0.87 : 1))))
                        .join(' '),
            )
            .join('');
        paths.push([
            d,
            kind !== 'Telegram icon',
            kind === 'Telegram icon' ? Math.min(w, h) / 14 : 0,
            square ? '#ffffff' : undefined,
        ]);
        return paths;
    }
    if (spec?.style !== undefined) {
        const { style, v } = spec;
        const no = v % 10,
            depth = Math.floor(v / 10) % 10,
            order = Math.floor(v / 100) % 10,
            detail = Math.floor(v / 1000);
        const count = 6 + 2 * no,
            delta = 0.005 + depth * 0.00135,
            inner = 0.23 + order * 0.016,
            phase = detail * 0.052;
        const accent = ['#ab7731', '#23689c', '#367364', '#974658', '#5c6282'][style % 5];
        const trace = (pts, size = 1.1, color) => paths.push([line(pts), false, size, color]);
        const close = (ps, size = 1.2, c) => trace([...ps, ps[0]], size, c);
        const seq = (q, fn) => Array.from({ length: q }, (_, j) => fn(j));
        const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
        if (style < 4) {
            const inset = 0.013 + 0.0014 * order,
                edge = 0.499 - inset;
            const frame = (a, size, c) =>
                close(
                    box.map(([x, y]) => [x * a * 2, y * a * 2]),
                    size,
                    c,
                );
            frame(0.497, 1.2 + style * 0.45);
            frame(edge - 0.018 - delta, 1, accent);
            if (style % 2 === 0) frame(0.492, 0.9, accent);
            for (let s = 0; s < 4; s++) {
                const pos = (u, y) => {
                    const x = (u - 0.5) * 1.85 * edge;
                    return [
                        [x, -y],
                        [y, x],
                        [-x, y],
                        [-y, -x],
                    ][s];
                };
                const y = edge - 0.007;
                const length = style === 2 ? 10 : 4;
                const points = seq(count * length + 1, (j) => {
                    const t = (j % length) / length;
                    const relief =
                        style === 0
                            ? Math.sin(T * t)
                            : style === 1
                              ? 1 - 4 * Math.abs(t - 0.5)
                              : style === 2
                                ? 2 * Math.sin(pi * t) - 1
                                : t === 0
                                  ? 1
                                  : -0.65;
                    return pos(j / (length * count), y + relief * delta * 0.74);
                });
                trace(points, 1.15, style === 3 ? accent : undefined);
                if (style === 1 || style === 3)
                    trace(
                        points.map((p, j) =>
                            pos(j / (length * count), y - delta * 0.58 * Math.cos((j * pi) / 2)),
                        ),
                        0.95,
                        accent,
                    );
                const x = s < 2 ? 1 : -1,
                    b = s === 1 || s === 2 ? 1 : -1,
                    sz = 0.011 + 0.0014 * detail;
                const corner = (u, v) => [x * (edge + u * sz), b * (edge + v * sz)];
                close([corner(0, -1), corner(0.7, 0), corner(0, 0.7), corner(-1, 0)], 1.6, accent);
            }
        } else if (style < 6) {
            const n = count + order + 1,
                wide = 0.33 - 0.012 * order,
                rise = 0.11 + 0.016 * depth;
            for (let dir of [-1, 1])
                trace(
                    seq(n * 8 + 1, (j) => [
                        j / (8 * n) - 0.5,
                        dir * (wide + rise * 0.5 * Math.cos((T * j) / 8 + phase)),
                    ]),
                    1.3,
                    dir === 1 ? accent : undefined,
                );
            for (let j = 0; j < n; j++) {
                const x = (j + 0.5) / n - 0.5;
                const pts = ring(rise, style === 4 ? 4 : 8, rise * 0.66, phase).map(([u, y]) => [
                    x + u / n,
                    y,
                ]);
                close(pts, 1, j % 2 ? accent : undefined);
            }
        } else {
            const q = count + style - 6,
                spin = phase + style * 0.078;
            const r = 0.438 + depth * 0.005;
            const wave = seq(q * 6, (j) => {
                const a = (j * T) / (6 * q) + spin;
                const rad = [
                    j % 6 === 0 ? r : inner,
                    j % 3 ? r : inner,
                    inner + (r - inner) * Math.abs(Math.sin((pi * j) / 6)),
                    j % 2 ? r : inner,
                    inner + ((r - inner) * (j % 6)) / 5,
                    inner + (r - inner) * (0.5 + 0.5 * Math.cos((T * j) / 6)),
                ][style - 6];
                return polar(a, rad);
            });
            close(wave, 1.36);
            close(ring(inner * 0.82, 48, inner * 0.82, 0), 1.35, accent);
            for (let i = 0; i < q; i++) {
                const a = (T * i) / q + spin;
                trace(
                    [
                        polar(a - 0.26 / q, 0.082),
                        polar(a + phase, 0.122 + depth * 0.006),
                        polar(a + 0.33 / q, inner * 0.75),
                    ],
                    1,
                    i % 2 ? undefined : accent,
                );
            }
            if (style === 6 || style === 9) close(ring(0.494, 64), 1.1);
        }
        return paths;
    }
    if (spec) {
        const { family: f, v } = spec,
            m = v % 5,
            k = Math.floor(v / 5),
            count = 3 + m,
            spikes = 5 + v;
        const accent = ['#c77b25', '#118b82', '#bb4774', '#5378ce', '#7751b9'][m],
            light = ['#f7c958', '#76d4bf', '#f7adc1', '#8cd2ff', '#c9abff'][m];
        const sample = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / n, i));
        const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
        const rot = (ps, a) =>
            ps.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
        const fill = (ps, c) => paths.push([line(ps) + 'Z', true, 0, c]);
        const dot = (x, y, r, c) => fill(ring(r, 24, r, 0, x, y), c);
        const wheel = (n, fn) => {
            for (let i = 0; i < n; i++) fn((i * T) / n - pi / 2, i);
        };
        const draw = (ps, c, t) => paths.push([line(ps), false, t, c]);
        const d = 0.06 + 0.021 * k;
        if (spec.series != null) {
            const s = spec.series,
                N = 3 + f,
                phase = (v % 5) * 0.068,
                depth = 0.12 + 0.052 * k;
            const colors = [null, accent, light];
            const points = (n, fn) => sample(n, (t) => fn(t * T));
            const petal = (ps) => wheel(N, (a, i) => fill(rot(ps, a), colors[i % 3]));
            if (s >= 20) {
                const style = s - 20,
                    turn = style % 8,
                    tier = Math.floor(style / 8),
                    a = phase + tier * 0.026;
                const points = sample(180, (t) =>
                    polar(
                        0.32 +
                            (0.06 + k * 0.013) * Math.cos(N * t * T + a * 11) +
                            0.032 * Math.cos((tier + 2) * T * t + style * 0.51),
                        T * t,
                    ),
                );
                if (turn % 2 === 0) fill(points);
                else draw(points.concat([points[0]]), null, 1.4 + tier * 0.32);
                wheel(N, (u, i) => {
                    const theta = u + style * 0.021;
                    const hue = colors[(i + turn) % 3];
                    if (turn < 2)
                        fill(
                            rot(
                                [
                                    [0.12, 0],
                                    [0.304, 0.043],
                                    [0.466, a * 0.119],
                                    [0.26, -0.04],
                                ],
                                theta,
                            ),
                            hue,
                        );
                    else if (turn < 4)
                        draw(
                            rot(
                                [
                                    [0.1, 0.01],
                                    [0.251, a * 0.15],
                                    [0.443, -0.09],
                                    [0.357, 0.018],
                                ],
                                theta,
                            ),
                            hue,
                            2,
                        );
                    else if (turn < 6)
                        fill(
                            ring(
                                0.048 + 0.007 * k,
                                3 + tier,
                                0.048 + 0.007 * k,
                                theta,
                                ...polar(0.402, theta),
                            ),
                            hue,
                        );
                    else {
                        draw([polar(0.121, theta), polar(0.454, theta + a * 0.42)], hue, 1.75);
                        dot(...polar(0.447, theta + a * 0.42), 0.026, light);
                    }
                });
                fill(ring(0.126, 2 * (tier + 4), 0.074, style * 0.15 + phase), accent);
                dot(0, 0, 0.027 + 0.003 * k, light);
                return paths;
            }
            if (s >= 10) {
                const spin = phase + f * 0.007,
                    radius = 0.42 - 0.015 * k;
                const inkAt = (i) => colors[(i + k) % 3];
                switch (s) {
                    case 10:
                        for (let j = 0; j < 3; j++)
                            draw(
                                sample(241, (t) =>
                                    polar(
                                        0.29 +
                                            j * 0.046 +
                                            0.062 * Math.sin(T * N * t + j + phase * 10) +
                                            0.024 * Math.sin(T * t * (k + 2)),
                                        T * t,
                                    ),
                                ),
                                colors[j],
                                1.35,
                            );
                        break;
                    case 11:
                        wheel(N, (a, i) =>
                            fill(
                                rot(
                                    [
                                        [depth * 0.55, 0],
                                        [0.448, -0.09],
                                        [0.41, phase * 0.34],
                                        [0.33, 0.095],
                                        [0.24, 0.065],
                                    ],
                                    a + spin,
                                ),
                                inkAt(i),
                            ),
                        );
                        dot(0, 0, 0.042, accent);
                        break;
                    case 12:
                        for (let j = 0; j < 3; j++)
                            draw(
                                sample(151, (t) => [
                                    0.94 * t - 0.47,
                                    0.18 * (j - 1) +
                                        0.109 *
                                            Math.sin(T * (f + 2) * t + phase * 12 + j * 0.33) *
                                            Math.cos(pi * (k + 1) * t),
                                ]),
                                colors[j],
                                2,
                            );
                        break;
                    case 13:
                        for (let j = 0; j < 4; j++)
                            draw(
                                sample(
                                    81,
                                    (t) =>
                                        rot(
                                            [
                                                [
                                                    radius * (1 - j * 0.16) * Math.cos(T * t),
                                                    (0.18 + phase * 0.5) * Math.sin(T * t),
                                                ],
                                            ],
                                            (j * pi) / 4 + f * 0.039,
                                        )[0],
                                ),
                                inkAt(j),
                                1.55,
                            );
                        break;
                    case 14:
                        wheel(N, (a, i) => {
                            const c = polar(0.33 + phase * 0.23, a);
                            fill(ring(0.088, 3 + k, 0.088, a + spin, ...c), inkAt(i));
                        });
                        poly(ring(0.15, N, 0.15, spin));
                        break;
                    case 15:
                        for (let j = 0; j < 3; j++)
                            draw(
                                sample(160, (t) =>
                                    polar(
                                        0.052 + t * (0.375 + phase * 0.14),
                                        T * ((N + 1) * 0.225 * t + j / 3) + depth,
                                    ),
                                ),
                                colors[j],
                                2,
                            );
                        break;
                    case 16:
                        wheel(N, (a, i) => {
                            const tip = polar(radius, a + phase);
                            draw([polar(0.09, a), tip, polar(0.21, a + pi / N)], inkAt(i), 1.7);
                            dot(...tip, 0.025, accent);
                        });
                        break;
                    case 17:
                        for (let j = 0; j < 4; j++)
                            draw(
                                sample(161, (t) => [
                                    t - 0.5,
                                    (j - 1.5) * 0.15 +
                                        (0.049 + k * 0.012) *
                                            Math.asin(Math.sin(T * N * t + j * phase + spin)),
                                ]),
                                inkAt(j),
                                2,
                            );
                        break;
                    case 18:
                        wheel(N, (a, i) => {
                            const p = polar(0.35, a + phase);
                            fill(ring(0.11, (N % 6) + 4, 0.11, a, ...p), inkAt(i));
                            dot(...p, 0.024 + k * 0.009, light);
                        });
                        dot(0, 0, 0.102 + phase * 0.16);
                        break;
                    case 19:
                        for (let i = 0; i < N + 7; i++) {
                            const t = i / (N + 7),
                                a = t * T;
                            draw(
                                [
                                    polar(0.155 + depth * 0.24, a),
                                    polar(0.39 + 0.07 * Math.cos(3 * a + phase * 12), a + spin),
                                ],
                                inkAt(i),
                                3.4,
                            );
                        }
                        break;
                }
                return paths;
            }
            switch (s) {
                case 0:
                    for (let j = 0; j < 3; j++)
                        draw(
                            sample(201, (t) =>
                                polar(
                                    0.285 +
                                        0.036 * j +
                                        (0.08 + d * 0.26) * Math.cos(T * t * N + j * 0.6 + phase * 4),
                                    T * t,
                                ),
                            ),
                            colors[j],
                            1.1 + k * 0.32,
                        );
                    break;
                case 1:
                    wheel(N, (a, i) =>
                        draw(
                            sample(25, (t) => polar(0.13 + depth * t, t * (0.7 + phase * 5) + a)),
                            colors[i % 3],
                            1.7 + m * 0.32,
                        ),
                    );
                    dot(0, 0, 0.088, light);
                    break;
                case 2:
                    petal([
                        [depth, 0],
                        [0.31, -0.09],
                        [0.485, phase * 0.34],
                        [0.36, 0.024],
                        [0.28, 0.088],
                    ]);
                    dot(0, 0, 0.078, accent);
                    break;
                case 3:
                    poly(ring(0.486, N * 2, 0.22 + d, phase));
                    fill(ring(0.249, N, 0.249, -phase), light);
                    fill(ring(0.132, 6 + 2 * k, 0.053, phase), accent);
                    break;
                case 4:
                    for (let j = 0; j < 3; j++)
                        draw(
                            sample(151, (t) => [
                                t - 0.5,
                                (0.115 + 0.02 * k) * Math.sin(t * N * pi + phase * 8 + j * 0.7) +
                                    0.14 * (j - 1),
                            ]),
                            colors[j],
                            1.7 + k * 0.38,
                        );
                    break;
                case 5:
                    petal(
                        points(30, (t) => [
                            0.269 + 0.2 * Math.cos(t),
                            (0.034 + d * 0.44) * Math.sin(t) + phase * 0.19 * Math.cos(2 * t),
                        ]),
                    );
                    dot(0, 0, 0.11 + phase * 0.21, accent);
                    break;
                case 6:
                    wheel(N, (a, i) => {
                        const ps = rot(
                            sample(39, (t) => [0.449 * Math.cos(T * t), depth * 0.68 * Math.sin(T * t)]),
                            a / 2 + phase,
                        );
                        draw(ps, colors[i % 3], 1.3);
                        dot(...ps[0], 0.019 + 0.004 * k, light);
                    });
                    break;
                case 7:
                    wheel(N, (a, i) => {
                        const b = a + T / N,
                            z = polar(depth, a + phase);
                        fill([polar(0.47, a), z, polar(0.47, b)], colors[i % 3]);
                        draw([z, [0, 0]], accent, 1.6);
                    });
                    break;
                case 8:
                    wheel(N, (a, i) => {
                        draw([polar(depth, a), polar(0.447, a + phase)], colors[i % 3], 2);
                        fill(ring(0.034, 4, 0.034, a, ...polar(0.45, a + phase)), accent);
                    });
                    break;
                case 9:
                    wheel(N, (a, i) => {
                        const r = 0.314 + phase * 0.28;
                        dot(...polar(r, a), 0.045 + 0.014 * k, colors[i % 3]);
                        dot(...polar(0.172, a + 0.22), 0.032, accent);
                    });
                    dot(0, 0, 0.07 + phase * 0.12);
                    break;
            }
            return paths;
        }
        switch (f) {
            case 0:
                wheel(count, (a, i) =>
                    fill(
                        rot(
                            sample(32, (t) => [
                                0.263 + 0.225 * Math.cos(T * t),
                                d * Math.sin(T * t) * (1 + 0.35 * Math.cos(T * t)),
                            ]),
                            a,
                        ),
                        i % 2 ? accent : null,
                    ),
                );
                dot(0, 0, 0.095, light);
                break;
            case 1:
                wheel(spikes, (a, i) =>
                    fill(
                        [polar(0.21, a), polar(0.49, a + 0.9 / spikes), polar(0.21, a + 4 / spikes)],
                        i % 2 ? accent : null,
                    ),
                );
                dot(0, 0, 0.19, light);
                break;
            case 2:
                wheel(count, (a, i) => {
                    fill(
                        rot(
                            [
                                [0, 0],
                                [0.49, 0],
                                [0.13, d],
                            ],
                            a,
                        ),
                    );
                    fill(
                        rot(
                            [
                                [0, 0],
                                [0.49, 0],
                                [0.13, -d],
                            ],
                            a,
                        ),
                        accent,
                    );
                });
                dot(0, 0, 0.04, light);
                break;
            case 3:
                poly(ring(0.5, spikes * 2, 0.412));
                fill(ring(0.36), accent);
                fill(ring(0.27, 2 * count, 0.119), light);
                break;
            case 4:
                wheel(count + 2, (a, i) =>
                    fill(
                        rot(
                            [
                                [0, 0],
                                [0.41, -d],
                                [0.47, 0.032],
                                [0.28, d],
                            ],
                            a,
                        ),
                        [null, accent, light][i % 3],
                    ),
                );
                break;
            case 5:
                wheel(count, (a, i) =>
                    draw(
                        rot(
                            sample(65, (t) => [0.482 * Math.cos(T * t), d * Math.sin(T * t)]),
                            a / 2,
                        ),
                        i % 2 ? accent : null,
                        1.6,
                    ),
                );
                dot(0, 0, 0.067, light);
                break;
            case 6:
                for (let j = 0; j < 3; j++)
                    draw(
                        sample(145, (t) =>
                            polar(0.285 + 0.047 * j + d * 0.73 * Math.sin(T * t * (count + 3) + j), T * t),
                        ),
                        [null, accent, light][j],
                        1.7,
                    );
                dot(0, 0, d);
                break;
            case 7:
                wheel(count, (a, i) => {
                    fill(
                        [polar(0.49, a), polar(0.49, a + T / count), polar(0.13 + k * 0.035, a + 0.3)],
                        i % 2 ? accent : null,
                    );
                    fill([[0, 0], polar(0.49, a), polar(0.13 + k * 0.035, a + 0.3)], light);
                });
                break;
            case 8:
                wheel(spikes, (a, i) =>
                    fill(
                        rot(
                            [
                                [0.01, 0],
                                [0.323, -0.043],
                                [0.493, 0],
                                [0.288, 0.04],
                            ],
                            a,
                        ),
                        i % 3 ? null : accent,
                    ),
                );
                dot(0, 0, 0.102, light);
                break;
            case 9:
                wheel(count, (a, i) => {
                    draw([[0, 0], polar(0.49, a)], null, 2);
                    for (let j = 0; j <= k; j++) {
                        const x = 0.39 - j * 0.066;
                        draw(
                            rot(
                                [
                                    [x + 0.056, -0.055],
                                    [x, 0],
                                    [x + 0.056, 0.055],
                                ],
                                a,
                            ),
                            accent,
                            1.6,
                        );
                    }
                });
                break;
            case 10:
                fill(sample(240, (t) => polar(0.454 + 0.039 * Math.cos(spikes * T * t), T * t)));
                fill(ring(0.374), light);
                fill(ring(0.31, count + 2), accent);
                break;
            case 11:
                for (let i = 0; i < count; i++) {
                    const y = (i + 0.5) / count - 0.5,
                        u = 0.48 - k * 0.014 * i;
                    fill(
                        [
                            [-u, y - 0.37 / count],
                            [u, y - 0.37 / count],
                            [u, y + 0.37 / count],
                            [-u, y + 0.37 / count],
                        ],
                        i % 2 ? accent : null,
                    );
                }
                break;
            case 12:
                for (let i = 0; i < count; i++) {
                    const x = (i + 0.5) / count - 0.5;
                    fill(
                        [
                            [x - 0.5 / count, 0.35],
                            [x, -0.42 + 0.12 * ((i + k) % 5)],
                            [x + 0.5 / count, 0.35],
                        ],
                        [null, accent, light][i % 3],
                    );
                }
                break;
            case 13:
                for (let i = 0; i < count; i++)
                    draw(
                        sample(81, (t) => [
                            t - 0.5,
                            (i + 0.5) / count - 0.5 + 0.042 * Math.sin(T * (k + 1) * t + i * pi),
                        ]),
                        i % 2 ? accent : null,
                        3,
                    );
                break;
            case 14:
                for (let i = 1; i <= v + 5; i++)
                    dot(
                        0.405 * Math.sin(i * 31),
                        0.42 * Math.cos(i * 11),
                        0.024 + 0.012 * (i % 4),
                        [null, accent, light][i % 3],
                    );
                break;
            case 15:
                wheel(spikes, (a, i) => {
                    draw([polar(0.15, a), polar(0.414, a)], null, 1.6);
                    dot(...polar(0.45, a), 0.031, i % 2 ? accent : light);
                });
                break;
            case 16:
                for (let i = 0; i < count; i++)
                    for (let j = 0; j < count; j++) {
                        let u = (i + 0.5) / count - 0.5,
                            z = (j + 0.5) / count - 0.5;
                        fill(
                            ring(0.45 / count, 4, 0.45 / count, (k * pi) / 16, u, z),
                            [null, accent, light][(i + j + k) % 3],
                        );
                    }
                break;
            case 17:
                for (let i = 0; i < count; i++)
                    draw(
                        sample(41, (t) => polar(0.46 - (i * 0.39) / count, pi + pi * t)).map(([x, y]) => [
                            x,
                            y * (0.6 + k * 0.18) + 0.22,
                        ]),
                        i % 2 ? accent : null,
                        1.5 + k * 0.65,
                    );
                break;
            case 18:
                wheel(spikes, (a, i) =>
                    fill(
                        rot(
                            [
                                [0.265, 0],
                                [0.451, -0.043],
                                [0.471, 0.067],
                                [0.4, 0.137],
                            ],
                            a,
                        ),
                        i % 2 ? accent : null,
                    ),
                );
                break;
            case 19:
                for (let i = 0; i < count; i++)
                    draw(
                        sample(81, (t) => [
                            t - 0.5,
                            (i + 0.5) / count - 0.5 + 0.052 * Math.sin(T * (k + 1) * t),
                        ]),
                        [null, accent, light][i % 3],
                        2.8,
                    );
                break;
        }
        return paths;
    }
    switch (kind) {
        case 'Compass':
            loop(0.43, 1);
            loop(0.36, 1);
            poly(ring(0.5, 8, 0.105));
            for (let i = 0; i < 4; i++) {
                const a = pi / 4 + (i * pi) / 2;
                poly(ring(0.046, 4, 0.046, a, 0.32 * Math.cos(a), 0.32 * Math.sin(a)));
            }
            break;
        case 'Trophy':
            poly([
                [-0.31, -0.46],
                [0.31, -0.46],
                [0.26, -0.03],
                [0.056, 0.16],
                [0.043, 0.32],
                [0.22, 0.38],
                [0.22, 0.45],
                [-0.22, 0.45],
                [-0.22, 0.38],
                [-0.043, 0.32],
                [-0.056, 0.16],
                [-0.26, -0.03],
            ]);
            for (let t of [-1, 1])
                stroke(
                    [
                        [t * 0.3, -0.34],
                        [t * 0.46, -0.34],
                        [t * 0.42, -0.09],
                        [t * 0.25, 0.03],
                    ],
                    3,
                );
            break;
        case 'Nib':
            stroke(
                [
                    [0, -0.48],
                    [0.36, 0.14],
                    [0.21, 0.44],
                    [-0.21, 0.44],
                    [-0.36, 0.14],
                    [0, -0.48],
                    [0, -0.01],
                ],
                3,
            );
            loop(0.068, 3);
            stroke(
                [
                    [-0.28, 0.26],
                    [0.28, 0.26],
                ],
                3,
            );
            break;
        case 'Graduation cap':
            poly([
                [-0.5, -0.13],
                [0, -0.42],
                [0.5, -0.13],
                [0, 0.14],
            ]);
            poly([
                [-0.31, 0.045],
                [0, 0.225],
                [0.31, 0.045],
                [0.31, 0.27],
                [0, 0.41],
                [-0.31, 0.27],
            ]);
            stroke(
                [
                    [0.438, -0.13],
                    [0.438, 0.25],
                ],
                2.5,
            );
            poly([
                [0.438, 0.22],
                [0.39, 0.43],
                [0.48, 0.43],
            ]);
            break;
        case 'Summit':
            stroke(
                [
                    [-0.49, 0.37],
                    [-0.15, -0.39],
                    [0.21, 0.37],
                    [-0.49, 0.37],
                ],
                3,
            );
            stroke(
                [
                    [0, -0.07],
                    [0.19, -0.34],
                    [0.49, 0.37],
                    [0.21, 0.37],
                ],
                3,
            );
            stroke(
                [
                    [-0.27, -0.12],
                    [-0.19, -0.07],
                    [-0.11, -0.15],
                    [-0.03, -0.12],
                ],
                2,
            );
            break;
        case 'Script mark':
            for (const s of [-1, 1])
                stroke(
                    Array.from({ length: 121 }, (_, i) => {
                        let a = (i * T) / 84;
                        return [s * (0.49 - i * 0.004 + 0.062 * Math.sin(2 * a)), 0.37 * Math.sin(a)];
                    }),
                    1.8,
                );
            break;
        case 'Quatrefoil':
        case 'Filigree':
        case 'Spiral':
            for (let k = 0; k < (kind === 'Filigree' ? 6 : 1); k++)
                stroke(
                    Array.from({ length: 321 }, (_, i) => {
                        const a = (T * i) / 320,
                            r =
                                kind === 'Spiral'
                                    ? (0.49 * i) / 320
                                    : kind === 'Quatrefoil'
                                      ? 0.35 + 0.13 * Math.cos(4 * a)
                                      : 0.38 + 0.105 * Math.sin(14 * a + k);
                        const t = kind === 'Spiral' ? 7 * a : a;
                        return [Math.cos(t) * r, Math.sin(t) * r];
                    }),
                    kind === 'Filigree' ? 1 : 2.5,
                );
            break;
        case 'Maze':
            for (let i = 0; i < 5; i++) {
                let v = 0.46 - 0.09 * i;
                stroke(
                    [
                        [v, -v + 0.08],
                        [-v + 0.08, -v + 0.08],
                        [-v + 0.08, v - 0.08],
                        [v - 0.08, v - 0.08],
                        [v - 0.08, -v + 0.17],
                    ],
                    2,
                );
            }
            break;
        case 'Decagon':
            poly(ring(0.49, 10));
            break;
        case 'Chevron':
            poly([
                [-0.5, -0.35],
                [0, 0.01],
                [0.5, -0.35],
                [0.5, 0.045],
                [0, 0.405],
                [-0.5, 0.045],
            ]);
            break;
        case 'Facets':
            for (let i = 0; i < 6; i++) {
                const a = ring(0.48, 6);
                stroke([[0, 0], a[i], a[(i + 1) % 6], [0, 0]], 2);
            }
            break;
        case 'Crosshair':
            loop(0.36);
            loop(0.29);
            for (let s of [-1, 1]) {
                stroke(
                    [
                        [s * 0.49, 0],
                        [s * 0.16, 0],
                    ],
                    2,
                );
                stroke(
                    [
                        [0, s * 0.49],
                        [0, s * 0.16],
                    ],
                    2,
                );
            }
            break;
        case 'Music':
            for (let i of [0, 1]) {
                poly(ring(0.12, 32, 0.12, 0, i * 0.48 - 0.28, 0.32 - i * 0.13));
                stroke(
                    [
                        [i * 0.48 - 0.18, 0.32 - i * 0.13],
                        [i * 0.48 - 0.18, -0.27 - i * 0.13],
                    ],
                    3,
                );
            }
            poly([
                [-0.19, -0.27],
                [0.31, -0.4],
                [0.31, -0.25],
                [-0.19, -0.12],
            ]);
            break;
        case 'Oak sprig':
            stroke(
                [
                    [-0.42, 0.45],
                    [0.42, -0.45],
                ],
                2,
            );
            for (let j = 0; j < 6; j++) {
                const x = j * 0.109 - 0.315,
                    y = -x;
                for (let s of [-1, 1])
                    poly([
                        [x, y],
                        [x + 0.09 + s * 0.06, y - 0.09 + s * 0.07],
                        [x + 0.142 + s * 0.12, y - 0.142 + s * 0.12],
                        [x + 0.045 + s * 0.11, y - 0.045 + s * 0.12],
                    ]);
            }
            break;
        case 'Shutter':
            for (let i = 0; i < 8; i++) {
                const a = ring(0.48, 8),
                    b = ring(0.21, 8);
                poly([a[i], a[(i + 1) % 8], b[(i + 2) % 8]]);
            }
            break;
        case 'Diamond chain':
            for (let i = -4; i <= 4; i++) {
                let x = i * 0.105;
                stroke(
                    [
                        [x - 0.07, 0],
                        [x, -0.37],
                        [x + 0.07, 0],
                        [x, 0.37],
                        [x - 0.07, 0],
                    ],
                    1.4,
                );
            }
            break;
        case 'Rays':
            for (let i = 0; i < 32; i++) {
                const t = (i * T) / 32;
                stroke(
                    [
                        [0.17 * Math.cos(t), 0.17 * Math.sin(t)],
                        [0.47 * Math.cos(t), 0.47 * Math.sin(t)],
                    ],
                    i % 2 ? 1 : 3,
                );
            }
            break;
        case 'Steps':
            for (let i = 0; i < 5; i++) {
                let x = i * 0.2 - 0.49;
                poly([
                    [x, 0.48],
                    [x, 0.3 - i * 0.19],
                    [x + 0.15, 0.3 - i * 0.19],
                    [x + 0.15, 0.48],
                ]);
            }
            break;
        case 'Roundel':
            for (let i = 0; i < 5; i++) loop(0.49 - i * 0.08, i % 2 ? 1 : 3);
            break;
        case 'Wings':
            for (let s of [-1, 1])
                for (let i = 0; i < 4; i++)
                    poly([
                        [s * 0.02, 0.04 + i * 0.1],
                        [s * 0.48, -0.47 + i * 0.18],
                        [s * 0.4, -0.26 + i * 0.18],
                    ]);
            break;
        case 'Heart':
            poly(
                Array.from({ length: 100 }, (_, i) => {
                    const t = (T * i) / 100;
                    return [
                        0.49 * Math.sin(t) ** 3,
                        -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) /
                            36,
                    ];
                }),
            );
            break;
        case 'Lightning':
            poly([
                [0.18, -0.49],
                [-0.37, 0.04],
                [-0.02, 0.04],
                [-0.19, 0.49],
                [0.4, -0.1],
                [0.05, -0.1],
            ]);
            break;
        case 'Engraving':
            for (let k = 0; k < 5; k++)
                stroke(
                    Array.from({ length: 361 }, (_, i) => {
                        let a = (T * i) / 360,
                            r = 0.41 + 0.077 * Math.sin(23 * a + (T * k) / 5);
                        return [r * Math.cos(a), r * Math.sin(a)];
                    }),
                    0.75,
                );
            loop(0.295, 1.35);
            break;
        case 'Braid':
            for (let k = 0; k < 3; k++)
                stroke(
                    Array.from({ length: 421 }, (_, i) => [
                        i / 420 - 0.5,
                        0.4 * Math.sin((30 * T * i) / 420 + (T * k) / 3),
                    ]),
                    0.65,
                );
            break;
        case 'Fan':
            for (let i = 0; i <= 18; i++) {
                let a = (i * pi) / 18;
                stroke(
                    [
                        [0, 0.42],
                        [0.5 * Math.cos(a), 0.42 - 0.87 * Math.sin(a)],
                    ],
                    1.3,
                );
            }
            break;
        case 'Pillar':
            for (let x = -0.3; x < 0.35; x += 0.1)
                stroke(
                    [
                        [x, -0.37],
                        [x, 0.37],
                    ],
                    2,
                );
            for (let y of [-0.45, -0.39, 0.39, 0.45])
                stroke(
                    [
                        [-0.44, y],
                        [0.44, y],
                    ],
                    3,
                );
            break;
        case 'Sun':
            poly(ring(0.5, 32, 0.32));
            break;
        case 'Gem':
            stroke(
                [
                    [-0.5, -0.19],
                    [-0.28, -0.46],
                    [0.28, -0.46],
                    [0.5, -0.19],
                    [0, 0.47],
                    [-0.5, -0.19],
                    [0.5, -0.19],
                ],
                2.7,
            );
            stroke(
                [
                    [-0.28, -0.46],
                    [0, 0.47],
                    [0.28, -0.46],
                ],
                2,
            );
            break;
        case 'Plus ring':
            loop(0.48);
            stroke(
                [
                    [0, -0.28],
                    [0, 0.28],
                ],
                5,
            );
            stroke(
                [
                    [-0.28, 0],
                    [0.28, 0],
                ],
                5,
            );
            break;
        case 'Petals':
            stroke(
                Array.from({ length: 321 }, (_, i) => {
                    let a = (T * i) / 320,
                        r = 0.485 * Math.cos(5 * a);
                    return [r * Math.cos(a), r * Math.sin(a)];
                }),
                2,
            );
            break;
        case 'Oval':
            poly(ring(0.5));
            break;
        case 'Star':
            poly(ring(0.5, 10, 0.218));
            break;
        case 'Diamond':
            poly(ring(0.5, 4));
            break;
        case 'Triangle':
            poly([
                [0, -0.5],
                [0.5, 0.5],
                [-0.5, 0.5],
            ]);
            break;
        case 'Hexagon':
            poly(ring(0.5, 6));
            break;
        case 'Rosette':
            poly(ring(0.5, 88, 0.465));
            break;
        case 'Star ring':
            for (let i = 0; i < 32; i++)
                poly(
                    ring(
                        0.012,
                        10,
                        0.005,
                        -pi / 2,
                        Math.cos((i * pi) / 16) * 0.48,
                        Math.sin((i * pi) / 16) * 0.48,
                    ),
                );
            break;
        case 'Seal':
        case 'Sunburst':
            for (let i = 0; i < 80; i++) {
                let a = (T * i) / 80,
                    r = i % 2 ? 0.45 : 0.5,
                    s = kind === 'Seal' ? 0.39 : 0.18;
                stroke(
                    [
                        [s * Math.cos(a), s * Math.sin(a)],
                        [r * Math.cos(a), r * Math.sin(a)],
                    ],
                    w * 0.008,
                );
            }
            loop(kind === 'Seal' ? 0.374 : 0.13, 2);
            if (kind === 'Seal') loop(0.318, 1);
            break;
        case 'Banner':
            poly([
                [-0.5, -0.5],
                [0.5, -0.5],
                [0.5, 0.5],
                [0, 0.24],
                [-0.5, 0.5],
            ]);
            break;
        case 'Ribbon':
            poly([
                [-0.5, -0.37],
                [-0.34, -0.37],
                [-0.34, -0.5],
                [0.34, -0.5],
                [0.34, -0.37],
                [0.5, -0.37],
                [0.41, 0.06],
                [0.5, 0.5],
                [0.32, 0.5],
                [0.32, 0.38],
                [-0.32, 0.38],
                [-0.32, 0.5],
                [-0.5, 0.5],
                [-0.41, 0.06],
            ]);
            break;
        case 'Shield':
            poly([
                [-0.45, -0.46],
                [0, -0.35],
                [0.45, -0.46],
                [0.4, 0.1],
                [0.25, 0.32],
                [0, 0.5],
                [-0.25, 0.32],
                [-0.4, 0.1],
            ]);
            break;
        case 'Crown':
            poly([
                [-0.5, -0.3],
                [-0.22, 0],
                [0, -0.45],
                [0.22, 0],
                [0.5, -0.3],
                [0.37, 0.29],
                [-0.37, 0.29],
            ]);
            stroke(
                [
                    [-0.36, 0.4],
                    [0.36, 0.4],
                ],
                3,
            );
            break;
        case 'Book':
            for (let i of [-1, 1]) {
                stroke(
                    [
                        [0, 0.41],
                        [0.23 * i, 0.28],
                        [0.5 * i, 0.3],
                        [0.5 * i, -0.33],
                        [0.24 * i, -0.36],
                        [0, -0.245],
                        [0, 0.41],
                    ],
                    3,
                );
                for (let j = 0; j < 3; j++)
                    stroke([
                        [0.09 * i, -0.12 + j * 0.13],
                        [0.25 * i, -0.18 + j * 0.13],
                        [0.4 * i, -0.16 + j * 0.13],
                    ]);
            }
            break;
        case 'Camera':
            loop(0.222, 3);
            loop(0.145);
            stroke(
                [
                    [-0.5, -0.245],
                    [-0.26, -0.245],
                    [-0.19, -0.41],
                    [0.19, -0.41],
                    [0.26, -0.245],
                    [0.5, -0.245],
                    [0.5, 0.39],
                    [-0.5, 0.39],
                    [-0.5, -0.245],
                ],
                3,
            );
            break;
        case 'Aperture':
            loop(0.48);
            for (let i = 0; i < 6; i++) {
                let a = (T * i) / 6;
                stroke(
                    [
                        [0.48 * Math.cos(a), 0.48 * Math.sin(a)],
                        [0.214 * Math.cos(a + 1.62), 0.214 * Math.sin(a + 1.62)],
                    ],
                    3,
                );
            }
            break;
        case 'Leaf':
            poly([
                [0, -0.5],
                [0.31, -0.15],
                [0.32, 0.14],
                [0, 0.5],
                [-0.32, 0.14],
                [-0.31, -0.15],
            ]);
            break;
        case 'Branch':
        case 'Laurel':
            for (let sign of [-1, 1]) {
                let b = kind === 'Branch';
                if (b && sign < 0) continue;
                const at = (t) =>
                    b
                        ? [0.15 * Math.sin(t * pi), 0.49 - t * 0.98]
                        : [sign * (0.022 + 0.36 * Math.sin(t * 1.93)), 0.45 - 0.84 * t];
                stroke(
                    Array.from({ length: 21 }, (_, j) => at(j / 20)),
                    1.8,
                );
                for (let j = 1; j < 10; j++) {
                    let [x, y] = at(j / 10);
                    for (let side of [-1, 1]) {
                        let dx = side * (b ? 0.29 : 0.1),
                            dy = b ? -0.08 : -0.13;
                        poly([
                            [x, y],
                            [x + dx * 0.29 - 0.019, y + dy * 0.66],
                            [x + dx, y + dy],
                            [x + dx * 0.66 + 0.019, y + dy * 0.3],
                        ]);
                    }
                }
            }
            if (kind === 'Laurel') poly(ring(0.208, 10, 0.09));
            break;
        case 'Corner':
            for (let i = 0; i < 3; i++) {
                let d = i * 0.12 - 0.43;
                stroke(
                    [
                        [d, 0.45 - i * 0.2],
                        [d, d],
                        [0.45 - i * 0.2, d],
                    ],
                    i === 0 ? 2.2 : 1,
                );
            }
            poly(ring(0.13, 4, 0.13, 0, 0.04, 0.04));
            break;
        case 'Deco':
            for (let i = 0; i < 6; i++)
                stroke([
                    [-0.46 + i * 0.105, 0.47],
                    [-0.46 + i * 0.105, -0.47 + i * 0.105],
                    [0.47, -0.47 + i * 0.105],
                ]);
            break;
        case 'Cross':
            stroke(
                [
                    [-0.5, 0],
                    [0.5, 0],
                ],
                h * 0.27,
            );
            stroke(
                [
                    [0, -0.5],
                    [0, 0.5],
                ],
                w * 0.27,
            );
            break;
        case 'Divider':
            for (let a of [-1, 1]) {
                stroke(
                    [
                        [a * 0.5, 0],
                        [a * 0.06, 0],
                    ],
                    1,
                );
                poly([
                    [a * 0.14, 0],
                    [a * 0.057, -0.14],
                    [a * 0.04, 0],
                    [a * 0.057, 0.14],
                ]);
            }
            poly([
                [0, -0.45],
                [0.023, 0],
                [0, 0.45],
                [-0.023, 0],
            ]);
            break;
        case 'Flourish':
        case 'Wave':
            for (let k = 0; k < (kind === 'Wave' ? 1 : 3); k++)
                stroke(
                    Array.from({ length: 101 }, (_, j) => {
                        const t = j / 100;
                        return [t - 0.5, Math.sin(T * t * (k + 1)) * 0.46 * Math.sin(t * pi)];
                    }),
                    1.5,
                );
            break;
        case 'Orbit':
            for (let i = 0; i < 6; i++) stroke(ring(0.47).map(([x, y]) => [x, y * Math.cos((i * pi) / 12)]));
            break;
        case 'Grid':
            for (let x = 0; x < 10; x++)
                for (let y = 0; y < 6; y++) poly(ring(0.01, 8, 0.01, 0, x / 10 - 0.45, y / 6 - 0.42));
            break;
        case 'Check':
            stroke(
                [
                    [-0.46, 0],
                    [-0.14, 0.34],
                    [0.45, -0.38],
                ],
                w * 0.09,
            );
            break;
        case 'Stamp':
            loop(0.48, 4);
            loop(0.39);
            for (let i = 0; i < 12; i++)
                poly(
                    ring(0.019, 8, 0.019, 0, 0.434 * Math.cos((i * pi) / 6), 0.434 * Math.sin((i * pi) / 6)),
                );
            break;
        case 'Frame':
            stroke([...box, box[0]]);
            break;
        default:
            poly(box);
    }
    return paths;
}
