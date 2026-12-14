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
    switch (kind) {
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
