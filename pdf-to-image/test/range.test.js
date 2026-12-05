import {test} from "node:test";
import assert from "node:assert/strict";
import {pageNumbers} from "../src/engine.js";
test("blank range selects every page",()=>assert.deepEqual(pageNumbers("",3),[1,2,3]));
test("ranges retain order, clip to the document and skip duplicates",()=>assert.deepEqual(pageNumbers("3, 1–4, 3",3),[3,1,2]));
test("reject invalid ranges",()=>{for(const text of ["3-2","0","one"])assert.throws(()=>pageNumbers(text,4));});
test("reject invalid document length",()=>assert.throws(()=>pageNumbers("",-1)));
