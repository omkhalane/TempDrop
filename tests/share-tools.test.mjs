import {test} from "node:test";import assert from "node:assert/strict";import {vcard,locationNote} from "../src/lib/share-tools.ts";
test("contact fields cannot inject vCard properties",()=>{const c=vcard("A\nTEL:bad","123","x@example.test");assert.ok(c.includes("FN:A\\nTEL:bad"));assert.equal(c.split("\r\n").filter(s=>s.startsWith("TEL:")).length,1);assert.throws(()=>vcard("","",""));});
test("location note validates coordinate bounds",()=>{assert.throws(()=>locationNote(91,0,1));assert.throws(()=>locationNote(0,Infinity,1));assert.match(locationNote(18.5,73.8,50),/18\.50000, 73\.80000/);});
