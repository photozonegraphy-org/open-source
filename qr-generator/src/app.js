(() => {
    'use strict';
    const root = document.querySelector('.qr-app'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => root.querySelectorAll(q);
    const pending = new Set();
    const api = window.PhotoZoneQR,
        assets = {},
        drafts = {},
        revisions = {};
    const status = (t) => ($('notice').textContent = t);
    const fieldDefs = {
        url: ['URL', 'url', 'https://example.com'],
        message: ['Message', 'textarea', 'Enter text'],
        phone: ['Phone with country code', 'tel', '+880…'],
        user: ['Username', 'text', 'Username'],
        email: ['Email', 'email', 'hello@example.com'],
        cc: ['CC', 'email'],
        subject: ['Subject'],
        name: ['Full name'],
        org: ['Organization'],
        title: ['Title'],
        ssid: ['Network name'],
        password: ['Password', 'password'],
        security: ['Security', 'select'],
        hidden: ['Hidden network', 'checkbox'],
        lat: ['Latitude', 'text', '23.8103'],
        lng: ['Longitude', 'text', '90.4125'],
        start: ['Start', 'datetime-local'],
        end: ['End', 'datetime-local'],
        location: ['Location'],
    };
    const types = {
        url: ['Website', 'url'],
        text: ['Plain text', 'message'],
        photo: ['Photo or gallery link', 'url'],
        thumbnail: [
            'Embed tiny photo',
            '',
            'Stores a tiny JPEG as text inside the QR code. Use the reader below to recover it. Many phone cameras cannot open image data directly. For full resolution use Photo or gallery link.',
        ],
        pdf: ['PDF or file link', 'url'],
        video: ['Video link', 'url'],
        whatsapp: [
            'WhatsApp chat',
            'phone message?',
            'Use the international number. The optional message opens as a draft.',
        ],
        whatsappShare: ['WhatsApp share', 'message', 'Opens a recipient picker with a draft.'],
        telegram: ['Telegram chat', 'user message?'],
        telegramShare: ['Telegram share', 'url message?'],
        instagram: ['Instagram profile', 'user'],
        email: ['Email', 'email cc? subject? message?'],
        phone: ['Phone call', 'phone'],
        sms: ['SMS', 'phone message?'],
        contact: ['Contact card · vCard', 'name org? title? phone? email? url? message?'],
        wifi: [
            'Wi-Fi network',
            'security ssid password hidden?',
            'The password is readable by anyone who scans the code. Use a guest network for public spaces.',
        ],
        map: ['Map coordinates', 'lat lng'],
        event: [
            'Calendar event',
            'title start end location? message?',
            'Times use the scanning device’s local time zone.',
        ],
        signal: ['Signal', 'phone'],
        viber: ['Viber', 'phone'],
        skype: ['Skype URI · legacy', 'user', 'Only works with compatible legacy clients.'],
    };
    for (const [k, [name]] of Object.entries(types)) $('type').add(new Option(name, k));
    const stamp = new Date()
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d+Z/, 'Z');
    const uid = crypto.getRandomValues(new Uint32Array(3)).join('-') + '@photozonegraphy.com';
    function values() {
        const v = { stamp, uid, thumbnail: assets.tiny };
        for (const el of all('#fields [name]')) v[el.name] = el.type === 'checkbox' ? el.checked : el.value;
        return v;
    }
    $('example').onclick = () => {
        drafts.url = { url: 'https://photozonegraphy.com/' };
        $('type').value = 'url';
        fields();
        root.querySelector('[name=url]').select();
    };
    function fields() {
        const type = $('type').value,
            [, list, note] = types[type];
        $('fields').replaceChildren();
        for (const spec of list.split(' ').filter(Boolean)) {
            const key = spec.replace('?', ''),
                [label, kind = 'text', placeholder = ''] = fieldDefs[key];
            const row = document.createElement('label'),
                input = document.createElement(['textarea', 'select'].includes(kind) ? kind : 'input');
            if (input.tagName === 'INPUT') input.type = kind;
            if (kind === 'select')
                for (const [v, n] of [
                    ['WPA', 'WPA / WPA2'],
                    ['WEP', 'WEP'],
                    ['nopass', 'Open network'],
                ])
                    input.add(new Option(n, v));
            input.name = key;
            input.placeholder = placeholder;
            input.autocomplete = 'off';
            input.spellcheck = false;
            if (kind === 'checkbox') {
                row.className = 'check';
                input.checked = !!drafts[type]?.[key];
                row.append(input, label);
            } else {
                row.append(
                    (type === 'text' ? 'Text' : label) + (spec.endsWith('?') ? ' (optional)' : ''),
                    input,
                );
                input.value = drafts[type]?.[key] ?? (kind === 'select' ? 'WPA' : '');
            }
            $('fields').append(row);
        }
        $('hint').textContent = note || '';
        $('hint').hidden = !note;
        $('photoHelp').hidden = type !== 'photo';
        $('thumbnailBox').hidden = type !== 'thumbnail';
        all('[data-type]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === type));
        $('payload').open = false;
        schedule();
    }
    function panel(tab) {
        all('.pane').forEach((el) => (el.hidden = el.id !== tab));
        all('[data-tab]').forEach((el) => el.setAttribute('aria-pressed', tab === el.dataset.tab));
    }
    all('[data-tab],[data-go]').forEach((b) => (b.onclick = () => panel(b.dataset.tab || b.dataset.go)));
    all('[data-type]').forEach(
        (b) =>
            (b.onclick = () => {
                $('type').value = b.dataset.type;
                fields();
            }),
    );
    $('type').onchange = fields;
    $('clear').onclick = () => {
        for (const key of Object.keys(drafts)) delete drafts[key];
        delete assets.tiny;
        revisions.tiny = Symbol();
        $('tiny').value = '';
        $('tinyInfo').textContent = '';
        fields();
    };
    const colors = {
        ink: '#102b38',
        end: '#056850',
        mid: '#2349a1',
        paper: '#ffffff',
        eyes: '#101820',
        plateColor: '#ffffff',
        frameColor: '#183c4b',
    };
    function color(k, v) {
        $(k).value = v;
        $(k + 'Hex').value = v;
    }
    all('[data-color]').forEach((box) => {
        const k = box.dataset.color;
        box.innerHTML =
            '<label>' +
            box.dataset.label +
            '<span class="swatch"><input aria-label="' +
            box.dataset.label +
            ' picker" type="color" id="' +
            k +
            '"><input aria-label="' +
            box.dataset.label +
            ' hex" maxlength="7" id="' +
            k +
            'Hex"></span></label>';
        color(k, colors[k]);
        $(k).oninput = () => ($(k + 'Hex').value = $(k).value);
        $(k + 'Hex').oninput = () => {
            const v = $(k + 'Hex').value;
            if (/^#[0-9a-f]{6}$/i.test(v)) $(k).value = v;
        };
        $(k + 'Hex').onblur = () => {
            $(k + 'Hex').value = $(k).value;
            schedule();
        };
    });
    for (const [name, ink, end, shape] of [
        ['Classic', '#111111', '', 'square'],
        ['Marine', '#092657', '#007269', 'round'],
        ['Indigo', '#37175e', '#133e98', 'square'],
        ['Forest', '#123c30', '', 'dot'],
    ]) {
        const b = document.createElement('button');
        b.textContent = name;
        b.style.setProperty('--sample', ink);
        b.onclick = () => {
            color('ink', ink);
            color('end', end || colors.end);
            $('mode').value = end ? 'linear' : 'solid';
            $('shape').value = shape;
            $('customEyes').checked = $('middle').checked = false;
            schedule();
        };
        $('styles').append(b);
    }
    $('reverse').onclick = () => {
        const a = $('ink').value;
        color('ink', $('end').value);
        color('end', a);
        schedule();
    };
    all('[data-size]').forEach(
        (b) =>
            (b.onclick = () => {
                $('size').value = b.dataset.size;
                schedule();
            }),
    );
    function remove(k) {
        revisions[k] = Symbol();
        delete assets[k];
        $(k).value = '';
        $(k + 'Info').textContent = '';
        if (k === 'frame') $('border').value = 0;
        schedule();
    }
    all('[data-upload]').forEach((box) => {
        const k = box.dataset.upload;
        box.innerHTML =
            '<label>' +
            box.dataset.label +
            '<input type="file" id="' +
            k +
            '" accept="image/jpeg,image/png,image/webp"></label><div class="row"><small id="' +
            k +
            'Info"></small><button id="del' +
            k +
            '">Remove</button></div>';
        $('del' + k).onclick = () => remove(k);
    });
    $('reset').onclick = () => {
        for (const k of ['logo', 'texture', 'frame']) remove(k);
        for (const k in colors) color(k, colors[k]);
        all('#design input:not([type=color]), #art input:not([type=file])').forEach((e) => {
            if (e.type === 'checkbox') e.checked = false;
            else if (!e.id.endsWith('Hex')) e.value = e.defaultValue;
        });
        all('#design select,#art select').forEach((e) => (e.selectedIndex = 0));
        schedule();
    };
    function controls() {
        const open = root.querySelector('[name=security]')?.value === 'nopass';
        const password = root.querySelector('[name=password]');
        if (password) password.parentElement.hidden = open;
        const solid = $('mode').value === 'solid';
        const hideColor = (k, hidden) => ($(k).closest('[data-color]').hidden = hidden);
        hideColor('paper', $('transparent').checked);
        hideColor('eyes', !$('customEyes').checked);
        hideColor('end', solid);
        $('gradient').hidden = solid;
        $('angleBox').hidden = $('mode').value !== 'linear';
        $('stopBox').hidden = !$('middle').checked;
        $('logoBox').hidden = !assets.logo;
        $('plateBox').hidden = $('plate').value === 'none';
        $('strengthBox').hidden = !assets.texture;
        hideColor('frameColor', !!assets.frame || !+$('border').value);
        for (const k of ['logo', 'frame', 'texture']) $('del' + k).hidden = !assets[k];
        $('ecc').disabled = !!assets.logo;
        $('ecc').title = assets.logo ? 'High correction is active while a logo is present.' : '';
        for (const o of all('output')) {
            const k = o.getAttribute('for');
            o.value = $(k).value + (k === 'border' ? '' : '%');
        }
        $('printSize').textContent =
            $('dpi').valueAsNumber >= 72 && $('dpi').valueAsNumber <= 2400
                ? ((25.4 * Number($('size').value)) / Number($('dpi').value)).toFixed(1) + ' mm per side'
                : 'Use 72–2400 DPI';
        $('cloud').hidden = !root.hasAttribute('data-cloud') || $('format').value === 'SVG';
        $('download').textContent = 'Download ' + $('format').value;
    }
    function options() {
        const o = { logo: assets.logo, texture: assets.texture, frame: assets.frame };
        for (const k in colors) o[k] = $(k).value;
        for (const k of [
            'mode',
            'shape',
            'plate',
            'angle',
            'stop',
            'gap',
            'logoSize',
            'strength',
            'border',
            'size',
            'margin',
            'quality',
        ])
            o[k] = $(k).value;
        for (const k of ['clip', 'transparent', 'middle', 'customEyes']) o[k] = $(k).checked;
        if (!o.logo || o.plate === 'none') o.gap = 0;
        if (!o.middle || o.mode === 'solid') o.stop = 50;
        if (o.mode !== 'linear') o.angle = 0;
        return o;
    }
    async function bitmap(file) {
        if (
            !file ||
            !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
            file.size > 25 * 1024 * 1024
        )
            throw Error('Choose a PNG, JPG or WebP up to 25 MB.');
        const img = await createImageBitmap(file);
        if (img.width * img.height > 40000000) {
            img.close();
            throw Error('Use an image up to 40 megapixels.');
        }
        return img;
    }
    function canvas(w, h = w) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }
    async function artwork(k) {
        const file = $(k).files[0];
        if (!file) return;
        const key = (revisions[k] = Symbol());
        const info = $(k + 'Info');
        pending.add(key);
        info.textContent = 'Preparing…';
        delete assets[k];
        schedule();
        let img;
        try {
            img = await bitmap(file);
            if (key !== revisions[k]) return;
            const tiny = k === 'tiny';
            for (const width of tiny ? [96, 72, 56, 40, 32, 24, 16] : [k === 'logo' ? 1024 : 1800]) {
                const ratio = Math.min(1, width / Math.max(img.width, img.height));
                const c = canvas(
                        Math.max(1, Math.round(img.width * ratio)),
                        Math.max(1, Math.round(img.height * ratio)),
                    ),
                    ctx = c.getContext('2d');
                if (tiny) {
                    ctx.fillStyle = 'white';
                    ctx.fillRect(0, 0, c.width, c.height);
                }
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, c.width, c.height);
                const data = tiny ? c.toDataURL('image/jpeg', 0.48) : c.toDataURL('image/png');
                if (tiny && data.length > 1650) continue;
                assets[k] = data;
                info.textContent = c.width + ' × ' + c.height + ' px' + (tiny ? ' · embedded JPEG' : '');
                if (k === 'frame' && !+$('border').value) $('border').value = 4;
                if (tiny) {
                    $('ecc').value = 'M';
                    $('size').value = Math.max(1024, +$('size').value);
                }
                break;
            }
            if (!assets[k]) throw Error('Try a simpler thumbnail or use a photo URL.');
        } catch (e) {
            if (key === revisions[k]) {
                info.textContent = e.message;
                $(k).value = '';
            }
        } finally {
            img?.close();
            pending.delete(key);
            schedule();
        }
    }
    for (const k of ['logo', 'texture', 'frame', 'tiny']) $(k).onchange = () => artwork(k);
    let current,
        version = 0,
        timer,
        busy = false;
    function enable() {
        $('zip').disabled = busy || pending.size > 0;
        $('expand').disabled = !current;
        $('layerNote').hidden =
            $('format').value !== 'SVG' || !(assets.logo || assets.texture || assets.frame);
        for (const k of ['download', 'check', 'cloud', 'copyImage', 'share', 'copyText', 'wa', 'tg'])
            $(k).disabled = !current || busy || pending.size > 0;
        const sensitive = ['wifi', 'thumbnail'].includes($('type').value);
        $('tg').hidden = sensitive || !/^https?:\/\//i.test(current?.text || '');
        $('wa').hidden = sensitive;
        $('copyImage').hidden = !navigator.clipboard?.write || !window.ClipboardItem;
        $('share').hidden = !navigator.share;
    }
    function schedule() {
        controls();
        current = null;
        enable();
        $('raw').value = '';
        $('metrics').textContent = '';
        status('');
        const key = ++version;
        clearTimeout(timer);
        timer = setTimeout(() => generate(key), 85);
    }
    async function generate(key) {
        let url;
        try {
            const type = $('type').value,
                fields = values();
            if (type === 'wifi' && !fields.ssid?.trim()) throw Error('Enter the network name.');
            const example = type === 'url' && !fields.url.trim();
            const text = example ? 'https://photozonegraphy.com/' : api.content(type, fields),
                opts = options();
            const ecc = opts.logo ? 'H' : $('ecc').value;
            if (new TextEncoder().encode(text).length > 7089)
                throw Error('Too much data. Shorten the content or link to it.');
            let matrix;
            try {
                matrix = QRCode.create(text, { errorCorrectionLevel: ecc });
            } catch {
                throw Error(
                    'Too much data for this correction level. Shorten the content, remove the logo or choose a lower level.',
                );
            }
            const qr = api.render(matrix, opts);
            const blob = new Blob([qr.svg], { type: 'image/svg+xml' });
            url = URL.createObjectURL(blob);
            const preview = new Image();
            preview.alt = 'Generated QR code';
            preview.src = url;
            await preview.decode();
            if (key !== version) return;
            const old = $('qr');
            preview.id = 'qr';
            old.replaceWith(preview);
            if (old.src) URL.revokeObjectURL(old.src);
            url = null;
            $('empty').hidden = true;
            if (example) {
                $('metrics').textContent = 'Example · photozonegraphy.com';
                status('Enter your own URL or choose Try an example to enable downloads.');
                return;
            }
            current = { ...qr, blob, preview, text, opts };
            $('raw').value = text;
            $('metrics').textContent =
                qr.size +
                ' px · ' +
                qr.modules +
                ' × ' +
                qr.modules +
                ' modules · Version ' +
                qr.version +
                ' · ' +
                ecc;
            const tips = [];
            if (qr.size / qr.total < 4) tips.push('Increase output size for sharper modules.');
            if (opts.transparent) tips.push('Test on the final background.');
            if (
                opts.logo ||
                opts.texture ||
                opts.frame ||
                opts.mode !== 'solid' ||
                opts.shape !== 'square' ||
                opts.customEyes ||
                opts.ink !== colors.ink ||
                opts.paper !== '#ffffff'
            )
                tips.push('Test scan before sharing.');
            status(tips.join(' ') || 'Ready to export.');
            enable();
        } catch (e) {
            if (key !== version) return;
            const old = $('qr');
            if (old.src) URL.revokeObjectURL(old.src);
            old.removeAttribute('src');
            old.hidden = true;
            $('empty').hidden = false;
            $('empty').textContent = e.message || 'Check the content and design.';
            enable();
        } finally {
            if (url) URL.revokeObjectURL(url);
        }
    }
    root.querySelector('.editor').addEventListener('input', (e) => {
        if (e.target.type === 'file' || e.target.id === 'type' || e.target.id === 'filename') return;
        if (e.target.closest('#fields')) {
            const v = values();
            delete v.thumbnail;
            drafts[$('type').value] = v;
        }
        if (e.target.id === 'dpi') {
            controls();
            return;
        }
        schedule();
    });
    $('expand').onclick = () => {
        if (current) {
            $('big').src = current.preview.src;
            $('large').showModal();
        }
    };
    $('closeLarge').onclick = () => $('large').close();
    $('large').onclose = () => $('big').removeAttribute('src');
    $('format').onchange = () => {
        controls();
        enable();
        if (current) status('Ready to export.');
    };
    function raster(qr, format) {
        const c = canvas(qr.size),
            ctx = c.getContext('2d');
        if (format === 'JPG') {
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, qr.size, qr.size);
        }
        ctx.drawImage(qr.preview, 0, 0, qr.size, qr.size);
        return c;
    }
    async function file(qr, format) {
        const ext = format.toLowerCase(),
            mime = 'image/' + (ext === 'jpg' ? 'jpeg' : ext);
        const name =
            ($('filename')
                .value.trim()
                .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
                .replace(/^\.+|\.+$/g, '') || 'photozone-qr') +
            '.' +
            ext;
        let blob = qr.blob;
        if (format !== 'SVG') {
            const c = raster(qr, format);
            blob = await new Promise((resolve) => c.toBlob(resolve, mime, qr.opts.quality / 100));
            c.width = 0;
            if (!blob || blob.type !== mime) throw Error('Encoding unavailable. Try PNG.');
        }
        return new File([blob], name, { type: blob.type });
    }
    function decode(img, limit = 1250) {
        const w = img.naturalWidth || img.width,
            h = img.naturalHeight || img.height;
        const ratio = Math.min(1, limit / Math.max(w, h));
        const c = canvas(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)));
        const ctx = c.getContext('2d');
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const pixels = ctx.getImageData(0, 0, c.width, c.height);
        return jsQR(pixels.data, c.width, c.height, { inversionAttempts: 'attemptBoth' })?.data;
    }
    function saveDownload(f) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(f);
        a.download = f.name;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    let stopped = false;
    $('cancelZip').onclick = () => {
        stopped = true;
    };
    $('zip').onclick = async () => {
        if (busy) return;
        const lines = $('links')
            .value.split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);
        const report = (message) => ($('zipStatus').textContent = message);
        if (!lines.length || lines.length > 50) return report('Enter between 1 and 50 non-empty lines.');
        const opts = options(),
            format = $('format').value,
            ecc = opts.logo ? 'H' : $('ecc').value,
            kind = $('listType').value;
        busy = true;
        stopped = false;
        enable();
        $('cancelZip').hidden = false;
        $('qrStudio').inert = $('links').disabled = $('listType').disabled = true;
        let count = 0,
            total = 0;
        try {
            const zip = new JSZip();
            for (const line of lines) {
                if (stopped) return report('Batch canceled.');
                count++;
                report('Encoding ' + count + ' of ' + lines.length + '…');
                if (line.length > 7089) throw Error('Content too long.');
                const text = kind === 'url' ? api.link(line) : line;
                const qr = api.render(QRCode.create(text, { errorCorrectionLevel: ecc }), opts);
                const blob = new Blob([qr.svg], { type: 'image/svg+xml' });
                const url = URL.createObjectURL(blob);
                try {
                    const preview = new Image();
                    if (format !== 'SVG') {
                        preview.src = url;
                        await preview.decode();
                    }
                    const f = await file({ ...qr, preview, blob, opts }, format);
                    total += f.size;
                    if (total > 96 * 1024 * 1024)
                        throw Error('ZIP payload exceeds 96 MiB. Use fewer entries or smaller images.');
                    zip.file(String(count).padStart(3, '0') + '-' + f.name, f);
                } finally {
                    URL.revokeObjectURL(url);
                }
                await new Promise((resolve) => setTimeout(resolve, 0));
            }
            const data = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
            if (stopped) return report('Batch canceled.');
            saveDownload(new File([data], 'photozone-qr.zip', { type: 'application/zip' }));
            report(count + ' codes exported. Check the files before distributing them.');
        } catch (error) {
            report('Item ' + count + ' · ' + error.message);
        } finally {
            $('qrStudio').inert = $('links').disabled = $('listType').disabled = false;
            $('cancelZip').hidden = true;
            busy = false;
            enable();
        }
    };

    async function run(action) {
        if (!current || busy) return;
        const qr = current,
            format = $('format').value;
        busy = true;
        enable();
        const note = (s) => {
            if (current === qr && format === $('format').value) status(s);
        };
        try {
            if (action === 'copyText') {
                await navigator.clipboard.writeText(qr.text);
                note('Content copied.');
                return;
            }
            if (action === 'wa' || action === 'tg') {
                window.open(
                    (action === 'wa' ? 'https://wa.me/?text=' : 'https://t.me/share/url?url=') +
                        encodeURIComponent(qr.text),
                    '_blank',
                    'noopener,noreferrer',
                );
                return;
            }
            note(action === 'check' ? 'Checking the exported image…' : 'Preparing file…');
            const f = await file(qr, action === 'copyImage' ? 'PNG' : format);
            if (current !== qr) return;
            if (action === 'check') {
                const img = format === 'SVG' ? qr.preview : await createImageBitmap(f);
                try {
                    const ok = decode(img) === qr.text;
                    note(
                        ok
                            ? 'Scan matched on white. Test the final printed design too.'
                            : 'No match. Try darker colors, square modules, a smaller logo or a larger export.',
                    );
                } finally {
                    img.close?.();
                }
            } else if (action === 'copyImage') {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': f })]);
                note('PNG copied.');
            } else if (action === 'share') {
                if (!navigator.canShare?.({ files: [f] }))
                    throw Error('File sharing is unavailable. Download the image instead.');
                await navigator.share({ files: [f] });
                note('Share dialog closed.');
            } else if (action === 'cloud') {
                if (!window.PZCCloudSave?.save)
                    throw Error('Cloud is unavailable. Download your file instead.');
                await window.PZCCloudSave.save([{ name: f.name, blob: f }], { folder: 'Tools/QR Generator' });
                note('Check the Cloud notification for the result.');
            } else {
                saveDownload(f);
                note(f.name + ' · ' + Math.ceil(f.size / 1000) + ' KB');
            }
        } catch (e) {
            note(e.name === 'AbortError' ? 'Canceled.' : e.message);
        } finally {
            busy = false;
            enable();
        }
    }
    for (const k of ['download', 'copyImage', 'share', 'check', 'copyText', 'wa', 'tg', 'cloud'])
        $(k).onclick = () => run(k);
    $('reader').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const token = (revisions.read = Symbol());
        $('decoded').value = '';
        $('decoded').hidden = $('recover').hidden = true;
        $('recover').removeAttribute('href');
        $('readStatus').textContent = 'Reading…';
        let img;
        try {
            img = await bitmap(file);
            if (revisions.read !== token) return;
            const result = decode(img);
            if (!result) throw Error('No readable QR code found. Try a clearer image with the full margin.');
            $('decoded').value = result;
            $('decoded').hidden = false;
            $('readStatus').textContent = 'Decoded locally. Review the text before using it.';
            if (/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(result)) {
                $('recover').href = result;
                $('recover').hidden = false;
            }
        } catch (error) {
            if (revisions.read === token) $('readStatus').textContent = error.message;
        } finally {
            img?.close();
        }
    };
    panel('content');
    fields();
})();
