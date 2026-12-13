/*! PhotoZone Graphy API Key Generator | MIT */
(function (root) {
    'use strict';
    const lower = 'abcdefghijklmnopqrstuvwxyz',
        upper = lower.toUpperCase(),
        digits = '0123456789';
    const symbols = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i))
        .filter((c) => !/[\da-z]/i.test(c))
        .join('');
    const alphabets = Object.freeze({ lower, upper, digits, symbols });
    function check(ok, message) {
        if (!ok) throw new Error(message);
    }
    function integer(value, min, max, label) {
        check(
            Number.isInteger(value) && value >= min && value <= max,
            label + ' must be a whole number from ' + min + ' to ' + max + '.',
        );
        return value;
    }
    function printable(str, max, label) {
        check(
            typeof str === 'string' && str.length <= max && !/[^\x21-\x7e]/.test(str),
            label + ' accepts up to ' + max + ' printable ASCII characters without spaces.',
        );
        return str;
    }
    function ways(n, length, noRepeat) {
        if (noRepeat) {
            if (length > n) return 0n;
            let product = 1n;
            for (let i = 0; i < length; i++) product *= BigInt(n - i);
            return product;
        }
        return BigInt(n) ** BigInt(length);
    }
    // Inclusion-exclusion counts strings that contain at least one of each selected group.
    function countStrings(groups, length, required, noRepeat) {
        const n = groups.join('').length;
        if (!required) return ways(n, length, noRepeat);
        let sum = 0n;
        for (let mask = 0; mask < 1 << groups.length; mask++) {
            let remaining = n,
                sign = 1n;
            groups.forEach((g, i) => {
                if (mask & (1 << i)) {
                    remaining -= g.length;
                    sign = -sign;
                }
            });
            sum += sign * ways(remaining, length, noRepeat);
        }
        return sum;
    }
    function describe(opts = {}) {
        const {
            length = 64,
            count = 1,
            lower = true,
            upper = true,
            digits = true,
            symbols = false,
            symbolSet = alphabets.symbols,
            custom = null,
            exclude = '',
            readable = false,
            required = false,
            noRepeat = false,
            prefix = '',
            suffix = '',
            group = 0,
            separator = '-',
            uuid = false,
        } = opts;
        integer(count, 1, 1000, 'Batch size');
        if (uuid) return { uuid: true, length: 36, count, total: 36, bits: 122, space: 1n << 122n };
        integer(length, 1, 4096, 'Random length');
        integer(group, 0, 128, 'Group width');
        printable(prefix, 64, 'Prefix');
        printable(suffix, 64, 'Suffix');
        printable(separator, 4, 'Separator');
        if (group) check(separator.length, 'Enter a grouping separator.');
        const excluded = new Set(printable(exclude, 128, 'Exclusions') + (readable ? 'il1I0Oo|' : ''));
        const clean = (s) =>
            Array.from(new Set(s))
                .filter((c) => !excluded.has(c))
                .join('');
        const groups = [];
        if (custom !== null) {
            check(!required, 'Use character groups to require one of each.');
            groups.push(clean(printable(custom, 128, 'Custom alphabet')));
        } else {
            if (lower) groups.push(clean(alphabets.lower));
            if (upper) groups.push(clean(alphabets.upper));
            if (digits) groups.push(clean(alphabets.digits));
            if (symbols) {
                check(
                    typeof symbolSet === 'string' &&
                        [...symbolSet].every((c) => alphabets.symbols.includes(c)),
                    'The symbols field accepts punctuation only.',
                );
                groups.push(clean(symbolSet));
            }
        }
        check(
            groups.length && groups.every((g) => g.length),
            'Select at least one group and leave characters in every enabled group.',
        );
        const alphabet = groups.join('');
        check(alphabet.length >= 2, 'Allow at least two different characters for randomness.');
        check(
            !required || length >= groups.length,
            'Increase the length or turn off “Require every selected group”.',
        );
        check(
            !noRepeat || length <= alphabet.length,
            'Without repeats, length cannot exceed ' + alphabet.length + '.',
        );
        const total =
            length +
            prefix.length +
            suffix.length +
            (group ? Math.floor((length - 1) / group) * separator.length : 0);
        check(total * count <= 500000, 'Reduce the batch to 500,000 total output characters or fewer.');
        const space = countStrings(groups, length, required, noRepeat);
        if (BigInt(count) > space) {
            throw Error('This configuration only allows ' + space + ' unique keys. Reduce the batch size.');
        }
        return {
            uuid: false,
            length,
            count,
            alphabet,
            groups,
            required,
            noRepeat,
            prefix,
            suffix,
            group,
            separator,
            total,
            bits: space.toString(2).length - 1,
            space,
        };
    }
    function generate(options = {}) {
        const spec = describe(options);
        check(
            typeof root.crypto?.getRandomValues === 'function',
            'Web Crypto is unavailable. Use a current browser.',
        );
        const bytes = new Uint8Array(Math.min(4096, Math.max(32, spec.count * spec.length)));
        let at = bytes.length;
        // Discard the incomplete interval instead of favoring the first few characters.
        function index(n) {
            const limit = 256 - (256 % n);
            for (let i = 0; i < 256; i++) {
                if (at === bytes.length) {
                    root.crypto.getRandomValues(bytes);
                    at = 0;
                }
                const value = bytes[at++];
                if (value < limit) return value % n;
            }
            throw Error('Random source failed. Please retry.');
        }
        function candidate() {
            if (spec.uuid) {
                return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) =>
                    (c === 'y' ? 8 + index(4) : index(16)).toString(16),
                );
            }
            let pool = spec.alphabet,
                body = '';
            for (let i = 0; i < spec.length; i++) {
                const k = index(pool.length);
                body += pool[k];
                if (spec.noRepeat) pool = pool.slice(0, k) + pool.slice(k + 1);
            }
            // Reject the entire candidate so group constraints do not bias positions.
            if (spec.required && !spec.groups.every((g) => [...g].some((c) => body.includes(c)))) return null;
            if (spec.group) {
                const parts = [];
                for (let i = 0; i < body.length; i += spec.group) parts.push(body.slice(i, i + spec.group));
                body = parts.join(spec.separator);
            }
            return spec.prefix + body + spec.suffix;
        }
        const keys = new Set();
        try {
            for (let attempts = 0; keys.size < spec.count; attempts++) {
                check(
                    attempts < 32768 + spec.count * 256,
                    'Could not fill this batch. Reduce the count or relax the constraints.',
                );
                const key = candidate();
                if (key !== null) keys.add(key);
            }
            return [...keys];
        } finally {
            bytes.fill(0);
            keys.clear();
        }
    }
    const api = Object.freeze({ alphabets, describe, generate });
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.PhotoZoneKeys = api;
})(globalThis);
