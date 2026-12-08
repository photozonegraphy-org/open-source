import json
from playwright.sync_api import sync_playwright
BUNDLE=open('dist/svg-capture.js').read()
JS="""async()=>{const P=PhotoZoneSvgCapture,out={};
const t=async(k,f)=>{try{out[k]=await f()}catch(e){out[k]='ERR '+e.message}};
const sum=r=>({w:r.width,h:r.height,bytes:r.bytes,q:r.quality,s:r.scale,type:r.blob&&r.blob.type,notes:r.notes});
const card=document.querySelector('.card');
for(const f of ['png','jpg','webp']) await t(f,async()=>sum(await P.captureImage(card,{format:f,raster:{scale:2}})));
await t('jpg_60k',async()=>sum(await P.captureImage(card,{format:'jpg',raster:{scale:3,maxBytes:60000}})));
await t('webp_30k',async()=>sum(await P.captureImage(card,{format:'webp',raster:{scale:3,maxBytes:30000}})));
await t('png_80k',async()=>sum(await P.captureImage(card,{format:'png',raster:{scale:2,maxBytes:80000}})));
await t('width800',async()=>sum(await P.captureImage(card,{format:'png',raster:{width:800}})));
await t('huge',async()=>sum(await P.captureImage('viewport',{format:'png',raster:{scale:40}})));
await t('page',async()=>{const r=await P.capture('page');return {w:r.width,h:r.height}});
await t('region',async()=>{const r=await P.capture({x:100,y:100,width:300,height:200});return {w:r.width,h:r.height}});
await t('list',async()=>{const r=await P.capture([...document.querySelectorAll('.card')].slice(0,2));return {w:r.width,h:r.height}});
await t('frame',async()=>sum(await P.captureImage(card,{format:'png',compose:{frame:'browser',padding:60,radius:14,shadow:true,background:'linear',canvas:'fixed',canvasWidth:1200,canvasHeight:630,title:'example.com'},raster:{scale:1}})));
await t('vector',async()=>{const r=await P.capture(card,{engine:'vector'});return {w:r.width}});
await t('private',async()=>{const r=await P.capture(card,{redact:'h2'});return {n:r.svg.includes('Gradients, shadows')}});
return out}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--no-proxy-server'])
    pg=b.new_page(viewport={'width':1280,'height':900})
    pg.goto('http://127.0.0.1:8777/index.html',wait_until='networkidle'); pg.wait_for_timeout(500)
    pg.add_script_tag(content=BUNDLE)
    for k,v in pg.evaluate(JS).items(): print(k,json.dumps(v))
    b.close()
