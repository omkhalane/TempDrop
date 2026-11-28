import {test} from "node:test";import assert from "node:assert/strict";import {cropRect,rotatedSize,wav,waveform} from "../src/lib/local-media.ts";import {inspectZip,unsafeZipPath} from "../src/lib/archive-inspect.ts";
test("crop and rotated export dimensions",()=>{assert.deepEqual(cropRect(400,200,"1:1"),{x:100,y:0,width:200,height:200});assert.deepEqual(rotatedSize(400,200,90,200),{width:100,height:200});});
test("PCM WAV headers and mono samples",()=>{const v=new DataView(wav([Float32Array.of(1,-1),Float32Array.of(1,-1)],8000,0,2/8000,true));assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(40,true),4);assert.equal(v.getInt16(44,true),32767);assert.equal(v.getInt16(46,true),-32768);assert.deepEqual(waveform(Float32Array.of(.5,-1),2),[.5,1]);});
test("ZIP traversal and malformed archives",async()=>{assert.equal(unsafeZipPath("../x"),true);assert.equal(unsafeZipPath("folder/file.txt"),false);assert.equal(unsafeZipPath("C:/x"),true);const end=new ArrayBuffer(22);new DataView(end).setUint32(0,0x06054b50,true);assert.deepEqual(await inspectZip(new Blob([end])),[]);await assert.rejects(inspectZip(new Blob([new Uint8Array(22)])),/ZIP end/);});

import {customCropRect} from "../src/lib/local-media.ts";
test("custom crop rectangle is rounded and constrained to source dimensions",()=>{assert.deepEqual(customCropRect(1000,500,10,20,50,60),{x:100,y:100,width:500,height:300});assert.throws(()=>customCropRect(100,100,90,0,20,100));assert.throws(()=>customCropRect(100,100,0,0,0,100));assert.throws(()=>customCropRect(100,100,NaN,0,10,10));});

test("audio gain and fades are bounded and silence endpoints",()=>{const a=new Float32Array(8000).fill(.5),v=new DataView(wav([a],8000,0,1,false,false,{gain:2,fadeIn:.25,fadeOut:.25}));assert.equal(v.getInt16(44,true),0);assert.equal(v.getInt16(44+4000*2,true),32767);assert.equal(v.getInt16(44+7999*2,true),0);assert.throws(()=>wav([a],8000,0,1,false,false,{gain:3}));});

import {boundedMap} from "../src/lib/bounded-jobs.ts";
test("download scheduler preserves order and limits concurrent work",async()=>{let active=0,peak=0;const result=await boundedMap([3,1,2,4],2,async n=>{active++;peak=Math.max(active,peak);await new Promise(r=>setTimeout(r,n*5));active--;return n*2;});assert.deepEqual(result,[6,2,4,8]);assert.equal(peak,2);await assert.rejects(boundedMap([1],3,async n=>n));});
