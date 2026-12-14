'use strict';
// Metadata and geometry shared by preview, print and downloads.
const BorderCore=(()=>{
const fields={title:'Title',camera:'Camera',lens:'Lens',focal:'Focal length',aperture:'Aperture',shutter:'Shutter speed',iso:'ISO',equiv:'35 mm equivalent',bias:'Exposure bias',program:'Exposure program',meter:'Metering',wb:'White balance',flash:'Flash',size:'Original pixels',date:'Captured',artist:'Photographer',rights:'Copyright',location:'Location',gps:'GPS coordinates',note:'Caption'};
const defaults=['title','camera','lens','focal','aperture','shutter','iso','note'];
function extract(groups,w,h){
const tags={...groups.xmp,...groups.iptc,...groups.exif};
const get=(...keys)=>{
for(const k of keys){
const t=tags[k];if(!t)continue;
const v=t.description??t.value;
if(typeof v==='string'||typeof v==='number')return String(v).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,180)
}
return ''
};
function num(key){
const v=tags[key]?.value;
if(Array.isArray(v)&&v.length===2&&v[1])return v[0]/v[1];
return typeof v==='number'?v:parseFloat(get(key))
}
const make=get('Make'),model=get('Model'),t=num('ExposureTime'),a=num('FNumber'),f=num('FocalLength'),iso=get('ISOSpeedRatings','PhotographicSensitivity','ISO'),gps=groups.gps;
return {title:'',camera:model.toLowerCase().startsWith(make.toLowerCase())?model:[make,model].filter(Boolean).join(' '),lens:get('LensModel','Lens','LensInfo'),
focal:f>0?+f.toFixed(2)+' mm':'',aperture:a>0?'f/'+ +a.toFixed(2):'',shutter:t>0?(t<.5&&Math.abs(1/t-Math.round(1/t))<.01?'1/'+Math.round(1/t):+t.toPrecision(5))+' s':get('ExposureTime'),iso:iso?'ISO '+iso.replace(/^ISO\s*/i,''):'',
equiv:num('FocalLengthIn35mmFilm')>0?num('FocalLengthIn35mmFilm')+' mm equiv.':'',bias:get('ExposureBiasValue'),program:get('ExposureProgram'),meter:get('MeteringMode'),wb:get('WhiteBalance'),flash:get('Flash'),size:w+' × '+h,date:get('DateTimeOriginal','DateTimeDigitized','CreateDate').replace(/^(\d{4}):(\d\d):/,'$1-$2-'),artist:get('Artist','By-line','creator'),rights:get('Copyright','Copyright Notice'),location:[get('City'),get('Country','Country/Primary Location Name')].filter(Boolean).join(', '),
gps:Number.isFinite(gps?.Latitude)&&Number.isFinite(gps?.Longitude)?gps.Latitude.toFixed(5)+', '+gps.Longitude.toFixed(5):'',note:''}
}
function selected(item,o){
return Object.fromEntries(Object.keys(fields).filter(k=>o.show.includes(k)&&item.values[k]?.trim()).map(k=>[k,item.values[k].trim()]))
}
function csvCell(s){
let value=String(s??'');
if(/^\s*[=+\-@]/.test(value)||/^[\t\r\n]/.test(value))value="'"+value;
return '"'+value.replaceAll('"','""')+'"'
}
function report(items,o,type){
const data=items.map((item,i)=>({photo:i+1,...selected(item,o)}));
const keys=['photo',...Object.keys(fields).filter(k=>data.some(d=>d[k]))];
const label=k=>fields[k]||'Photo';
if(type==='json')return JSON.stringify(data,null,2);
if(type==='csv')return '\ufeff'+[keys.map(label),...data.map(d=>keys.map(k=>d[k]))].map(r=>r.map(csvCell).join(',')).join('\r\n');
return data.map(row=>Object.entries(row).map(([k,v])=>label(k)+': '+v).join('\n')).join('\n\n')
}
function geometry(w,h,o,limit){
if(o.turn%180)[w,h]=[h,w];
const ratio=o.ratio==='Original'?w/h:o.ratio.split(':').reduce((a,b)=>+a/+b);
const cw=Math.min(w,h*ratio),ch=cw/ratio;
const u=Math.min(cw,ch)/100;
const inset=o.margin*u;
const W=cw+2*inset,H=ch+2*inset+o.band*u;
const scale=Math.min(1,limit/Math.max(W,H),Math.sqrt(24000000/(W*H)));
return {W:Math.max(1,Math.round(W*scale)),H:Math.max(1,Math.round(H*scale)),cw:cw*scale,ch:ch*scale,u:u*scale,inset:inset*scale}
}
return {fields,defaults,extract,selected,report,geometry}
})();
if(typeof module!=='undefined')module.exports=BorderCore;
