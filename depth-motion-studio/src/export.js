'use strict';
function depthPlayer(s, w, h) {
    const out = document.querySelector('canvas'),
        btn = document.querySelector('button'),
        tilt = btn.nextElementSibling;
    out.width = w;
    out.height = h;
    function fit() {
        const z = Math.max(innerWidth / w, innerHeight / h);
        out.style.width = w * z + 'px';
        out.style.height = h * z + 'px';
    }
    fit();
    window.onresize = fit;
    const read = async (src) => {
        let i = new Image();
        i.src = src;
        await i.decode();
        const c = document.createElement('canvas');
        c.width = i.naturalWidth;
        c.height = i.naturalHeight;
        c.getContext('2d').drawImage(i, 0, 0);
        return c;
    };
    let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches,
        active = false,
        x = 0,
        y = 0,
        dx = 0,
        dy = 0,
        t = 0;
    const listen = depthInput(out, (a, b, mode) => {
        if (mode === 'pointer' ? s.pointer && !active : active) {
            dx = a;
            dy = b;
        }
    });
    tilt.hidden = !s.tilt;
    tilt.onclick = async () => {
        try {
            await listen(!active);
            active = !active;
            tilt.textContent = active ? 'Disable tilt' : 'Enable tilt';
            dx = dy = 0;
        } catch (e) {
            tilt.textContent = e.message;
        }
    };
    const update = () => (btn.textContent = playing ? 'Pause' : 'Play');
    update();
    btn.onclick = () => {
        playing = !playing;
        update();
    };
    Promise.all([read(s.photo), read(s.map)])
        .then(([photo, map]) => {
            const scene = depthScene(out, photo, map, s.layers);
            let prev = performance.now();
            function draw(now) {
                const dt = Math.min(0.1, (now - prev) / 1000);
                prev = now;
                if (playing) t = (t + dt / s.seconds) % 1;
                if (!document.hidden && (playing || Math.abs(x - dx) + Math.abs(y - dy) > 0.0002)) {
                    x += (dx - x) * 0.12;
                    y += (dy - y) * 0.12;
                    scene.render(t, s, x, y);
                }
                requestAnimationFrame(draw);
            }
            scene.render(0, s);
            requestAnimationFrame(draw);
        })
        .catch(() => (btn.textContent = 'Unable to decode the embedded photo'));
}
function depthHTML(s, w, h, photo, map) {
    const obj = JSON.stringify({ ...s, photo: photo.toDataURL(), map: map.toDataURL() }).replaceAll(
        '<',
        '\\u003c',
    );
    return new Blob(
        [
            '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PhotoZone Depth Motion</title><style>body{margin:0;overflow:hidden;background:#111}canvas{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%)}div{position:fixed;bottom:12px;right:12px}button{background:#101820bf;color:white;border:1px solid #ffffff66;padding:9px 14px;border-radius:5px}</style><canvas aria-label="Animated photograph"></canvas><div><button>Play</button> <button hidden>Enable tilt</button></div><script>',
            depthScene.toString(),
            '\n',
            depthInput.toString(),
            '\n(',
            depthPlayer.toString(),
            ')(',
            obj,
            ',',
            w,
            ',',
            h,
            ')</script></html>',
        ],
        { type: 'text/html' },
    );
}
async function depthEncode(root, c, render, s, job, progress) {
    const lib = await import(root + 'vendor/encoder.mjs');
    const gif = s.format === 'GIF',
        mp4 = s.format === 'MP4',
        fps = gif ? Math.min(20, s.fps) : s.fps,
        n = s.seconds * fps;
    const check = () => {
        if (job.cancelled) throw Error('Cancelled.');
    };
    check();
    let output, source, encoder, palette;
    if (gif) encoder = lib.GIFEncoder();
    else {
        let codec;
        const bitrate = Math.round(Math.max(450000, (c.width * c.height * fps * s.rate) / 100));
        for (const candidate of mp4 ? ['avc'] : ['vp9', 'vp8']) {
            if (await lib.canEncodeVideo(candidate, { width: c.width, height: c.height, bitrate })) {
                codec = candidate;
                break;
            }
        }
        if (!codec)
            throw Error(
                'This browser cannot encode ' +
                    s.format +
                    ' at this size. Try a smaller size, another format or current Chrome over HTTPS.',
            );
        output = new lib.Output({
            format: mp4 ? new lib.Mp4OutputFormat({ fastStart: 'in-memory' }) : new lib.WebMOutputFormat(),
            target: new lib.BufferTarget(),
        });
        source = new lib.CanvasSource(c, { codec, bitrate, keyFrameInterval: 2 });
        output.addVideoTrack(source, { frameRate: fps });
        await output.start();
    }
    try {
        for (let i = 0; i < n; i++) {
            check();
            render(i / n, s);
            if (gif) {
                const rgba = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                palette ??= lib.quantize(rgba, s.colors);
                encoder.writeFrame(lib.applyPalette(rgba, palette), c.width, c.height, {
                    palette: i ? undefined : palette,
                    delay: 10 * (Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps)),
                    repeat: 0,
                });
            } else await source.add(i / fps, 1 / fps);
            progress(i + 1, n);
            if (i % 3 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
        }
        check();
        if (gif) {
            encoder.finish();
            return new Blob([encoder.bytes()], { type: 'image/gif' });
        }
        source.close();
        await output.finalize();
        return new Blob([output.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' });
    } catch (e) {
        if (output?.state === 'started') await output.cancel();
        throw e;
    }
}
