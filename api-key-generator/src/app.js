(() => {
    'use strict';
    const api = window.PhotoZoneKeys;
    const $ = (id) => document.getElementById(id);
    const groups = ['lower', 'upper', 'digits', 'symbols'];
    const presets = {
        mixed: 'lud',
        url: 'luds',
        letters: 'lu',
        lower: 'l',
        upper: 'u',
        digits: 'd',
        pin: 'd',
        readable: 'lud',
        ascii: 'luds',
    };
    const custom = {
        hex: '0123456789abcdef',
        hexCaps: '0123456789ABCDEF',
        binary: '01',
        base32: api.alphabets.upper + '234567',
    };
    const dialog = $('result'),
        list = $('keys');
    let timer,
        deadline = 0,
        session = 0,
        copying = false;
    function read() {
        const opts = {
            uuid: $('preset').value === 'uuid',
            length: $('length').valueAsNumber,
            count: $('count').valueAsNumber,
        };
        for (const id of [...groups, 'readable', 'noRepeat', 'required']) opts[id] = $(id).checked;
        for (const id of ['symbolSet', 'exclude', 'prefix', 'suffix', 'separator']) opts[id] = $(id).value;
        opts.group = $('group').valueAsNumber;
        if ($('own').checked) {
            opts.custom = $('custom').value;
            opts.required = false;
        }
        return opts;
    }
    function preview(spec) {
        if (spec.uuid) return '••••••••-••••-4•••-••••-••••••••••••';
        const sample = Array.from(
            { length: Math.min(spec.length, 36) },
            (_, i) => (i && spec.group && i % spec.group === 0 ? spec.separator : '') + '•',
        ).join('');
        return spec.prefix + sample + (spec.length > 36 ? '…' : '') + spec.suffix;
    }
    function update() {
        const opts = read(),
            own = $('own').checked;
        $('rules').hidden = $('lengthLabel').hidden = $('shortcuts').hidden = $('allowed').hidden = opts.uuid;
        $('groups').hidden = $('requireBox').hidden = own;
        $('symbolBox').hidden = own || !opts.symbols;
        $('customBox').hidden = !own;
        $('separator').disabled = opts.group === 0;
        document
            .querySelectorAll('[data-length]')
            .forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.length) === opts.length));
        $('status').textContent = '';
        $('generate').disabled = true;
        $('generate').textContent = 'Generate keys';
        try {
            if (!window.crypto?.getRandomValues) throw Error('Web Crypto is unavailable in this browser.');
            const spec = api.describe(opts);
            $('total').textContent = spec.total + ' characters';
            $('alphabet').textContent = spec.uuid ? 'UUID v4' : spec.alphabet.length + ' characters';
            $('batch').textContent = spec.count === 1 ? '1 key' : spec.count + ' distinct keys';
            $('pattern').textContent = preview(spec);
            $('pool').textContent = spec.alphabet || '';
            $('bits').textContent = spec.bits.toLocaleString() + ' bits';
            $('warning').textContent = spec.uuid
                ? 'UUIDs are public identifiers. Use a random token for access control.'
                : spec.bits < 128
                  ? 'Small key space. For long-lived secrets, increase length or alphabet size to reach at least 128 bits.'
                  : '';
            $('generate').textContent = spec.uuid
                ? 'Generate ' + (spec.count === 1 ? 'UUID' : spec.count + ' UUIDs')
                : spec.count === 1
                  ? 'Generate key'
                  : 'Generate ' + spec.count + ' keys';
            $('generate').disabled = false;
        } catch (e) {
            for (const id of ['pattern', 'total', 'alphabet', 'batch', 'bits', 'pool'])
                $(id).textContent = '—';
            $('warning').textContent = e.message;
        }
    }
    function preset() {
        const name = $('preset').value;
        if (name === 'manual' || name === 'uuid') return update();
        $('own').checked = name === 'custom' || Object.hasOwn(custom, name);
        if (custom[name]) $('custom').value = custom[name];
        const selected = presets[name] || 'lud';
        groups.forEach((g) => ($(g).checked = selected.includes(g[0])));
        $('symbolSet').value = name === 'ascii' ? api.alphabets.symbols : '-_';
        $('required').checked = $('noRepeat').checked = false;
        $('readable').checked = name === 'readable';
        $('exclude').value = '';
        if (name === 'pin') $('length').value = 6;
        update();
    }
    $('options').oninput = (e) => {
        if (e.target.id === 'preset') return;
        if (e.target.closest('#rules') || ($('preset').value === 'pin' && e.target.id === 'length'))
            $('preset').value = 'manual';
        update();
    };
    $('preset').onchange = preset;
    $('options').onsubmit = (e) => e.preventDefault();
    $('reset').onclick = () => {
        HTMLFormElement.prototype.reset.call($('options'));
        $('lifetime').value = '60';
        $('format').open = $('allowed').open = false;
        update();
    };
    document.querySelectorAll('[data-length]').forEach(
        (b) =>
            (b.onclick = () => {
                $('length').value = b.dataset.length;
                if ($('preset').value === 'pin') $('preset').value = 'digits';
                update();
            }),
    );
    function erase(message = 'Results cleared. Generate again for new values.') {
        clearInterval(timer);
        session++;
        copying = false;
        deadline = 0;
        list.replaceChildren();
        $('feedback').textContent = $('clock').textContent = '';
        if (dialog.open) dialog.close();
        $('status').textContent = message;
    }
    function active() {
        if (!dialog.open || !deadline) return false;
        if (document.hidden || Date.now() >= deadline) {
            erase('Results cleared automatically.');
            return false;
        }
        return true;
    }
    function tick() {
        if (active())
            $('clock').textContent = 'Clears in ' + Math.ceil((deadline - Date.now()) / 1000) + ' s';
    }
    async function copy(mode, node) {
        if (!active() || copying) return;
        const id = session;
        copying = true;
        try {
            if (!navigator.clipboard?.writeText) throw Error();
            // Only the live dialog contains the results. Never put keys in attributes or state.
            const rows = node ? [node] : Array.from(list.querySelectorAll('code'));
            const values = rows.map((el) => el.textContent);
            await navigator.clipboard.writeText(mode === 'json' ? JSON.stringify(values) : values.join('\n'));
            if (id !== session || !active()) return;
            if (mode === 'finish')
                erase('Copied. Results cleared from this page. The clipboard still contains your copy.');
            else
                $('feedback').textContent =
                    mode === 'json' ? 'JSON array copied.' : node ? 'Key copied.' : 'Copied to clipboard.';
        } catch {
            if (id === session && active())
                $('feedback').textContent =
                    'Clipboard unavailable. Select the key text and copy it manually before closing.';
        } finally {
            if (session === id) copying = false;
        }
    }
    $('generate').onclick = () => {
        if (dialog.open || document.hidden) return;
        let keys;
        try {
            keys = api.generate(read());
            const fragment = document.createDocumentFragment();
            for (let i = 0; i < keys.length; i++) {
                const row = document.createElement('div'),
                    code = document.createElement('code');
                code.textContent = keys[i];
                row.append(code);
                if (keys.length > 1) {
                    const b = document.createElement('button');
                    b.textContent = 'Copy';
                    b.setAttribute('aria-label', 'Copy key ' + (i + 1));
                    row.append(b);
                }
                fragment.append(row);
            }
            $('resultTitle').textContent =
                keys.length === 1 ? 'One-time result' : keys.length + ' one-time results';
            $('copyAll').textContent = keys.length === 1 ? 'Copy' : 'Copy all';
            list.replaceChildren(fragment);
            list.scrollTop = 0;
            $('status').textContent = '';
            deadline = Date.now() + Number($('lifetime').value) * 1000;
            dialog.showModal();
            tick();
            timer = setInterval(tick, 250);
        } catch (e) {
            erase(e.message || 'Generation failed. Check your settings.');
        } finally {
            keys?.fill('');
        }
    };
    list.onclick = (e) => {
        if (e.target.tagName === 'BUTTON') copy('one', e.target.previousElementSibling);
    };
    $('finish').onclick = () => copy('finish');
    $('json').onclick = () => copy('json');
    $('copyAll').onclick = () => copy('all');
    $('clear').onclick = () => erase();
    dialog.oncancel = (e) => {
        e.preventDefault();
        erase();
    };
    dialog.onclose = () => {
        if (!dialog.open && list.childElementCount) erase();
    };
    const clearOnLeave = () => {
        if (deadline) erase('Results cleared automatically.');
    };
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) clearOnLeave();
        else tick();
    });
    for (const event of ['pagehide', 'beforeprint']) window.addEventListener(event, clearOnLeave);
    window.addEventListener('pageshow', () => {
        clearOnLeave();
        update();
    });
    update();
})();
