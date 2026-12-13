/*! PhotoZone Graphy QR Generator | MIT */
(function (root) {
    'use strict';
    function fail(message) {
        throw new Error(message);
    }
    function link(value) {
        const input = value.trim();
        if (!input || /\s/.test(input)) fail('Enter a website address without spaces.');
        let url;
        try {
            url = new URL(/^https?:\/\//i.test(input) ? input : 'https://' + input);
        } catch {
            fail('Enter a valid website address.');
        }
        if (
            !/^https?:$/i.test(url.protocol) ||
            url.username ||
            url.password ||
            (!url.hostname.includes('.') && url.hostname !== 'localhost' && !url.hostname.startsWith('[')) ||
            /^[a-z][\w+.-]*:(?!\/\/|\d)/i.test(input)
        )
            fail('Use an HTTP or HTTPS link without embedded credentials.');
        return url.href;
    }
    const esc = (s) => s.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
    function content(type, v) {
        const need = (k) =>
            String(v[k] || '').trim() || fail('Complete the required fields to preview your code.');
        const enc = encodeURIComponent;
        const phone = () => {
            const n = need('phone').replace(/[()\s.-]/g, '');
            return /^\+?\d{5,15}$/.test(n) ? n : fail('Check the phone number and country code.');
        };
        const digits = () => phone().replace(/^\+/, '');
        const msg = v.message || '';
        const query = (fields) =>
            Object.entries(fields)
                .filter(([, val]) => val)
                .map(([k, val]) => k + '=' + enc(val))
                .join('&');
        const email = (s) =>
            /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(s) ? s : fail('Check the email address.');
        const username = () => {
            const name = need('user').replace(/^@/, '');
            return /^[\w.-]+$/.test(name) ? name : fail('Enter a username without the website address.');
        };
        switch (type) {
            case 'url':
            case 'photo':
            case 'pdf':
            case 'video':
                return link(need('url'));
            case 'text':
                need('message');
                return msg;
            case 'whatsapp':
                return 'https://wa.me/' + digits() + (msg ? '?text=' + enc(msg) : '');
            case 'whatsappShare':
                return 'https://wa.me/?text=' + enc(need('message'));
            case 'telegram':
                return 'https://t.me/' + username() + (msg ? '?text=' + enc(msg) : '');
            case 'telegramShare':
                return 'https://t.me/share/url?' + query({ url: link(need('url')), text: msg });
            case 'instagram':
                return 'https://www.instagram.com/' + username() + '/';
            case 'signal':
                return 'https://signal.me/#p/+' + digits();
            case 'viber':
                return 'viber://chat?number=%2B' + digits();
            case 'skype':
                return 'skype:' + enc(need('user')) + '?chat';
            case 'phone':
                return 'tel:' + phone();
            case 'sms':
                return 'sms:' + phone() + (msg ? '?body=' + enc(msg) : '');
            case 'email': {
                const q = query({ cc: v.cc && email(v.cc), subject: v.subject, body: msg });
                return 'mailto:' + email(need('email')) + (q ? '?' + q : '');
            }
            case 'wifi': {
                need('ssid');
                const auth = need('security');
                return (
                    'WIFI:T:' +
                    auth +
                    ';S:' +
                    v.ssid.replace(/([\\;,:"])/g, '\\$1') +
                    ';' +
                    (auth === 'nopass'
                        ? ''
                        : 'P:' +
                          (v.password || fail('Enter the network password.')).replace(/([\\;,:"])/g, '\\$1') +
                          ';') +
                    (v.hidden ? 'H:true;' : '') +
                    ';'
                );
            }
            case 'contact': {
                const name = need('name');
                return [
                    'BEGIN:VCARD',
                    'VERSION:3.0',
                    'N:;' + esc(name) + ';;;',
                    'FN:' + esc(name),
                    v.org && 'ORG:' + esc(v.org),
                    v.title && 'TITLE:' + esc(v.title),
                    v.phone && 'TEL;TYPE=CELL:' + phone(),
                    v.email && 'EMAIL:' + email(v.email),
                    v.url && 'URL:' + link(v.url),
                    msg && 'NOTE:' + esc(msg),
                    'END:VCARD',
                ]
                    .filter(Boolean)
                    .join('\r\n');
            }
            case 'map': {
                const x = Number(need('lat')),
                    y = Number(need('lng'));
                if (!(Math.abs(x) <= 90 && Math.abs(y) <= 180)) fail('Check the latitude and longitude.');
                return 'https://www.google.com/maps/search/?api=1&query=' + x + ',' + y;
            }
            case 'event': {
                const date = (k) => need(k).replace(/[-:]/g, '') + '00';
                if (date('end') <= date('start')) fail('End time must follow the start time.');
                return [
                    'BEGIN:VCALENDAR',
                    'VERSION:2.0',
                    'PRODID:-//PhotoZone Graphy//QR//EN',
                    'BEGIN:VEVENT',
                    'UID:' + v.uid,
                    'DTSTAMP:' + v.stamp,
                    'DTSTART:' + date('start'),
                    'DTEND:' + date('end'),
                    'SUMMARY:' + esc(need('title')),
                    v.location && 'LOCATION:' + esc(v.location),
                    msg && 'DESCRIPTION:' + esc(msg),
                    'END:VEVENT',
                    'END:VCALENDAR',
                ]
                    .filter(Boolean)
                    .join('\r\n');
            }
            case 'thumbnail':
                return v.thumbnail || fail('Choose a local photo to create a tiny embedded preview.');
            default:
                fail('Choose a content type.');
        }
    }
    function render(matrix, options = {}) {
        const { modules: m } = matrix,
            n = m.size;
        const num = (key, fallback, min, max) => {
            const value = Number(options[key] ?? fallback);
            if (!Number.isInteger(value) || value < min || value > max)
                fail('Choose ' + key + ' between ' + min + ' and ' + max + '.');
            return value;
        };
        const color = (key, fallback) => {
            const s = options[key] || fallback;
            return /^#[0-9a-f]{6}$/i.test(s) ? s : fail('Use six-digit hex colors.');
        };
        const image = (key) => {
            const s = options[key];
            if (!s) return '';
            return /^data:image\/(png|jpeg|webp);base64,[\w+/]+=*$/.test(s)
                ? s
                : fail('Choose a valid local image.');
        };
        const size = num('size', 1024, 128, 4096),
            margin = num('margin', 4, 4, 16),
            border = num('border', 0, 0, 16);
        const pad = border + margin,
            total = n + pad * 2,
            ink = color('ink', '#102b38'),
            paper = color('paper', '#ffffff');
        const logo = image('logo'),
            texture = image('texture'),
            frame = image('frame');
        const mode = options.mode || 'solid',
            angle = (num('angle', 45, 0, 360) * Math.PI) / 180;
        let defs = '',
            fill = ink,
            body = '';
        if (mode === 'linear' || mode === 'radial') {
            const stop = num('stop', 50, 1, 99);
            const stops =
                '<stop stop-color="' +
                ink +
                '"/>' +
                (options.middle
                    ? '<stop offset="' + stop + '%" stop-color="' + color('mid', '#124b91') + '"/>'
                    : '') +
                '<stop offset="1" stop-color="' +
                color('end', '#057453') +
                '"/>';
            const x = (Math.cos(angle) * n) / 2,
                y = (Math.sin(angle) * n) / 2,
                c = total / 2;
            defs +=
                mode === 'linear'
                    ? '<linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="' +
                      (c - x) +
                      '" y1="' +
                      (c - y) +
                      '" x2="' +
                      (c + x) +
                      '" y2="' +
                      (c + y) +
                      '">' +
                      stops +
                      '</linearGradient>'
                    : '<radialGradient id="ink" gradientUnits="userSpaceOnUse" cx="' +
                      c +
                      '" cy="' +
                      c +
                      '" r="' +
                      n * 0.7 +
                      '">' +
                      stops +
                      '</radialGradient>';
            fill = 'url(#ink)';
        }
        const rect = (x, y, w, h, fill, r = 0) =>
            '<rect x="' +
            x +
            '" y="' +
            y +
            '" width="' +
            w +
            '" height="' +
            h +
            '" rx="' +
            r +
            '" fill="' +
            fill +
            '"/>';
        const picture = (data, p, w, fit = 'slice') =>
            '<image x="' +
            p +
            '" y="' +
            p +
            '" width="' +
            w +
            '" height="' +
            w +
            '" preserveAspectRatio="xMidYMid ' +
            fit +
            '" href="' +
            data +
            '"/>';
        if (!options.transparent) body += rect(0, 0, total, total, paper);
        if (border) {
            const path =
                'M0 0h' +
                total +
                'v' +
                total +
                'H0ZM' +
                border +
                ' ' +
                border +
                'h' +
                (total - 2 * border) +
                'v' +
                (total - 2 * border) +
                'H' +
                border +
                'Z';
            if (frame) {
                defs += '<clipPath id="frame"><path clip-rule="evenodd" d="' + path + '"/></clipPath>';
                body += '<g clip-path="url(#frame)">' + picture(frame, 0, total) + '</g>';
            } else
                body +=
                    '<path fill-rule="evenodd" d="' + path + '" fill="' + color('frameColor', ink) + '"/>';
        }
        let dark = '',
            fixed = '',
            eyes = '';
        const rounded = options.shape === 'round',
            dots = options.shape === 'dot';
        for (let r = 0; r < n; r++)
            for (let col = 0; col < n; col++) {
                if (!m.get(r, col)) continue;
                const x = col + pad,
                    y = r + pad;
                const square = 'M' + x + ' ' + y + 'h1v1h-1Z';
                if ((r < 7 && (col < 7 || col >= n - 7)) || (r >= n - 7 && col < 7)) {
                    eyes += square;
                    continue;
                }
                if (m.isReserved(r, col)) {
                    fixed += square;
                    continue;
                }
                dark += dots
                    ? 'M' + x + ' ' + (y + 0.5) + 'a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0Z'
                    : rounded
                      ? 'M' +
                        x +
                        ' ' +
                        (y + 0.23) +
                        'q0 -.23 .23 -.23h.54q.23 0 .23 .23v.54q0 .23 -.23 .23h-.54q-.23 0 -.23 -.23Z'
                      : square;
            }
        body +=
            '<path fill="' +
            fill +
            '" d="' +
            fixed +
            dark +
            '"/><path fill="' +
            (options.customEyes ? color('eyes', ink) : fill) +
            '" d="' +
            eyes +
            '"/>';
        if (texture) {
            defs += '<clipPath id="photo"><path d="' + dark + '"/></clipPath>';
            body +=
                '<g clip-path="url(#photo)" opacity="' +
                num('strength', 37, 5, 95) / 100 +
                '">' +
                picture(texture, pad, n) +
                '</g>';
        }
        if (logo) {
            const w = (n * num('logoSize', 17, 8, 28)) / 100,
                p = (total - w) / 2,
                g = num('gap', 1, 0, 3) * 0.5;
            const radius = options.plate === 'circle' ? w : options.plate === 'rounded' ? w * 0.18 : 0;
            if (options.plate !== 'none')
                body += rect(p - g, p - g, w + 2 * g, w + 2 * g, color('plateColor', '#ffffff'), radius);
            if (options.clip) {
                defs +=
                    '<clipPath id="logo"><circle cx="' +
                    total / 2 +
                    '" cy="' +
                    total / 2 +
                    '" r="' +
                    w / 2 +
                    '"/></clipPath>';
                body += '<g clip-path="url(#logo)">' + picture(logo, p, w) + '</g>';
            } else body += picture(logo, p, w, 'meet');
        }
        const svg =
            '<svg xmlns="http://www.w3.org/2000/svg" width="' +
            size +
            '" height="' +
            size +
            '" viewBox="0 0 ' +
            total +
            ' ' +
            total +
            '"><defs>' +
            defs +
            '</defs>' +
            body +
            '</svg>';
        return { svg, size, total, modules: n, version: matrix.version };
    }
    const api = { content, render, link };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.PhotoZoneQR = api;
})(globalThis);
