(()=>{
'use strict';
const base=new URL('../',document.currentScript.src).href;
const root=document.querySelector('.pzborder'),$=id=>root.querySelector('#'+id),all=selector=>[...root.querySelectorAll(selector)];
const {fields,defaults,extract,selected,report,geometry}=BorderCore;
const {frame,palette,canvas}=BorderRender;
const presets={
Gallery:['ffffff','394958','142a41','Solid','Split',5,15,'Manrope'],
Noir:['101216','c6cbd6','ffffff','Solid','Split',4,14,'DM Sans'],
Editorial:['f4f6f7','303944','182333','Solid','Center',7,20,'Playfair Display'],
Ocean:['082b43','ddf4ff','ffffff','Gradient','Left',5,18,'Montserrat'],
Film:['161615','f6dbc4','ffa459','Solid','Split',3,14,'IBM Plex Mono'],
'Soft focus':['ffffff','182937','111820','Soft photo','Center',8,19,'Lora'],
Slate:['273747','e4effb','ffffff','Solid','Left',6,18,'Oswald'],
Minimal:['ffffff','38424c','191f25','Solid','Center',1,12,'Archivo']
};
const looks=[[100,100,100,0,0,0,0],[100,115,0,0,0,0,12],[107,135,0,-3,7,12,26],[104,104,84,19,7,20,28],[110,85,77,4,25,11,5],[102,112,90,-17,2,0,18],[102,150,93,0,0,0,15],[104,113,152,5,0,0,8],[107,88,90,8,9,0,9],[86,130,85,-12,8,18,42]];
const queue=[],fonts=new Map(),controls=all('#settings input:not([type=file]),#settings select');
const styleFields=controls.filter(el=>el.id&&!['mark','showEmpty','prefix','format','scope','sheet','limit','quality'].includes(el.id));
let current=-1,show=new Set(defaults),logo=null,revision=0,timer,busy=false,selectedPreset='Gallery',comparison=false;
const active=()=>queue[current],message=s=>$('message').textContent=s;
function get(el){return el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value}
function options(){
const o=Object.fromEntries(controls.filter(el=>el.id).map(el=>[el.id,get(el)]));
o.turn=Number(o.turn);if(o.font==='Manrope')o.font='BorderUI';o.show=[...show];return o
}
function set(ids,values){ids.split(' ').forEach((id,i)=>{const el=$(id);if(el.type==='checkbox')el.checked=values[i];else el.value=values[i]})}
function style(name){
selectedPreset=name;
set('background layout margin band font',presets[name].slice(3));
set('end shadow radius stroke rule position typeSize',['#126d75',name==='Soft focus'?4:0,0,0,name==='Editorial','Bottom',24]);
for(const id of ['paper','ink','accent'])$(id).value='#'+presets[name][['paper','ink','accent'].indexOf(id)];
schedule()
}
function look(){if($('look').value==='Custom')return;set('brightness contrast saturation warmth fade grain vignette',looks[$('look').selectedIndex])}
function switchTab(name){
all('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===name));
all('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==name)
}
function notice(){
const d=active()?.values||{};
const personal=['date','artist','rights','location','gps'].filter(k=>show.has(k));
$('privacy').textContent=(d.gps?'GPS detected. ':'')+(personal.length?'Visible when available across this batch: '+personal.map(k=>fields[k]).join(', ')+'.':'GPS, author, date and location hidden.');
}
function details(){
const item=active();$('fields').replaceChildren();notice();if(!item)return;
for(const [k,title] of Object.entries(fields)){
if(!$('showEmpty').checked&&!item.values[k]&&!['title','note'].includes(k))continue;
const wrap=document.createElement('div'),label=document.createElement('label'),box=document.createElement('input'),value=document.createElement('input');
box.type='checkbox';box.checked=show.has(k);box.oninput=()=>{if(box.checked)show.add(k);else show.delete(k);notice()};
label.append(box,title);value.type='text';value.maxLength=180;value.setAttribute('aria-label',title);value.placeholder='Enter '+title.toLowerCase();value.value=item.values[k]||'';
value.oninput=()=>{item.values[k]=value.value;box.checked=true;show.add(k);notice()};
wrap.append(label,value);$('fields').append(wrap)
}
}
function pick(i){
current=i;const item=active();
$('name').textContent=item?.name||'No photo selected';$('number').textContent=item?(i+1)+' / '+queue.length:'0 / 0';
$('fileInfo').textContent=item?item.w+' × '+item.h+' px · '+(item.demo?'NASA / Bill Anders · example captions':item.has?'Metadata found':'No camera tags · enter details manually'):'Drop photos here or paste an image';
$('prev').disabled=i<=0;$('next').disabled=i<0||i>=queue.length-1;
$('strip').replaceChildren();
queue.forEach((photo,j)=>{
const b=document.createElement('button'),image=document.createElement('img');
image.src=photo.thumb;image.alt=photo.name;b.title=photo.name;b.setAttribute('aria-pressed',i===j);b.append(image);b.onclick=()=>pick(j);$('strip').append(b)
});
$('strip').hidden=queue.length<2;
$('swatches').replaceChildren();
for(const hex of item?.colors||[]){
const b=document.createElement('button');b.title=hex;b.setAttribute('aria-label','Frame '+hex);b.style.background=hex;
b.onclick=()=>{const rgb=hex.slice(1).match(/../g).map(n=>parseInt(n,16));const dark=rgb[0]*.299+rgb[1]*.587+rgb[2]*.114<145;
set('paper ink accent background',[hex,dark?'#f4f8ff':'#18212c',dark?'#ffffff':'#101821','Solid']);selectedPreset='';schedule()};
$('swatches').append(b)
}
details();schedule()
}
function lock(state){busy=state;for(const el of all('.viewer,.editor,#addBar'))el.inert=state}
async function load(files,demo=false){
if(busy||!files.length)return;
lock(true);message('Reading photos…');
const errors=[];let first=-1;
try{
for(const file of files){
if(!file)continue;
if(queue.length>=16&&!demo){errors.push('Limit of 16 photos reached.');break}
if(file.size>40000000||(!demo&&queue.reduce((a,v)=>a+v.file.size,0)+file.size>160000000)){errors.push(file.name+' exceeds the file or batch limit.');continue}
let img;
try{
if(!demo&&!/^image\/(jpeg|png|webp|gif|bmp|avif)$/.test(file.type)&&!/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name))throw Error();
img=await createImageBitmap(file,{imageOrientation:'from-image'});
const w=img.width,h=img.height;
if(w*h>48000000||Math.max(w,h)/Math.min(w,h)>8)throw Error('Choose a photo up to 48 MP with an aspect ratio within 8:1.');
let tags={};
try{tags=ExifReader.load(await file.arrayBuffer(),{expanded:true})}catch{}
const original=demo?{title:'Earthrise',camera:'Apollo 8',lens:'NASA / Bill Anders',note:'',date:'24 December 1968',focal:'Lunar orbit',shutter:'1968',size:w+' × '+h}:extract(tags,w,h);
const scale=Math.min(1,1450/Math.max(w,h),Math.sqrt(18000000/(Math.max(1,queue.length+1)*w*h)));
const preview=canvas(w*scale,h*scale);preview.getContext('2d').drawImage(img,0,0,preview.width,preview.height);
const thumb=canvas(100,75);thumb.getContext('2d').drawImage(preview,0,0,100,75);
if(demo||queue[0]?.demo)queue.length=0;
if(first<0)first=queue.length;
queue.push({file,name:demo?'Earthrise · example':file.name,w,h,preview,original,values:{...original},demo,has:!!(original.camera||original.lens||original.shutter||original.date||original.gps),colors:palette(preview),thumb:thumb.toDataURL('image/jpeg')})
}catch(e){errors.push(file.name+' · '+(e.message||'Cannot decode this image. Try Image Converter.'))}
finally{img?.close()}
}
if(first>=0)pick(first)
}finally{lock(false);message(errors.join(' '))}
}
async function example(){
if(busy)return;
try{const r=await fetch(base+'assets/earthrise.jpg');if(!r.ok)throw Error();if(!queue.length||queue[0].demo)await load([await r.blob()],true)}
catch{message('Example unavailable. Add your own photo.')}
}
async function font(name){
if(name==='BorderUI'){await document.fonts.load('700 18px BorderUI');return}
if(!fonts.has(name)){
const face=new FontFace(name,'url("'+base+'fonts/'+name.toLowerCase().replaceAll(' ','-')+'-latin.woff2")');
fonts.set(name,face.load().then(f=>document.fonts.add(f)).catch(()=>{fonts.delete(name);throw Error('Font unavailable. Choose another typeface.')}))
}
await fonts.get(name)
}
function limit(o){return o.limit==='Full size'?8192:+o.limit}
function fit(){
const c=$('stage').querySelector('canvas');if(!c)return;
const box=$('stage'),scale=$('zoom').value==='Fit'?Math.min((box.clientWidth-44)/c.width,(box.clientHeight-44)/c.height):parseInt($('zoom').value)/100;
c.style.width=Math.max(1,c.width*scale)+'px'
}
new ResizeObserver(fit).observe($('stage'));
// Sample the adjusted picture before adding frame text and branding.
function drawHistogram(pic){
const small=canvas(192,128),ctx=small.getContext('2d');
ctx.drawImage(pic,0,0,192,128);
const data=ctx.getImageData(0,0,192,128).data;
const bins=Array.from({length:4},()=>new Uint32Array(256));
let count=0,total=0;
for(let i=0;i<data.length;i+=4){
if(!data[i+3])continue;
const light=Math.round(data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722);
bins[0][light]++;total+=light;count++;
for(let j=0;j<3;j++)bins[j+1][data[i+j]]++
}
const graph=$('histogram'),pen=graph.getContext('2d');
pen.fillStyle='#142239';pen.fillRect(0,0,512,148);
pen.fillStyle='#34485b';for(let x=0;x<512;x+=128)pen.fillRect(x,0,1,148);
pen.globalCompositeOperation='screen';
const max=Math.max(1,...bins.map(b=>Math.max(...b)));
bins.forEach((bin,i)=>{
pen.fillStyle=['#808991','#eb4949','#39ad62','#357ceb'][i];
for(let k=0;k<256;k++){
const h=144*Math.sqrt(bin[k]/max);pen.fillRect(k*2,148-h,2,h)
}
});
pen.globalCompositeOperation='source-over';
const pct=n=>(100*n/Math.max(1,count)).toFixed(1)+'%';
$('toneSummary').textContent=count?'Mean brightness '+Math.round(total/count)+' / 255 · Black '+pct(bins[0][0])+' · White '+pct(bins[0][255]):'No opaque pixels'
}
const scope=document.createElement('details');
scope.className='pad';
scope.innerHTML='<summary>Live RGB histogram</summary><canvas id="histogram" width="512" height="148" style="width:100%;margin:10px 0"></canvas><small id="toneSummary"></small><small>Sampled before branding. Bar heights use a square-root scale to reveal smaller peaks.</small>';
root.querySelector('[data-pane="Effects"]').prepend(scope);
const instructions=document.createElement('small');
instructions.textContent='Zoom in or change the crop ratio, then drag the photo in the preview to reposition it.';
$('uncrop').before(instructions);
const stage=$('stage');
let drag;
stage.addEventListener('pointerdown',event=>{
const item=active(),o=options();
if(!item||event.target.tagName!=='CANVAS'||event.button!==0||$('zoom').value!=='Fit')return;
const g=geometry(item.w,item.h,o,Math.min(1350,limit(o)));
const w=o.turn%180?item.h:item.w,h=o.turn%180?item.w:item.h;
const scale=Math.max(g.cw/w,g.ch/h)*o.crop/100;
const z=event.target.getBoundingClientRect().width/g.W;
drag={id:event.pointerId,x:event.clientX,y:event.clientY,panX:o.panX,panY:o.panY,dx:(w*scale-g.cw)*z,dy:(h*scale-g.ch)*z};
stage.setPointerCapture(event.pointerId)
});
stage.addEventListener('pointermove',event=>{
if(!drag||drag.id!==event.pointerId)return;
if(drag.dx>1)$('panX').value=drag.panX-(event.clientX-drag.x)*200/drag.dx;
if(drag.dy>1)$('panY').value=drag.panY-(event.clientY-drag.y)*200/drag.dy;
schedule()
});
stage.addEventListener('lostpointercapture',()=>{drag=null});
function schedule(){
const r=++revision;clearTimeout(timer);
for(const el of all('input[type=range]'))el.previousElementSibling.value=el.value;
all('[data-style]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.style===selectedPreset));
const o=options(),item=active();
const many=o.scope==='All photos'&&queue.length>1;
$('hint').textContent=['TXT','CSV','JSON'].includes(o.format)?'Only checked details are included. No photos or source filenames.':o.format==='PDF'?'One PDF with rendered photos. Transparent areas print white.':(many?'Images will be packaged as a ZIP. ':'')+(o.format==='JPG'?'JPEG uses white behind transparent areas.':'Transparency supported.');
$('sheet').disabled=o.format!=='PDF';$('quality').disabled=!['JPG','WebP','PDF'].includes(o.format);
for(const id of ['quick','download','cloud','copy','remove','clear'])if($(id))$(id).disabled=!item;
scope.hidden=!item;
if(!item){$('stage').textContent='Drop or paste photos here';$('outputSize').textContent=$('feedback').textContent='';return}
const g=geometry(item.w,item.h,o,limit(o));
$('outputSize').textContent=g.W+' × '+g.H+' px';
$('feedback').textContent='Updating preview…';
timer=setTimeout(async()=>{
try{
await font(o.font);if(r!==revision)return;
const {canvas:c,reduced}=frame(item,item.preview,o,Math.min(1350,limit(o)),logo,comparison,drawHistogram);
c.style.touchAction=(o.crop>100||o.ratio!=='Original')&&$('zoom').value==='Fit'?'none':'auto';
c.style.cursor=c.style.touchAction==='none'?'move':'auto';
c.setAttribute('aria-label','Framed photo preview');$('stage').replaceChildren(c);fit();
$('feedback').textContent=(comparison?'Effects hidden in preview only. ':'')+(reduced?'Caption scaled to fit. ':'')+Object.keys(selected(item,o)).length+' details · '+(o.background==='Transparent'?'Transparent frame':o.background+' frame')
}catch(e){if(r===revision){$('feedback').textContent=e.message;$('stage').textContent='Adjust the frame or details to continue.'}}
},55)
}

function download(blob,name){
const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function encode(item,o,type){
let bitmap,c;
try{
bitmap=await createImageBitmap(item.file,{imageOrientation:'from-image'});
c=frame(item,bitmap,o,limit(o),logo).canvas;
const mime=type==='JPG'?'image/jpeg':'image/'+type.toLowerCase();
if(type==='JPG'){
const ctx=c.getContext('2d');ctx.globalCompositeOperation='destination-over';ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
}
const blob=await new Promise(resolve=>c.toBlob(resolve,mime,o.quality/100));
if(!blob||blob.type!==mime)throw Error(type+' encoding failed. Try a smaller size or PNG.');
const w=c.width,h=c.height;
bitmap.close();bitmap=null;c.width=1;
const proof=await createImageBitmap(blob);
try{
if(proof.width!==w||proof.height!==h)throw Error('The encoded image dimensions changed. Try a smaller output size.');
}finally{proof.close()}
return {blob,w,h}
}finally{bitmap?.close();if(c)c.width=1}
}
async function album(items,o){
const pdf=await PDFLib.PDFDocument.create();
const contact=o.sheet==='Contact sheet';
let page;
for(const [i,item] of items.entries()){
progress(i,items);
const {blob,w,h}=await encode(item,{...o,limit:contact?String(Math.min(limit(o),1500)):o.limit},'JPG');
const photo=await pdf.embedJpg(await blob.arrayBuffer());
const actual=o.sheet==='Photo size';
const [pw,ph]=actual?[w*72/300,h*72/300]:o.sheet==='Letter'?[612,792]:o.sheet==='A4 landscape'?[841.89,595.28]:[595.28,841.89];
if(!contact||i%6===0)page=pdf.addPage([pw,ph]);
const m=actual?0:20,aw=(pw-2*m)/(contact?2:1),ah=(ph-2*m)/(contact?3:1);
const scale=Math.min((aw-(contact?10:0))/w,(ah-(contact?10:0))/h);
page.drawImage(photo,{x:m+(contact?i%2:0)*aw+(aw-w*scale)/2,y:ph-m-(contact?Math.floor(i%6/2):0)*ah-(ah+h*scale)/2,width:w*scale,height:h*scale})
}
const bytes=await pdf.save();
const proof=await PDFLib.PDFDocument.load(bytes);
if(proof.getPageCount()!==Math.ceil(items.length/(contact?6:1)))throw Error('Incomplete album. Try a smaller batch.');
return new Blob([bytes],{type:'application/pdf'})
}
function progress(i,items){message('Rendering photo '+(i+1)+' of '+items.length+'…')}
async function save(cloud=false,quick=false){
if(busy||!active())return;
const o=options(),type=quick?'JPG':o.format,items=quick||o.scope==='Current photo'?[active()]:queue.slice();
const stem=o.prefix.trim().replace(/[\\/:*?"<>|]/g,'-')||'PhotoZone';
let name=stem+'.'+type.toLowerCase(),blob;
lock(true);
try{
const personal=['gps','location','artist','date','rights'].filter(k=>items.some(item=>selected(item,o)[k]));
if(personal.length&&!confirm('This export includes '+personal.map(k=>fields[k]).join(', ')+'. Continue?'))return;
if(['TXT','CSV','JSON'].includes(type)){
const mime={TXT:'text/plain',CSV:'text/csv',JSON:'application/json'}[type];
blob=new Blob([report(items,o,type)],{type:mime+';charset=utf-8'})
}else{
await font(o.font);
if(type==='PDF')blob=await album(items,o);
else if(items.length===1){progress(0,items);blob=(await encode(items[0],o,type)).blob}
else{
const zip=new JSZip();
for(const [i,item] of items.entries()){
progress(i,items);
zip.file(stem+'-'+String(i+1).padStart(2,'0')+'.'+type.toLowerCase(),(await encode(item,o,type)).blob)
}
blob=await zip.generateAsync({type:'blob'});name=stem+'.zip'
}
}
if(cloud){
if(!window.PZCCloudSave)throw Error('Cloud unavailable. Download the result instead.');
await window.PZCCloudSave.save([{name,blob}],{folder:'Tools/EXIF Photo Border'})
}else download(blob,name);
message('');$('feedback').textContent=name+' · '+(blob.size/1024).toFixed(1)+' KB'
}catch(e){message(e.message||'Export failed. Try fewer photos or a smaller edge.')}
finally{lock(false)}
}
$('quick').onclick=()=>save(false,true);$('download').onclick=()=>save();
if($('cloud'))$('cloud').onclick=()=>save(true);
$('add').onclick=()=>$('files').click();
$('files').onchange=()=>{const list=[...$('files').files];$('files').value='';load(list)};
$('demo').onclick=()=>{if(queue.length&&!queue[0].demo&&!confirm('Replace the current photos with the example?'))return;queue.length=0;$('look').add(new Option("Custom","Custom")); pick(-1);example()};
root.ondragover=e=>e.preventDefault();root.ondrop=e=>{e.preventDefault();load([...e.dataTransfer.files])};
document.addEventListener('paste',e=>{if(!e.target.closest('input,textarea,[contenteditable]'))load([...e.clipboardData.files])});
$('prev').onclick=()=>pick(current-1);$('next').onclick=()=>pick(current+1);
$('remove').onclick=()=>{queue.splice(current,1);pick(Math.min(current,queue.length-1))};
$('clear').onclick=()=>{if(queue.length>1&&!confirm('Clear all photos and edits?'))return;queue.length=0;pick(-1)};
$('compare').onclick=()=>{comparison=!comparison;$('compare').setAttribute('aria-pressed',comparison);schedule()};
$('zoom').onchange=()=>{fit();schedule()};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await root.querySelector('.viewer').requestFullscreen()}catch{message('Full screen is unavailable in this browser. Use preview zoom.')}};
document.addEventListener('fullscreenchange',()=>$('full').textContent=document.fullscreenElement?'Exit':'Expand');
for(const b of all('[data-tab]'))b.onclick=()=>switchTab(b.dataset.tab);
for(const b of all('[data-style]')){
b.style.setProperty('--mat','#'+presets[b.dataset.style][0]);b.onclick=()=>style(b.dataset.style)
}
$('exportTab').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();switchTab('Export');root.querySelector('.editor').scrollIntoView()};
const jump=document.createElement('button');jump.id='mobilePreview';jump.className='primary';jump.textContent='View photo ↑';jump.onclick=()=>root.querySelector('.viewer').scrollIntoView();root.querySelector('.editor').append(jump);
$('settings').addEventListener('input',e=>{
const el=e.target;
if(el.type==='file')return;
if(el.id==='look')look();
else if(el.id==='showEmpty')details();
else if(el.closest('[data-pane="Frame"]'))selectedPreset='';
else if(['brightness','contrast','saturation','warmth','fade','grain','vignette'].includes(el.id)){
if(!$('look').querySelector('[value="Custom"]'))$('look').add(new Option('Custom','Custom'));$('look').value='Custom'
}
schedule()
});
$('uncrop').onclick=()=>{set('ratio turn flip vertical crop panX panY',['Original',0,false,false,100,0,0]);schedule()};
$('reset').onclick=()=>{
for(const el of styleFields){
if(el.type==='checkbox')el.checked=el.defaultChecked;
else if(el.tagName==='SELECT')el.selectedIndex=0;
else el.value=el.defaultValue
}
style('Gallery')
};
$('basic').onclick=()=>{show=new Set(['camera','lens','aperture','shutter','iso','focal']);details();schedule()};
$('none').onclick=()=>{show.clear();details();schedule()};
$('revert').onclick=()=>{if(active()){active().values={...active().original};details();schedule()}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(report([active()],options(),'txt'));$('feedback').textContent='Details copied.'}catch{message('Clipboard unavailable. Download TXT instead.')}};
$('logo').onchange=async()=>{
const file=$('logo').files[0];if(!file)return;
try{
if(file.size>8000000)throw Error();
const img=await createImageBitmap(file);
logo?.close();logo=img;schedule()
}catch{message('Choose a PNG, JPEG or WebP logo under 8 MB.')}
};
$('noLogo').onclick=()=>{logo?.close();logo=null;$('logo').value='';schedule()};
$('saveStyle').onclick=()=>download(new Blob([JSON.stringify({type:'photozone-border-v1',settings:Object.fromEntries(styleFields.map(el=>[el.id,get(el)]))},null,2)],{type:'application/json'}),'photo-border.json');
$('loadStyle').onclick=()=>$('styleFile').click();
$('styleFile').onchange=async()=>{
const f=$('styleFile').files[0];$('styleFile').value='';if(!f)return;
try{
if(f.size>32000)throw Error();
const style=JSON.parse(await f.text());if(style.type!=='photozone-border-v1')throw Error();
for(const el of styleFields){
const test=el.cloneNode(true),v=style.settings[el.id];
if(el.type==='checkbox')test.checked=v;else test.value=v;
if(get(test)!==v||!test.checkValidity())throw Error()
}
for(const el of styleFields)el[el.type==='checkbox'?'checked':'value']=style.settings[el.id];
selectedPreset='';message('');schedule()
}catch{message('Choose a valid PhotoZone border style JSON file.')}
};
pick(-1);example()
})();
