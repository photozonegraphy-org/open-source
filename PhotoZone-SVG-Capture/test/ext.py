import sys, time, json
from playwright.sync_api import sync_playwright
import shutil, os
HERE=os.path.dirname(os.path.abspath(__file__)); EXT='/tmp/extt'
shutil.rmtree(EXT,ignore_errors=True); shutil.copytree(os.path.join(HERE,'..','extension'),EXT)
m=json.load(open(EXT+'/manifest.json')); m['host_permissions']=['<all_urls>']; json.dump(m,open(EXT+'/manifest.json','w'))
shutil.rmtree('/tmp/pzprof',ignore_errors=True)
with sync_playwright() as p:
    ctx=p.chromium.launch_persistent_context('/tmp/pzprof',executable_path='/usr/bin/google-chrome',headless=False,
        args=['--no-sandbox','--no-proxy-server','--disable-extensions-except='+EXT,'--load-extension='+EXT,'--window-size=1440,900'],viewport={'width':1280,'height':800},accept_downloads=True)
    sw=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
    sw.on('console',lambda m: print('SW:',m.type,m.text)); 
    eid=sw.url.split('/')[2]; print('ext',eid)
    page=ctx.new_page(); logs=[]
    page.on('console',lambda m: logs.append(m.text) if m.type=='error' else None); page.on('pageerror',lambda e: logs.append(str(e)))
    page.goto('http://127.0.0.1:8777/index.html',wait_until='networkidle'); page.wait_for_timeout(500)
    page.on('dialog',lambda d:(print('DIALOG:',d.message),d.dismiss()))
    page.bring_to_front()
    tid=sw.evaluate("api.tabs.query({}).then(t=>t.find(x=>(x.url||'').startsWith('http://127')).id)")
    print('store:',sw.evaluate("Store.add({svg:'x',width:1,height:1}).then(String,e=>'ERR '+e)"))
    mode=sys.argv[1] if len(sys.argv)>1 else 'element'
    print('inject:',sw.evaluate(f"api.scripting.executeScript({{target:{{tabId:{tid}}},files:['lib/svg-capture.js','content.js']}}).then(()=>'ok',e=>String(e))"))
    sw.evaluate(f"run('{mode}',{tid})")
    page.wait_for_timeout(1200)
    print('overlay',page.evaluate("!!document.querySelector('[data-pzsc]')"), 'loaded',page.evaluate('!!window.__pzscLoaded'), 'tid',tid)
    if mode=='element':
        page.mouse.move(300,200); page.wait_for_timeout(200)
        page.screenshot(path='ext_pick.png')
        page.mouse.click(300,200)
    elif mode=='region':
        page.mouse.move(100,100); page.mouse.down(); page.mouse.move(500,400,steps=5); page.mouse.up()
    st=None
    page.wait_for_timeout(3000); print('after click overlay',page.evaluate("!!document.querySelector('[data-pzsc]')"))
    print('count',sw.evaluate("indexedDB.databases().then(d=>JSON.stringify(d))"), sw.evaluate("Store.get(2).then(r=>r?Object.keys(r).join()+' '+r.svg.length:'none')"))
    for _ in range(40):
        st=[x for x in ctx.pages if 'studio.html' in x.url]
        if st: break
        time.sleep(0.5)
    print('studio opened', bool(st), logs[:5], [x.url for x in ctx.pages])
    s=st[0]; s.on('console',lambda m: logs.append('studio:'+m.text) if m.type=='error' else None); s.on('pageerror',lambda e: logs.append('studio:'+str(e)))
    s.set_viewport_size({'width':1440,'height':900}); s.wait_for_timeout(1500)
    s.screenshot(path='studio_desktop.png')
    print('status:',s.inner_text('#status').replace('\n',' | '))
    # max size test
    s.click('#format button[data-v=jpg]'); s.fill('#maxSize','80'); s.wait_for_timeout(1500)
    print('jpg80:',s.inner_text('#status').replace('\n',' | '))
    with s.expect_download() as d: s.click('#download')
    dl=d.value; dl.save_as('dl.jpg'); print('download', dl.suggested_filename)
    s.select_option('#frame','browser'); s.fill('#padding','48') if False else None
    s.evaluate("(()=>{const e=document.getElementById('padding');e.value=60;e.dispatchEvent(new Event('input',{bubbles:true}));const r=document.getElementById('radius');r.value=16;r.dispatchEvent(new Event('input',{bubbles:true}));})()")
    s.select_option('#bgStyle','linear'); s.select_option('#canvas','1200x630'); s.click('#format button[data-v=png]'); s.fill('#maxSize',''); s.wait_for_timeout(1800)
    s.screenshot(path='studio_styled.png')
    s.set_viewport_size({'width':420,'height':850}); s.wait_for_timeout(600); s.screenshot(path='studio_mobile.png',full_page=True); print('dims',s.evaluate("['view','holder','img','app','status'].map(i=>{const r=document.getElementById(i).getBoundingClientRect();return i+':'+Math.round(r.left)+','+Math.round(r.width)}).join(' ')+' vw '+innerWidth+' sw '+document.documentElement.scrollWidth"))
    # popup, options, guide
    for n in ['popup','options','guide']:
        q=ctx.new_page(); q.set_viewport_size({'width':900 if n!='popup' else 340,'height':700}); q.goto(f'chrome-extension://{eid}/{n}.html'); q.wait_for_timeout(700); q.screenshot(path=f'ext_{n}.png',full_page=(n!='popup'))
    print('errors',logs[:8])
    ctx.close()
