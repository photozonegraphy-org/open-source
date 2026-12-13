const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const api = require('../src/engine.js');
const source = fs.readFileSync(require.resolve('../src/engine.js'), 'utf8');
const numeric = { lower: false, upper: false, digits: true };

test('length presets, large batches and exact final size', () => {
    for (const length of [1, 6, 32, 64, 82, 1024, 2048, 4096]) {
        const [value] = api.generate({ length });
        assert.equal(value.length, length);
        assert.ok(/^[a-zA-Z0-9]+$/.test(value));
    }
    const batch = api.generate({ length: 128, count: 1000 });
    assert.equal(new Set(batch).size, 1000);
});
test('group constraints apply to random characters only', () => {
    const keys = api.generate({ length: 4, count: 100, symbols: true, symbolSet: '-_', required: true });
    for (const key of keys)
        assert.ok(/[a-z]/.test(key) && /[A-Z]/.test(key) && /[0-9]/.test(key) && /[-_]/.test(key));
    const opts = {
        length: 8,
        prefix: 'app_',
        group: 3,
        separator: '::',
        suffix: '_v1',
        custom: 'aabbcc',
        exclude: 'c',
    };
    const [value] = api.generate(opts);
    assert.ok(/^app_[ab]{3}::[ab]{3}::[ab]{2}_v1$/.test(value));
    assert.equal(api.describe(opts).total, value.length);
    assert.equal(api.describe(opts).space, 256n);
});
test('uniform rejection discards incomplete byte intervals and wipes the buffer', () => {
    let pool;
    const sandbox = {
        crypto: {
            getRandomValues(bytes) {
                pool = bytes;
                bytes.set([250, 255, 19, 0]);
                return bytes;
            },
        },
    };
    vm.runInNewContext(source, sandbox);
    assert.equal(sandbox.PhotoZoneKeys.generate({ ...numeric, length: 2 })[0], '90');
    assert.ok(pool.every((x) => x === 0));
});
test('no weak fallback if Web Crypto is absent', () => {
    const sandbox = {};
    vm.runInNewContext(source, sandbox);
    assert.throws(() => sandbox.PhotoZoneKeys.generate(), /Web Crypto/);
});
test('counts and short alphabets respect exact capacity', () => {
    const options = { ...numeric, length: 1 };
    assert.equal(api.describe(options).bits, 3);
    assert.equal(new Set(api.generate({ ...options, count: 10 })).size, 10);
    assert.throws(() => api.generate({ ...options, count: 11 }), /unique/);
    assert.equal(api.describe({ custom: '0123456789abcdef', length: 64 }).bits, 256);
    assert.equal(api.describe({ lower: false, length: 2, required: true }).space, 520n);
    assert.equal(
        api.describe({ lower: false, length: 3, required: true, noRepeat: true }).space,
        BigInt(36 * 35 * 34 - 26 * 25 * 24 - 10 * 9 * 8),
    );
});
test('no-repeat and lookalike exclusions are enforced', () => {
    for (const key of api.generate({ readable: true, noRepeat: true, length: 50, count: 12 })) {
        assert.equal(new Set(key).size, key.length);
        assert.ok(!/[il1I0Oo|]/.test(key));
    }
});
test('reject impossible combinations before drawing randomness', () => {
    for (const opts of [
        { custom: 'x' },
        { length: 0 },
        { length: 4097 },
        { count: 1001 },
        { length: 2, required: true },
        { ...numeric, length: 11, noRepeat: true },
        { lower: false, upper: false, digits: false },
        { exclude: '0123456789' },
        { length: 2048, count: 1000 },
        { custom: '☀☁' },
        { symbols: true, symbolSet: 'abc' },
    ])
        assert.throws(() => api.generate(opts));
});
test('UUID version and variant bits', () => {
    for (const value of api.generate({ uuid: true, count: 40 }))
        assert.ok(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value));
});
