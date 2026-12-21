"use strict"
;(()=>{
 const assets=/*BUNDLE*/null
 const frame=document.getElementById("text-editor")
 window.addEventListener("message",event=>{
  if(event.source!==frame.contentWindow||event.data?.type!=="pz-text-height"||!Number.isFinite(event.data.height))return
  frame.height=Math.min(3200,Math.max(400,Math.ceil(event.data.height)+3))
 })
 const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("")
 const policy="default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'"
 frame.srcdoc='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><style>'+assets.css+'</style></head><body>'+assets.html+'<script nonce="'+nonce+'">'+assets.js+'</script></body></html>'
})()