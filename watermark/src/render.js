/*! PhotoZone Graphy | MIT */
(function (scope) {
    const rad = (a) => (a * Math.PI) / 180,
        clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    function canvas(w, h) {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w));
        c.height = Math.max(1, Math.round(h));
        return c;
    }
    function dimensions(item, limit = 0) {
        const [, , w, h] = item.crop,
            ratio = limit ? Math.min(1, limit / Math.max(w, h)) : 1;
        const pair = [w, h].map((v) => Math.max(1, Math.round(v * ratio)));
        return item.turn % 2 ? pair.reverse() : pair;
    }
    function tokens(text, item, index, now = new Date()) {
        const dict = {
            file: item.name.replace(/\.[^.]+$/, ''),
            number: String(index + 1).padStart(3, '0'),
            year: now.getFullYear(),
            date: [
                now.getFullYear(),
                String(now.getMonth() + 1).padStart(2, '0'),
                String(now.getDate()).padStart(2, '0'),
            ].join('-'),
        };
        return text.replace(/\{(file|number|year|date)\}/g, (_, key) => dict[key]);
    }
    function photo(ctx, img, item, fx, original = false) {
        const { width: w, height: h } = ctx.canvas;
        ctx.clearRect(0, 0, w, h);
        if (original) {
            ctx.drawImage(img, 0, 0, w, h);
            return;
        }
        const [x, y, cw, ch] = item.crop,
            swap = item.turn % 2;
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(item.flipH ? -1 : 1, item.flipV ? -1 : 1);
        ctx.rotate((item.turn * Math.PI) / 2);
        ctx.imageSmoothingQuality = 'high';
        ctx.filter =
            'brightness(' +
            fx.brightness +
            '%) contrast(' +
            fx.contrast +
            '%) saturate(' +
            fx.saturation +
            '%) grayscale(' +
            fx.gray +
            '%) sepia(' +
            fx.sepia +
            '%) hue-rotate(' +
            fx.hue +
            'deg)';
        const dw = swap ? h : w,
            dh = swap ? w : h;
        ctx.drawImage(img, x, y, cw, ch, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
    }
    function logoPixels(source, l) {
        const sw = source.width,
            sh = source.height;
        const w = Math.max(1, Math.round((sw * (100 - l.cutLeft - l.cutRight)) / 100)),
            h = Math.max(1, Math.round((sh * (100 - l.cutTop - l.cutBottom)) / 100));
        const c = canvas(w, h),
            g = c.getContext('2d');
        g.drawImage(source, -Math.round((l.cutLeft * sw) / 100), -Math.round((l.cutTop * sh) / 100));
        if (l.key || l.tint || l.trim) {
            const pixels = g.getImageData(0, 0, w, h),
                d = pixels.data;
            const rgb = (hex) =>
                    hex
                        .slice(1)
                        .match(/../g)
                        .map((n) => parseInt(n, 16)),
                key = rgb(l.keyColor),
                tint = rgb(l.ink);
            let left = w,
                right = -1,
                top = h,
                bottom = -1;
            for (let i = 0; i < d.length; i += 4) {
                if (l.key) {
                    const distance =
                        Math.hypot(d[i] - key[0], d[i + 1] - key[1], d[i + 2] - key[2]) / Math.sqrt(3);
                    d[i + 3] *= clamp((distance - l.threshold) / Math.max(1, l.feather), 0, 1);
                }
                if (l.tint) {
                    const scale = l.shading
                        ? (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255
                        : 1;
                    for (let j = 0; j < 3; j++) d[i + j] = tint[j] * scale;
                }
                if (l.trim && d[i + 3] > 5) {
                    const x = (i / 4) % w,
                        y = Math.floor(i / 4 / w);
                    left = Math.min(left, x);
                    right = Math.max(right, x);
                    top = Math.min(top, y);
                    bottom = Math.max(bottom, y);
                }
            }
            g.putImageData(pixels, 0, 0);
            if (right >= left) {
                const out = canvas(right - left + 1, bottom - top + 1);
                out.getContext('2d').drawImage(c, -left, -top);
                return out;
            }
        }
        return c;
    }
    function layout(l, W, H, w, h) {
        const angle = rad(l.angle),
            cos = Math.abs(Math.cos(angle)),
            sin = Math.abs(Math.sin(angle));
        const bw = w * cos + h * sin,
            bh = h * cos + w * sin;
        const fit = Math.min(1, (W * 0.995) / bw, (H * 0.995) / bh);
        const dx = W - bw * fit,
            dy = H - bh * fit;
        return {
            x: (W - dx) / 2 + (l.x * dx) / 100,
            y: (H - dy) / 2 + (l.y * dy) / 100,
            w: w * fit,
            h: h * fit,
            dx,
            dy,
            angle,
            fit,
        };
    }
    function stamp(ctx, l, item, index, logo) {
        const W = ctx.canvas.width,
            H = ctx.canvas.height;
        let lines = [],
            w = 0,
            h = 0,
            line = 0;
        ctx.save();
        if (logo) {
            w = logo.width;
            h = logo.height;
        } else {
            const content = tokens(l.text, item, index);
            if (!content.trim()) {
                ctx.restore();
                return;
            }
            ctx.font =
                (l.italic ? 'italic ' : '') +
                (l.bold ? '700 ' : '400 ') +
                '128px "wm-' +
                l.font +
                '","wm-manrope",sans-serif';
            ctx.letterSpacing = l.tracking + 'px';
            lines = content.split('\n');
            line = l.leading * 1.28;
            w = 1;
            let ascent = 0,
                descent = 0;
            for (const str of lines) {
                const m = ctx.measureText(str);
                w = Math.max(w, m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
                ascent = Math.max(ascent, m.actualBoundingBoxAscent);
                descent = Math.max(descent, m.actualBoundingBoxDescent);
            }
            h = Math.max(1, ascent + descent) + (lines.length - 1) * line;
            ctx.textAlign = l.align;
            ctx.textBaseline = 'alphabetic';
            ctx.lineJoin = 'round';
            var baseline = ascent - h / 2;
        }
        const pad = ((l.plate ? l.padding : 0) * w) / 100,
            scale = (l.size * W) / 100 / (w + 2 * pad);
        const b = layout(l, W, H, (w + pad * 2) * scale, (h + pad * 2) * scale);
        ctx.globalCompositeOperation = l.blend;
        ctx.globalAlpha = l.opacity / 100;
        const ink = l.gradient && !logo ? ctx.createLinearGradient(-w / 2, 0, w / 2, 0) : l.ink;
        if (typeof ink !== 'string') {
            ink.addColorStop(0, l.ink);
            ink.addColorStop(1, l.end);
        }
        function draw(x, y) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(b.angle);
            ctx.scale(scale * b.fit, scale * b.fit);
            if (l.plate) {
                ctx.fillStyle = l.paper;
                ctx.globalAlpha *= l.paperAlpha / 100;
                ctx.beginPath();
                ctx.roundRect(
                    -w / 2 - pad,
                    -h / 2 - pad,
                    w + 2 * pad,
                    h + 2 * pad,
                    Math.min(h / 2 + pad, (w * l.radius) / 100),
                );
                ctx.fill();
                ctx.globalAlpha = l.opacity / 100;
            }
            if (l.shadow) {
                ctx.shadowColor = l.shadowInk;
                ctx.shadowBlur = (b.w * l.soft) / 100;
                ctx.shadowOffsetX = ctx.shadowOffsetY = (b.w * l.offset) / 100;
            }
            if (logo) {
                ctx.scale(l.mirror ? -1 : 1, 1);
                ctx.drawImage(logo, -w / 2, -h / 2, w, h);
            } else {
                ctx.fillStyle = ink;
                ctx.strokeStyle = l.outlineInk;
                ctx.lineWidth = l.stroke;
                lines.forEach((str, i) => {
                    const x = l.align === 'left' ? -w / 2 : l.align === 'right' ? w / 2 : 0,
                        y = baseline + i * line;
                    if (l.stroke) ctx.strokeText(str, x, y);
                    ctx.fillText(str, x, y);
                });
            }
            ctx.restore();
        }
        if (l.repeat === 'single') draw(b.x, b.y);
        else {
            // Cap density even for very small marks and extreme aspect ratios.
            const stepX = Math.max(W / 20, (W * l.gapX) / 100),
                stepY = Math.max(H / 20, (H * l.gapY) / 100);
            const rowOnly = l.repeat === 'row',
                colOnly = l.repeat === 'column';
            for (
                let j = rowOnly ? 0 : -Math.ceil(H / stepY);
                j <= (rowOnly ? 0 : Math.ceil(H / stepY));
                j++
            ) {
                const y = b.y + j * stepY;
                if (y < -H * 0.5 || y > 1.5 * H) continue;
                for (
                    let i = colOnly ? 0 : -Math.ceil(W / stepX) - 1;
                    i <= (colOnly ? 0 : Math.ceil(W / stepX) + 1);
                    i++
                ) {
                    const x = b.x + stepX * (i + (l.repeat === 'stagger' && j % 2 ? 0.5 : 0));
                    if (x >= -W * 0.5 && x <= 1.5 * W) draw(x, y);
                }
            }
        }
        ctx.restore();
        return b;
    }
    const api = { canvas, dimensions, tokens, layout, photo, stamp, logoPixels, clamp };
    if (typeof module === 'object') module.exports = api;
    else scope.WMRender = api;
})(globalThis);
