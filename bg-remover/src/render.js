/*! PhotoZone Graphy compositor | MIT */
window.PZRender = (() => {
    const looks = {
        Original: '',
        Vivid: 'saturate(1.45) contrast(1.1)',
        Warm: 'sepia(.28) saturate(1.25)',
        Cool: 'hue-rotate(18deg) saturate(1.12)',
        Monochrome: 'grayscale(1)',
        Noir: 'grayscale(1) contrast(1.55)',
        Matte: 'contrast(.82) brightness(1.08)',
        Film: 'sepia(.25) contrast(1.12)',
        Sepia: 'sepia(1)',
        Pastel: 'saturate(.65) brightness(1.18)',
        Dramatic: 'contrast(1.5) saturate(.8)',
        Negative: 'invert(1)',
        Print: 'grayscale(1) contrast(2)',
        Soft: 'contrast(.85) brightness(1.08) blur(.6px)',
    };
    function canvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }
    function clear(c, w, h) {
        if (c.width !== w || c.height !== h) {
            c.width = w;
            c.height = h;
        }
        const ctx = c.getContext('2d');
        ctx.resetTransform();
        ctx.clearRect(0, 0, w, h);
        return ctx;
    }
    function size(s, scale = 1) {
        const [, , w, h] = s.crop;
        return (s.angle % 180 ? [h, w] : [w, h]).map((v) => Math.max(1, Math.round(v * scale)));
    }
    function matrix(s, w, h) {
        const [x, y, cw, ch] = s.crop,
            [iw, ih] = size(s);
        return new DOMMatrix()
            .translate(w / 2, h / 2)
            .scale(w / iw, h / ih)
            .scale(s.flipX ? -1 : 1, s.flipY ? -1 : 1)
            .rotate(s.angle)
            .translate(-x - cw / 2, -y - ch / 2);
    }
    function source(ctx, img, s, w, h) {
        ctx.save();
        ctx.setTransform(matrix(s, w, h));
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, s.w, s.h);
        ctx.restore();
    }
    function backdrop(ctx, img, s, w, h) {
        const scale = w / size(s)[0];
        ctx.save();
        if (s.bg === 'solid' || s.bg === 'photo') {
            ctx.fillStyle = s.bgColor;
            ctx.fillRect(0, 0, w, h);
        } else if (['linear', 'radial'].includes(s.bg)) {
            const a = (s.direction * Math.PI) / 180,
                dx = (Math.cos(a) * w) / 2,
                dy = (Math.sin(a) * h) / 2;
            const gradient =
                s.bg === 'linear'
                    ? ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy)
                    : ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
            gradient.addColorStop(0, s.bgColor);
            gradient.addColorStop(1, s.bgEnd);
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, w, h);
        }
        if (s.bg === 'photo' && s.photo) {
            const m = s.photo,
                f = ((s.bgFit === 'cover' ? Math.max : Math.min)(w / m.width, h / m.height) * s.bgZoom) / 100;
            const bw = s.bgFit === 'stretch' ? w : f * m.width,
                bh = s.bgFit === 'stretch' ? h : f * m.height;
            ctx.filter = 'brightness(' + s.bgBrightness + '%) blur(' + s.bgBlur * scale + 'px)';
            ctx.drawImage(m, ((w - bw) * s.bgX) / 100, ((h - bh) * s.bgY) / 100, bw, bh);
        } else if (s.bg === 'blur') {
            const blur = s.bgBlur || 12;
            ctx.filter = 'brightness(' + s.bgBrightness + '%) blur(' + blur * scale + 'px)';
            const extra = blur * scale * 3;
            const mat = matrix(s, w, h);
            ctx.setTransform(
                new DOMMatrix()
                    .translate(-extra, -extra)
                    .scale(1 + (extra * 2) / w, 1 + (extra * 2) / h)
                    .multiply(mat),
            );
            ctx.drawImage(img, 0, 0, s.w, s.h);
        }
        ctx.restore();
    }
    function foreground(ctx, img, mask, s, w, h, mode = 'result') {
        const scale = w / size(s)[0];
        ctx.save();
        if (mode === 'mask' || mode === 'overlay') {
            source(ctx, mask, s, w, h);
            ctx.globalCompositeOperation = mode === 'overlay' ? 'source-out' : 'source-in';
            ctx.fillStyle = mode === 'overlay' ? '#ef384e99' : '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.globalCompositeOperation = 'destination-over';
            if (mode === 'overlay') {
                source(ctx, img, s, w, h);
            } else {
                ctx.fillStyle = 'black';
                ctx.fillRect(0, 0, w, h);
            }
            ctx.restore();
            return;
        }
        ctx.globalAlpha = s.opacity / 100;
        ctx.filter = [
            looks[s.look],
            'brightness(' + s.brightness + '%)',
            'contrast(' + s.contrast + '%)',
            'saturate(' + s.saturation + '%)',
            'hue-rotate(' + s.hue + 'deg)',
            'grayscale(' + s.gray + '%)',
            'sepia(' + s.sepia + '%)',
            'blur(' + s.blur * scale + 'px)',
        ]
            .join(' ')
            .trim();
        source(ctx, img, s, w, h);
        ctx.filter = 'none';
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'destination-in';
        // Draw the mask over the full destination, including the pixels outside the crop.
        source(ctx, mask, s, w, h);
        ctx.restore();
    }
    function rim(ctx, cut, s, w, h) {
        if (s.rim === 'none') return;
        const scale = w / size(s)[0],
            radius = s.width * scale;
        ctx.save();
        ctx.globalAlpha = s.power / 100;
        if (s.rim === 'outline') {
            ctx.globalAlpha = 1;
            const steps = Math.max(12, Math.min(48, Math.ceil(radius * 3)));
            for (let i = 0; i < steps; i++) {
                const a = (i * 2 * Math.PI) / steps;
                ctx.drawImage(cut, radius * Math.cos(a), radius * Math.sin(a));
            }
            ctx.globalCompositeOperation = 'source-in';
            ctx.fillStyle = s.rimColor;
            ctx.fillRect(0, 0, w, h);
            ctx.globalCompositeOperation = 'destination-in';
            ctx.globalAlpha = s.power / 100;
            ctx.fillRect(0, 0, w, h);
        } else {
            ctx.shadowColor = s.rimColor;
            ctx.shadowBlur = radius * 2;
            ctx.shadowOffsetX = -w + (s.rim === 'shadow' ? s.shadowX * scale : 0);
            ctx.shadowOffsetY = s.rim === 'shadow' ? s.shadowY * scale : 0;
            ctx.drawImage(cut, w, 0);
            if (s.rim !== 'shadow') ctx.drawImage(cut, w, 0);
        }
        ctx.restore();
    }
    function exportCanvas(img, mask, s, w, h, format, pure) {
        if (!w || !h || Math.max(w, h) > 16384 || w * h > 32000000)
            throw Error('Choose a smaller size (32 MP maximum).');
        const c = canvas(w, h),
            ctx = c.getContext('2d');
        if (format === 'JPG') {
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, w, h);
        }
        if (!pure) backdrop(ctx, img, s, w, h);
        const cut = canvas(w, h);
        foreground(cut.getContext('2d'), img, mask, s, w, h);
        if (!pure && s.rim !== 'none') {
            if (s.rim === 'outline') {
                const border = canvas(w, h);
                rim(border.getContext('2d'), cut, s, w, h);
                ctx.drawImage(border, 0, 0);
                border.width = 0;
            } else rim(ctx, cut, s, w, h);
        }
        ctx.drawImage(cut, 0, 0);
        cut.width = 0;
        return c;
    }
    return { looks, canvas, clear, size, matrix, source, foreground, backdrop, rim, exportCanvas };
})();
