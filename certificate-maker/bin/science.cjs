// Rebuild the searchable vector dictionary with Node and Python 3's Unicode names.
// Only the generated path outlines are needed at runtime.
const fs = require('node:fs'),
    { execFileSync } = require('node:child_process'),
    path = require('node:path');
const ot = require('../vendor/opentype.min.js');
const read = (p) => fs.readFileSync(path.resolve(__dirname, '..', p));
const buf = read('fonts/libertinus-math.woff');
const font = ot.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const unicode = JSON.parse(
    execFileSync(
        'python',
        [
            '-c',
            'import unicodedata as u,json;print(json.dumps({i:u.name(chr(i),"") for i in range(32,11264)}))',
        ],
        { maxBuffer: 2000000 },
    ),
);
const rows = [],
    names = new Set(),
    seen = new Set();
function append(title, subject, token, paths, optional = false) {
    const key = JSON.stringify(paths);
    if (seen.has(key) || names.has(title.toLowerCase()) || !paths.length) {
        if (optional) return;
        throw Error('Duplicate or empty ' + title);
    }
    seen.add(key);
    names.add(title.toLowerCase());
    rows.push({ title, subject, token, paths });
}
const round = (x) => Math.round(x * 1000) / 1000;
function glyph(subject, title, token, optional = false) {
    if ([...token].some((c) => !font.charToGlyphIndex(c))) {
        if (optional) return;
        throw Error('Unsupported glyph ' + title + ' ' + token);
    }
    const p = font.getPath(token, 0, 0, 100, { kerning: true, features: [] });
    const b = p.getBoundingBox(),
        size = Math.max(b.x2 - b.x1, b.y2 - b.y1);
    if (!size || !isFinite(size)) return;
    const d = p.commands
        .map(
            (c) =>
                c.type +
                ['x1', 'y1', 'x2', 'y2', 'x', 'y']
                    .filter((k) => k in c)
                    .map((k) =>
                        round(((c[k] - (k.startsWith('x') ? b.x1 + b.x2 : b.y1 + b.y2) / 2) / size) * 100),
                    )
                    .join(' '),
        )
        .join('');
    append(title, subject, token, [[d, true]], optional);
}
function lines(title, d, category = 'Geometry') {
    append(title, category, '', [[d, false]]);
}
lines('Straight line', 'M-49 0L49 0');
lines('Vertical line', 'M0 -49L0 49');
lines('Diagonal line', 'M-48 48L48 -48');
lines('Parallel lines', 'M-49 -12L49 -12M-49 12L49 12');
lines('Perpendicular lines', 'M-48 0L48 0M0 -48L0 48M0 12L12 12L12 0');
lines('Line segment', 'M-45 0L45 0M-45 -7L-45 7M45 -7L45 7');
lines('Ray arrow', 'M-48 0L47 0M30 -12L47 0L30 12');
lines('Rectangle outline', 'M-47 -31L47 -31L47 31L-47 31Z');
lines('Square outline', 'M-47 -47L47 -47L47 47L-47 47Z');
lines('Right triangle', 'M-46 -43L-46 43L46 43ZM-46 29L-32 29L-32 43');
lines('Scalene triangle', 'M-46 38L46 38L22 -38Z');
lines('Isosceles triangle', 'M-31 46L31 46L0 -46Z');
lines('Parallelogram', 'M-48 32L21 32L48 -32L-21 -32Z');
lines('Rhombus', 'M-32 0L0 -48L32 0L0 48Z');
lines('Trapezoid', 'M-48 33L48 33L24 -33L-24 -33Z');
lines('Kite quadrilateral', 'M-36 -11L0 -48L36 -11L0 48Z');
lines('Circle outline', 'M48 0C48 64 -48 64 -48 0C-48 -64 48 -64 48 0Z');
lines('Ellipse outline', 'M48 0C48 39 -48 39 -48 0C-48 -39 48 -39 48 0Z');
lines('Semicircle', 'M48 24C48 -40 -48 -40 -48 24Z');
lines('Quadrant', 'M-44 44L-44 -44C5 -44 44 -5 44 44Z');
lines('Cuboid', 'M-47 -18L18 -18L18 38L-47 38ZM-47 -18L-18 -38L47 -38L18 -18M47 -38L47 18L18 38');
lines('Cone', 'M-40 31L0 -46L40 31C40 53 -40 53 -40 31C-40 9 40 9 40 31');
lines('Cylinder', 'M-32 -32C-32 -49 32 -49 32 -32C32 -15 -32 -15 -32 -32L-32 32C-32 49 32 49 32 32L32 -32');
lines('Sphere', 'M48 0C48 64 -48 64 -48 0C-48 -64 48 -64 48 0M48 0C48 24 -48 24 -48 0C-48 -24 48 -24 48 0');
lines('Square pyramid', 'M0 -46L-46 17L0 44L46 17ZM0 -46L0 44M-46 17L0 -1L46 17');
lines('Sine wave', 'M-48 0C-36 -36 -12 -36 0 0C12 36 36 36 48 0', 'Physics');
lines('Circuit resistor', 'M-49 0L-32 0L-24 -13L-8 13L8 -13L24 13L32 0L49 0', 'Physics');
lines('Circuit capacitor', 'M-49 0L-8 0M-8 -30L-8 30M8 -30L8 30M8 0L49 0', 'Physics');
lines('Battery cell', 'M-49 0L-7 0M-7 -29L-7 29M7 -14L7 14M7 0L49 0', 'Physics');
lines('Circuit switch', 'M-49 0L-21 0L21 -25M21 0L49 0', 'Physics');
lines('Ground symbol', 'M0 -39L0 9M-32 9L32 9M-21 21L21 21M-10 33L10 33', 'Physics');
lines('Coordinate plane', 'M-49 0L49 0L40 -7M49 0L40 7M0 49L0 -49L-7 -40M0 -49L7 -40');
lines(
    'Benzene ring',
    'M0 -45L39 -22.5L39 22.5L0 45L-39 22.5L-39 -22.5ZM23 0C23 30.67 -23 30.67 -23 0C-23 -30.67 23 -30.67 23 0',
    'Chemistry',
);
lines('Test tube', 'M-22 -46L22 -46M-16 -46L-16 28C-16 51 16 51 16 28L16 -46M-16 0L16 0', 'Chemistry');
lines(
    'Laboratory flask',
    'M-16 -46L16 -46M-10 -46L-10 -9L-44 39L44 39L10 -9L10 -46M-28 17L28 17',
    'Chemistry',
);
const polygons = [
    'Equilateral triangle',
    'Regular tetragon',
    'Pentagon',
    'Hexagon outline',
    'Heptagon',
    'Octagon',
    'Nonagon',
    'Decagon outline',
    'Hendecagon',
    'Dodecagon',
];
for (let n = 3; n <= 32; n++) {
    const d =
        Array.from({ length: n }, (_, i) => {
            const a = (i * 2 * Math.PI) / n - Math.PI / 2;
            return (i ? 'L' : 'M') + round(47 * Math.cos(a)) + ' ' + round(47 * Math.sin(a));
        }).join('') + 'Z';
    lines(polygons[n - 3] || 'Regular polygon ' + n + ' sides', d);
}
for (let angle = 5; angle < 180; angle += 5) {
    const t = (angle * Math.PI) / 180;
    lines(
        'Angle ' + angle + ' degrees',
        'M48 18L0 18L' +
            round(46 * Math.cos(t)) +
            ' ' +
            round(18 - 46 * Math.sin(t)) +
            'M14 18' +
            Array.from({ length: 12 }, (_, i) => {
                const a = (t * (i + 1)) / 12;
                return 'L' + round(14 * Math.cos(a)) + ' ' + round(18 - 14 * Math.sin(a));
            }).join(''),
    );
}
// Standard element symbols in atomic number order.
const chemistry =
    'H Hydrogen|He Helium|Li Lithium|Be Beryllium|B Boron|C Carbon|N Nitrogen|O Oxygen|F Fluorine|Ne Neon|Na Sodium|Mg Magnesium|Al Aluminium|Si Silicon|P Phosphorus|S Sulfur|Cl Chlorine|Ar Argon|K Potassium|Ca Calcium|Sc Scandium|Ti Titanium|V Vanadium|Cr Chromium|Mn Manganese|Fe Iron|Co Cobalt|Ni Nickel|Cu Copper|Zn Zinc|Ga Gallium|Ge Germanium|As Arsenic|Se Selenium|Br Bromine|Kr Krypton|Rb Rubidium|Sr Strontium|Y Yttrium|Zr Zirconium|Nb Niobium|Mo Molybdenum|Tc Technetium|Ru Ruthenium|Rh Rhodium|Pd Palladium|Ag Silver|Cd Cadmium|In Indium|Sn Tin|Sb Antimony|Te Tellurium|I Iodine|Xe Xenon|Cs Caesium|Ba Barium|La Lanthanum|Ce Cerium|Pr Praseodymium|Nd Neodymium|Pm Promethium|Sm Samarium|Eu Europium|Gd Gadolinium|Tb Terbium|Dy Dysprosium|Ho Holmium|Er Erbium|Tm Thulium|Yb Ytterbium|Lu Lutetium|Hf Hafnium|Ta Tantalum|W Tungsten|Re Rhenium|Os Osmium|Ir Iridium|Pt Platinum|Au Gold|Hg Mercury|Tl Thallium|Pb Lead|Bi Bismuth|Po Polonium|At Astatine|Rn Radon|Fr Francium|Ra Radium|Ac Actinium|Th Thorium|Pa Protactinium|U Uranium|Np Neptunium|Pu Plutonium|Am Americium|Cm Curium|Bk Berkelium|Cf Californium|Es Einsteinium|Fm Fermium|Md Mendelevium|No Nobelium|Lr Lawrencium|Rf Rutherfordium|Db Dubnium|Sg Seaborgium|Bh Bohrium|Hs Hassium|Mt Meitnerium|Ds Darmstadtium|Rg Roentgenium|Cn Copernicium|Nh Nihonium|Fl Flerovium|Mc Moscovium|Lv Livermorium|Ts Tennessine|Og Oganesson'.split(
        '|',
    );
if (chemistry.length !== 118) throw Error('Check element list');
for (const [i, entry] of chemistry.entries()) {
    const [symbol, name] = entry.split(' ');
    glyph('Periodic table', name + ' ' + symbol, symbol);
    glyph('Atomic numbers', name + ' atomic number ' + (i + 1), i + 1 + ' ' + symbol);
}
for (const [cat, phrases] of [
    [
        'Physics',
        'Mass energy equivalence:E=mc²|Newton second law:F=ma|Momentum:p=mv|Ohm law:V=IR|Electric power:P=VI|Charge:Q=It|Wave speed:v=fλ|Photon energy:E=hf|Density:ρ=m/V|Pressure:p=F/A|Kinetic energy:K=mv²/2|Potential energy:U=mgh|Frequency:f=1/T|Power:P=W/t|Spring force:F=−kx|Angular velocity:ω=2πf|Speed of light:c=λf|Ideal gas law:PV=nRT|Gravitational force:F=GmM/r²|De Broglie wavelength:λ=h/p|Heat capacity:Q=mcΔT|Rest energy:E₀=mc²|Planck constant:h|Reduced Planck constant:ℏ',
    ],
    [
        'Chemistry',
        'Water:H₂O|Carbon dioxide:CO₂|Oxygen molecule:O₂|Nitrogen molecule:N₂|Methane:CH₄|Sodium chloride:NaCl|Glucose:C₆H₁₂O₆|Ammonia:NH₃|Ethanol:C₂H₅OH|Calcium carbonate:CaCO₃|Bicarbonate:HCO₃⁻|Sulfate:SO₄²⁻|Carbonate:CO₃²⁻|Hydroxide:OH⁻|Hydronium:H₃O⁺|Sodium ion:Na⁺|Calcium ion:Ca²⁺|Electron:e⁻|Equilibrium reaction:⇌|Reaction arrow:→|Reversible reaction:⇄|Acidity:pH',
    ],
    [
        'Mathematics',
        'Circle area:A=πr²|Circumference:C=2πr|Pythagorean theorem:a²+b²=c²|Slope intercept:y=mx+b|Unit circle:sin²θ+cos²θ=1|Sphere surface area:A=4πr²|Square root:√|Cube root:∛|Pi:π|Infinity:∞|Integral:∫|Summation:∑|Product:∏|Partial derivative:∂|Nabla:∇|Delta:Δ|Plus minus:±|Not equal:≠|Greater than or equal:≥|Less than or equal:≤|Approximately equal:≈|Division:÷|Multiplication:×|Proportional to:∝|Angle symbol:∠|Perpendicular:⊥|Parallel:∥|Empty set:∅|Union:∪|Intersection:∩|Element of:∈|For all:∀|There exists:∃|Therefore:∴|Because:∵|Real numbers:ℝ|Natural numbers:ℕ|Integers:ℤ|Complex numbers:ℂ|Rational numbers:ℚ',
    ],
])
    for (const pair of phrases.split('|')) {
        const [title, token] = pair.split(':');
        glyph(cat, title, token, true);
    }
for (const [subject, start, end] of [
    ['Greek letters', 0x391, 0x3ff],
    ['Mathematics', 0x2200, 0x22ff],
    ['Arrows', 0x2190, 0x21ff],
    ['Currency', 0x20a0, 0x20cf],
    ['Letterlike signs', 0x2100, 0x214f],
    ['Geometric signs', 0x25a0, 0x25ff],
    ['Logic and notation', 0x27c0, 0x27ff],
    ['Symbols', 0x2600, 0x26ff],
    ['Operators', 0x2a00, 0x2aff],
    ['Arrows', 0x2900, 0x297f],
]) {
    for (let i = start; i <= end && rows.length < 1000; i++) {
        const name = unicode[i];
        if (!name) continue;
        const title = name[0] + name.slice(1).toLowerCase().replaceAll('-', ' ');
        glyph(subject, title, String.fromCodePoint(i), true);
    }
}
console.log(
    rows.length,
    Object.fromEntries(
        [...new Set(rows.map((r) => r.subject))].map((k) => [k, rows.filter((r) => r.subject === k).length]),
    ),
);
if (rows.length !== 1000) throw Error('Check glyph coverage');
fs.writeFileSync(
    path.resolve(__dirname, '../src/science.js'),
    '// Generated by bin/science.cjs. Glyph outlines from bundled Libertinus Math (SIL OFL 1.1, fonts/libertinus-math.txt).\nconst certificateScience=[\n' +
        rows.map((r) => JSON.stringify(r)).join(',\n') +
        '\n];\n',
);
