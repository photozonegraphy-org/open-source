const fs=require("node:fs")
const {buildSync}=require("esbuild")
fs.mkdirSync("../vendor",{recursive:true})
const packages=new Set()
for(const [name,contents] of Object.entries({
editor: 'export {basicSetup} from "codemirror";export {EditorView,keymap} from "@codemirror/view";export {EditorState,Compartment,Prec} from "@codemirror/state";export {undo,redo,indentWithTab,toggleComment} from "@codemirror/commands";export {openSearchPanel} from "@codemirror/search";export {oneDark} from "@codemirror/theme-one-dark";export {html} from "@codemirror/lang-html";export {css} from "@codemirror/lang-css";export {javascript as js} from "@codemirror/lang-javascript";export {parse,serialize,parseFragment} from "parse5";',
format: 'import {format} from "prettier/standalone";import * as html from "prettier/plugins/html";import * as babel from "prettier/plugins/babel";import * as estree from "prettier/plugins/estree";import * as css from "prettier/plugins/postcss";export function pretty(source,lang){return format(source,{parser:lang==="js"?"babel":lang,plugins:[html,css,babel,estree],printWidth:86})}'
})){
 const r=buildSync({stdin:{contents,resolveDir:process.cwd()},bundle:true,format:"iife",globalName:name==="editor"?"PZEditor":"PZFormat",minify:true,legalComments:"inline",metafile:true,outfile:"../vendor/"+name+".js"})
 for(const source of Object.keys(r.metafile.inputs)){
 const m=source.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)
 if(m)packages.add(m[1])
 }
}
const notices=[]
for(const pkg of [...packages].sort()){
 const root="node_modules/"+pkg+"/",p=JSON.parse(fs.readFileSync(root+"package.json","utf8"))
 const license=fs.readdirSync(root).find(f=>/^licen[cs]e(\.(txt|md))?$/i.test(f))
 if(!license)throw Error("Check license for "+pkg)
 notices.push(pkg+" "+p.version+"\n"+fs.readFileSync(root+license,"utf8"))
}
fs.writeFileSync("../vendor/NOTICE.txt",notices.join("\n\n"))
console.log("Built",packages.size,"licensed packages")