import {chromium} from "playwright";import AxeBuilder from "@axe-core/playwright";import assert from "node:assert/strict";
const base=process.env.TEST_URL||"http://127.0.0.1:8792",browser=await chromium.launch({headless:true});
const ctx=await browser.newContext({acceptDownloads:true});const sender=await ctx.newPage(),receiver=await ctx.newPage();const errors=[];for(const p of [sender,receiver])p.on("pageerror",e=>errors.push(e.message));
try{
 await sender.goto(base+"/private");const axe=await new AxeBuilder({page:sender}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.deepEqual(axe.violations.map(x=>x.id),[]);
 await sender.getByLabel("Choose private files").setInputFiles({name:"hidden-name.txt",mimeType:"text/plain",buffer:Buffer.from("private bytes")});await sender.getByLabel("Burn after one retrieval").check();await sender.getByRole("button",{name:"Encrypt and create link"}).click();
 await sender.getByRole("heading",{name:"Private link ready"}).waitFor({timeout:20000});const invitation=await sender.getByLabel("Private invitation").inputValue();assert.match(invitation,/#[A-F0-9]{16}\.[a-f0-9]{48}\.[a-f0-9]{64}$/);
 await receiver.goto(invitation);await receiver.getByRole("button",{name:"Decrypt file",exact:true}).click();await receiver.getByRole("link",{name:"Save hidden-name.txt"}).waitFor({timeout:20000});const result=await receiver.evaluate(async()=>{const a=document.querySelector('a[download="hidden-name.txt"]');return await(await fetch(a.href)).text();});assert.equal(result,"private bytes");
 const third=await ctx.newPage();await third.goto(invitation);await third.getByRole("button",{name:"Decrypt file",exact:true}).click();await third.getByText("File unavailable or access denied.").waitFor();await third.close();assert.deepEqual(errors,[]);
 console.log("Private Drop encryption, metadata recovery, and single-retrieval test passed");
}finally{await browser.close();}
