/*! PhotoZone Graphy compositor | MIT */
window.PZRender = (() => {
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
    return { canvas, clear, size, matrix, source };
})();
