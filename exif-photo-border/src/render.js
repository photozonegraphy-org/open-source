'use strict';
const BorderRender=(()=>{
function canvas(w,h){
const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c
}
function palette(img){
const c=canvas(64,64),ctx=c.getContext('2d');ctx.drawImage(img,0,0,64,64);
const d=ctx.getImageData(0,0,64,64).data,bins=new Map();
for(let i=0;i<d.length;i+=4){
if(d[i+3]<120)continue;
const key=(d[i]>>5)*64+(d[i+1]>>5)*8+(d[i+2]>>5);
let v=bins.get(key)||[0,0,0,0];for(let k=0;k<3;k++)v[k]+=d[i+k];v[3]++;bins.set(key,v)
}
return [...bins.values()].sort((a,b)=>b[3]-a[3]).slice(0,8).map(v=>'#'+v.slice(0,3).map(x=>Math.round(x/v[3]).toString(16).padStart(2,'0')).join(''))
}
function effects(ctx,o){
const {width:w,height:h}=ctx.canvas;
const {brightness,contrast,saturation,warmth,fade,grain,vignette}=o;
if(brightness!==100||contrast!==100||saturation!==100||warmth||fade||grain){
const pixels=ctx.getImageData(0,0,w,h),d=pixels.data;
const gain=brightness*contrast*(100-fade)/1e6,base=(128-contrast*1.28)*(1-fade/100)+fade*1.6,s=saturation/100;
let seed=176;
for(let i=0;i<d.length;i+=4){
const gray=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];
const b=base+gray*(1-s)*gain+(grain?(((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296-.5)*grain:0);
d[i]=d[i]*gain*s+b+warmth;d[i+1]=d[i+1]*gain*s+b;d[i+2]=d[i+2]*gain*s+b-warmth
}
ctx.putImageData(pixels,0,0)
}
if(vignette){
ctx.save();ctx.scale(w,h);
const v=ctx.createRadialGradient(.5,.5,.18,.5,.5,.73);v.addColorStop(0,'transparent');v.addColorStop(1,'rgba(0,0,0,'+vignette/100+')');ctx.fillStyle=v;ctx.fillRect(0,0,1,1);ctx.restore()
}
}
function photo(img,g,o,original){
const c=canvas(g.cw,g.ch),ctx=c.getContext('2d',{willReadFrequently:true});
const swap=o.turn%180,iw=swap?img.height:img.width,ih=swap?img.width:img.height;
const scale=Math.max(c.width/iw,c.height/ih)*o.crop/100;
ctx.imageSmoothingQuality='high';
ctx.save();ctx.translate(c.width/2+(c.width-iw*scale)*o.panX/200,c.height/2+(c.height-ih*scale)*o.panY/200);
ctx.scale(o.flip?-1:1,o.vertical?-1:1);ctx.rotate(o.turn*Math.PI/180);ctx.scale(scale,scale);ctx.drawImage(img,-img.width/2,-img.height/2);ctx.restore();
if(!original)effects(ctx,o);return c
}
function frame(item,img,o,limit,logo,original=false,inspect=null){
const g=BorderCore.geometry(item.w,item.h,o,limit);
const {W,H,u,cw,ch,inset:x}=g,y=x+(o.position==='Top'?o.band*u:0);
const c=canvas(W,H),ctx=c.getContext('2d'),pic=photo(img,g,o,original);
if(o.background==='Gradient'){
const gradient=ctx.createLinearGradient(0,0,W,H);gradient.addColorStop(0,o.paper);gradient.addColorStop(1,o.end);ctx.fillStyle=gradient
}else ctx.fillStyle=o.paper;
if(o.background!=='Transparent')ctx.fillRect(0,0,W,H);
if(o.background==='Soft photo'){
const small=canvas(24,Math.max(4,24*H/W));small.getContext('2d').drawImage(pic,0,0,small.width,small.height);
ctx.save();ctx.globalAlpha=.43;ctx.drawImage(small,0,0,W,H);ctx.restore()
}
ctx.beginPath();ctx.roundRect(x,y,cw,ch,o.radius*u);
if(o.shadow){ctx.save();ctx.shadowColor='rgba(0,0,0,.42)';ctx.shadowBlur=u*o.shadow;ctx.shadowOffsetY=u*o.shadow*.22;ctx.fillStyle=o.paper;ctx.fill();ctx.restore()}
ctx.save();ctx.clip();ctx.drawImage(pic,x,y,cw,ch);
if(o.mark){
ctx.save();ctx.globalAlpha=o.opacity/100;ctx.fillStyle=o.markColor;
const f=u*o.markSize;ctx.font=f+'px "'+o.font+'", sans-serif';ctx.textAlign=o.markPos==='Center'?'center':o.markPos==='Left'?'left':'right';ctx.textBaseline='middle';ctx.fillText(o.mark,o.markPos==='Center'?W/2:o.markPos==='Left'?x+u*3:x+cw-u*3,o.markPos==='Center'?y+ch/2:y+ch-u*3-f/2,cw-u*6);ctx.restore()
}
ctx.restore();
if(o.stroke){ctx.lineWidth=u*o.stroke/10;ctx.strokeStyle=o.accent;ctx.stroke()}
if(inspect)inspect(pic);
pic.width=1;
const top=o.position==='Top'?x:y+ch,height=u*o.band;
let left=Math.max(x,2*u),span=W-left*2;
if(o.rule){ctx.fillStyle=o.accent;ctx.fillRect(left,o.position==='Top'?top+height-u*.8:top+u*.8,span,Math.max(.5,u*.15))}
if(logo){
const factor=Math.min(span*.2/logo.width,height*.66/logo.height);
ctx.drawImage(logo,left,top+(height-logo.height*factor)/2,logo.width*factor,logo.height*factor);
const shift=logo.width*factor+u*2;left+=shift;span-=shift
}
const d=BorderCore.selected(item,o);
const sep={'Dot':'  ·  ','Bar':'  |  ','Slash':'  /  ','Space':'    '}[o.separator];
const line=keys=>keys.filter(k=>d[k]).map(k=>(o.labels?BorderCore.fields[k]+'  ':'')+d[k]).join(sep);
const main=[line(['title','camera']),line(['lens','artist','rights','note'])];
const specs=[line(['focal','aperture','shutter','iso','equiv','bias']),line(['program','meter','wb','flash','size','date','location','gps'])];
const split=o.layout==='Split'&&main.some(Boolean)&&specs.some(Boolean);
const sideWidth=split?span*.48:span;
let reduced=false;
function block(lines,start,align,bold){
const list=lines.map((text,i)=>({text,big:bold&&i===0})).filter(v=>v.text);
if(!list.length)return;
function layout(size){
let stack=[],total=0;
for(const {text,big} of list){
const z=size*(big?1.23:1),font=(big?'700 ':'400 ')+z+'px "'+o.font+'", sans-serif';
ctx.font=font;let str='';
const add=()=>{stack.push({str,font,z,big,dy:total+z*.72});total+=z*1.44;str=''};
for(const token of text.split(/(\s+)/u)){
if(ctx.measureText(str+token).width>sideWidth&&str)add();
if(ctx.measureText(token).width>sideWidth){
for(const letter of token){if(ctx.measureText(str+letter).width>sideWidth&&str)add();str+=letter}
}else str+=str?token:token.trimStart()
}
if(str)add()
}
return {stack,total}
}
let size=u*o.typeSize/10,l=layout(size);
for(let i=0;i<14&&l.total>height*.86;i++){
size*=Math.max(.4,Math.min(.94,Math.sqrt(height*.84/l.total)));l=layout(size);reduced=true
}
if(l.total>height*.9||size<u*.55)throw Error('Too much caption text. Increase caption height or hide some fields.');
ctx.textAlign=align;ctx.textBaseline='middle';
for(const r of l.stack){
ctx.font=r.font;ctx.fillStyle=r.big?o.accent:o.ink;
ctx.fillText(r.str.trim(),start,top+(height-l.total)/2+r.dy,sideWidth)
}
}
if(split){block(main,left,'left',true);block(specs,left+span,'right',false)}
else block([...main,...specs],o.layout==='Left'?left:left+span/2,o.layout==='Left'?'left':'center',true);
return {canvas:c,reduced}
}
return {frame,palette,canvas}
})();
