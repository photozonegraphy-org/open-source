/*!
 * PhotoZone Graphy Open Source
 * Built for everyone. Open by design.
 *
 * An initiative by PhotoZone Graphy.
 *
 * Copyright (c) 2026 PhotoZone Graphy
 * SPDX-License-Identifier: MIT
 *
 * Website: https://photozonegraphy.com/
 * Open Source: https://opensource.photozonegraphy.com/
 * Repository: https://github.com/photozonegraphy-org/open-source
 */
import config from "../config.js";
import {openPdf,pageNumbers,defaultEdits,geometry,render,release,encode,batch,extension,safeName} from "./engine.js";

const $ = id => document.getElementById(id);
const items = [];
const layouts = ["workbench","filmstrip","compact"];
const editKeys = ["rotation","left","right","top","bottom","edge","flip","gray","invert","format","quality"];
let selected = -1, busy = false, revision = 0, painting = false, timer;
const status = text => { $("status").textContent=text; };
const active = () => items[selected];

document.title = config.name + " · PDF & image editor";
$("brand").textContent = config.name;
if (config.logo) {
  const img = new Image();
  img.alt="";
  img.onload=()=>$("mark").replaceWith(img);
  img.src=config.logo;
}
if (CSS.supports("color",config.accent)) document.documentElement.style.setProperty("--accent",config.accent);
$("filename").value=config.exportName;
$("layout").value=layouts.includes(config.layout) ? config.layout : "workbench";
function setLayout() {document.documentElement.dataset.layout=$("layout").value;}
$("layout").addEventListener("change",setLayout);
setLayout();

function controls() {
  const has=!!active();
  $("add").disabled=busy;
  $("editing").disabled=busy || !has;
  $("save").disabled=busy || !has;
  $("earlier").disabled=busy || selected<=0;
  $("later").disabled=busy || !has || selected>=items.length-1;
  $("remove").disabled=busy || !has;
  $("pages").inert=busy;
  $("output").disabled=busy;
  $("filename").disabled=busy;
}
function lock(value) {busy=value;controls();}

function refreshList() {
  const fragment=document.createDocumentFragment();
  items.forEach((item,index)=>{
    const button=document.createElement("button");
    button.className="page"; button.title=item.label; button.dataset.index=index;
    button.setAttribute("aria-pressed",String(index===selected));
    const number=document.createElement("small"), name=document.createElement("span");
    number.textContent=String(index+1).padStart(2,"0");
    name.textContent=item.label;
    button.append(number,name); fragment.append(button);
  });
  $("pages").replaceChildren(fragment); $("count").textContent=items.length;
}

function showEdits() {
  const item=active();
  if (!item) return;
  for (const key of editKeys) {
    const field=$(key);
    if (field.type==="checkbox") field.checked=item.edits[key];
    else field.value=key==="edge" && !item.edits.edge ? "" : item.edits[key];
  }
  const lossless=item.edits.format==="image/png";
  $("quality").disabled=lossless;
  $("qualityValue").value=lossless?"Lossless":item.edits.quality+"%";
}

// Coalesce edits while one preview is rendering and discard superseded results.
function queuePreview() {
  revision++;
  clearTimeout(timer); timer=setTimeout(paint,75);
}
async function paint() {
  if (painting) return;
  painting=true;
  let current;
  try {
    do {
      current=revision;
      const item=active();
      if (!item) {release($("preview"));return;}
      let proof;
      try {
        proof=await render(item,{previewEdge:1000,maxPixels:config.maxPixels,white:item.edits.format==="image/jpeg"});
        if (current!==revision) continue;
        const preview=$("preview");
        preview.width=proof.width;preview.height=proof.height;
        preview.getContext("2d").drawImage(proof,0,0);
        preview.hidden=false;
      } catch (error) {
        if (current===revision) { $("preview").hidden=true; status("Preview: "+error.message); }
      } finally {if (proof) release(proof);}
    } while(current!==revision);
  } finally {painting=false;}
}

function dimensions() {
  const box=active() && geometry(active());
  $("dimensions").textContent=box ? box.width+" × "+box.height+" px" : "";
}
function refresh() {
  refreshList(); controls(); showEdits(); dimensions();
  $("preview").hidden=true; $("empty").hidden=!!active();
  $("caption").textContent=active()?.label || "No page selected";
  queuePreview();
}
$("pages").addEventListener("click",event=>{
  const button=event.target.closest(".page");
  if (!button || busy) return;
  selected=Number(button.dataset.index);refresh();
  $("pages").children[selected]?.focus();
});
function move(step) {
  const next=selected+step;
  if (busy || next<0 || next>=items.length) return;
  [items[selected],items[next]]=[items[next],items[selected]];
  selected=next;refresh();
}
$("earlier").onclick=()=>move(-1);$("later").onclick=()=>move(1);
$("remove").onclick=async()=>{
  const [removed]=items.splice(selected,1);
  selected=Math.min(selected,items.length-1);refresh();
  if (removed.doc && !items.some(item=>item.doc===removed.doc)) await removed.doc.destroy();
};

for (const key of editKeys) {
  $(key).addEventListener(key==="quality"?"input":"change",()=>{
    const item=active(), field=$(key);
    if (!item || busy) return;
    if (!field.checkValidity()) {status("Enter a value within the displayed limits.");showEdits();return;}
    const previous=item.edits[key];
    item.edits[key]=field.type==="checkbox" ? field.checked : key==="format" ? field.value : Number(field.value);
    try {dimensions();} catch(error) {item.edits[key]=previous;status(error.message);showEdits();return;}
    showEdits();queuePreview();
  });
}
$("applyAll").onclick=()=>{
  const {format,quality}=active().edits;
  for (const item of items) Object.assign(item.edits,{format,quality});
  status("Applied compression settings to "+items.length+" pages.");
};
$("reset").onclick=()=>{active().edits=defaultEdits(config);showEdits();dimensions();queuePreview();status("Page settings restored.");};

function dialogResult(dialog) {
  dialog.returnValue="cancel";
  return new Promise(resolve=>{
    dialog.addEventListener("close",()=>resolve(dialog.returnValue),{once:true});
    dialog.showModal();
  });
}
async function askPassword(name,incorrect) {
  $("passwordText").textContent=(incorrect?"Incorrect password. Try again for ":"Enter the password for ")+name+".";
  $("password").value="";
  const answer=await dialogResult($("passwordDialog"));
  const value=$("password").value; $("password").value="";
  return answer==="ok" ? value : null;
}
async function choosePages(doc,file,capacity) {
  const dialog=$("rangeDialog");
  $("pdfInfo").textContent=file.name+" · "+doc.numPages+" pages";
  $("range").value=""; $("rangeError").textContent="";
  $("dpi").value=String(config.pdfDpi);
  const form=dialog.querySelector("form");
  let numbers;
  form.onsubmit=event=>{
    if(event.submitter?.value==="cancel") return;
    try {numbers=pageNumbers($("range").value,doc.numPages,capacity);}
    catch(error) {event.preventDefault();$("rangeError").textContent=error.message;}
  };
  const answer=await dialogResult(dialog);
  form.onsubmit=null;
  return answer==="ok" ? {numbers,dpi:Number($("dpi").value)} : null;
}
async function importFile(file,capacity) {
  const base=file.name.replace(/\.[^.]+$/,"") || "Untitled";
  if (file.type==="application/pdf" || /\.pdf$/i.test(file.name)) {
    const doc=await openPdf(file,incorrect=>askPassword(file.name,incorrect));
    let retained=false;
    try {
      const choice=await choosePages(doc,file,capacity);
      if (!choice) return [];
      const pages=[];
      for (const number of choice.numbers) {
        const page=await doc.getPage(number);
        const view=page.getViewport({scale:choice.dpi/72});
        pages.push({doc,number,dpi:choice.dpi,width:Math.max(1,Math.round(view.width)),height:Math.max(1,Math.round(view.height)),
          label:base+" · p"+number, edits:defaultEdits(config)});
        page.cleanup();
      }
      retained=true;
      return pages;
    } finally {if (!retained) await doc.destroy();}
  }
  if (!/\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name) && !/^image\/(jpeg|png|webp|gif|bmp)$/.test(file.type)) throw new Error("Unsupported file type.");
  const image=await createImageBitmap(file);
  try {
    if (image.width*image.height>config.maxPixels*4) throw new Error("Source image exceeds the decoding budget.");
    return [{file,width:image.width,height:image.height,label:base,edits:defaultEdits(config)}];
  } finally {image.close();}
}
async function importFiles(files) {
  if (busy || !files.length) return;
  lock(true);
  const errors=[], first=items.length;
  try {
    for (const file of files) {
      if (items.length>=config.maxItems) {errors.push("Page limit reached.");break;}
      status("Opening "+file.name+"…");
      try {items.push(...await importFile(file,config.maxItems-items.length));}
      catch(error) {errors.push(file.name+": "+error.message);}
    }
    if (items.length>first) selected=first;
    refresh();
    status(["Added "+(items.length-first)+" pages.",...errors].join(" "));
  } finally {lock(false);}
}
$("add").onclick=()=>$("files").click();
$("files").onchange=()=>{const files=[...$("files").files];$("files").value="";importFiles(files);};
for (const type of ["dragover","drop"]) document.addEventListener(type,event=>{
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  if (type==="dragover") document.body.classList.add("dragging");
  else {document.body.classList.remove("dragging");importFiles([...event.dataTransfer.files]);}
});
document.addEventListener("dragleave",event=>{if (!event.relatedTarget) document.body.classList.remove("dragging");});

$("save").onclick=async()=>{
  if (!active() || busy) return;
  lock(true);
  try {
    const mode=$("output").value, name=safeName($("filename").value);
    status("Preparing download…");
    const blob=mode==="single" ? await encode(active(),config.maxPixels) :
      await batch(items,mode,config,(i,n)=>status("Preparing page "+i+" of "+n+"…"));
    const ext=mode==="single" ? extension[blob.type] : mode;
    const url=URL.createObjectURL(blob), link=document.createElement("a");
    link.href=url; link.download=name+"."+ext;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    status("Prepared "+link.download+" · "+new Intl.NumberFormat().format(blob.size)+" bytes.");
  } catch (error) {status("Export: "+error.message);}
  finally {lock(false);}
};
refresh();
