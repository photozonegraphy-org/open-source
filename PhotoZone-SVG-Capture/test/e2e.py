import sys, json, base64, io
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
W = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
H = 900
BUNDLE = open('dist/svg-capture.js').read()
def load(pg):
    pg.goto('http://127.0.0.1:8777/index.html', wait_until='networkidle'); pg.wait_for_timeout(600)
    pg.add_script_tag(content=BUNDLE)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--no-proxy-server','--force-device-scale-factor=1'])
    pg = b.new_page(viewport={'width': W, 'height': H})
    logs=[]; pg.on('pageerror', lambda e: logs.append(str(e))); pg.on('console', lambda m: logs.append(m.text) if m.type=='error' else None)
    load(pg)
    pg.screenshot(path='out_ref.png')
    res = pg.evaluate("""async () => {
      const t0 = performance.now();
      const r = await PhotoZoneSvgCapture.captureImage('viewport', {format:'png', raster:{scale:1}});
      const url = await PhotoZoneSvgCapture.blobToDataURL(r.blob);
      return {url, w:r.width, h:r.height, ms: Math.round(performance.now()-t0), warnings: r.capture.warnings, stats: r.capture.stats, svgLen: r.capture.svg.length};
    }""")
    print(json.dumps({k:v for k,v in res.items() if k!='url'}, indent=1))
    open('out_cap.png','wb').write(base64.b64decode(res['url'].split(',')[1]))
    a = Image.open('out_ref.png').convert('RGB'); c = Image.open('out_cap.png').convert('RGB')
    print('sizes', a.size, c.size)
    if a.size == c.size:
        d = ImageChops.difference(a, c).convert('L')
        px = d.getdata(); n = len(px)
        big = sum(1 for v in px if v > 40); mid = sum(1 for v in px if v > 12)
        print('diff >40: %.3f%%   >12: %.3f%%' % (100*big/n, 100*mid/n))
        d.point(lambda v: 255 if v>40 else 0).save('out_diff.png')
    print('errors', logs[:5])
    b.close()
