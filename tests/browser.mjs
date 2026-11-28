import {chromium} from "playwright";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
const base=process.env.TEST_URL||"http://127.0.0.1:8788";
const browser=await chromium.launch({headless:true});
const ctx=await browser.newContext({viewport:{width:1280,height:800},acceptDownloads:true});
const page=await ctx.newPage();
const errors=[];page.on("pageerror",e=>errors.push(e.message));
async function visible(locator){await locator.waitFor({state:"visible",timeout:15000});}
async function axe(label){const results=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.deepEqual(results.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],label);}
try{
 await page.goto(base);await visible(page.getByRole("heading",{name:"Send something"}));
 await page.keyboard.press("Tab");assert.equal(await page.evaluate(()=>document.activeElement?.textContent?.trim()),"Skip to main content");
 await axe("Desktop home");
 await page.setViewportSize({width:360,height:780});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),"Mobile horizontal overflow");
 await axe("Mobile home");
 await page.getByRole("button",{name:"Text",exact:true}).click();
 await page.getByLabel("Text snippet").fill("Accessible browser test");
 await page.getByRole("button",{name:"Create transfer"}).click();
 await visible(page.getByRole("heading",{name:"Your transfer is ready"}));
 const code=await page.getByLabel("Share code",{exact:true}).inputValue();assert.match(code,/^[A-F0-9]{16}$/);
 const receiver=await ctx.newPage();await receiver.goto(base+"/?code="+code);
 await receiver.getByRole("button",{name:"Find transfer"}).click();
 await receiver.getByRole("button",{name:"Read text snippet"}).click();
 await receiver.getByLabel("Received text").waitFor();assert.equal(await receiver.getByLabel("Received text").inputValue(),"Accessible browser test");
 await receiver.close();
 page.once("dialog",d=>d.accept());await page.getByRole("button",{name:"Revoke transfer"}).click();await visible(page.getByText("Transfer revoked.",{exact:true}));
 const missing=await page.request.get(base+"/api/metadata/"+code);assert.equal(missing.status(),404);
 await page.getByRole("button",{name:"Files",exact:true}).click();
 await page.locator('input[type=file][multiple]').setInputFiles({name:"hello.txt",mimeType:"text/plain",buffer:Buffer.from("hello file")});
 await page.getByRole("button",{name:"Create transfer"}).click();await visible(page.getByRole("heading",{name:"Your transfer is ready"}));
 const fileCode=await page.getByLabel("Share code",{exact:true}).inputValue();
 await page.goto(base+"/?code="+fileCode);await page.getByRole("button",{name:"Find transfer"}).click();
 const downloadPromise=page.waitForEvent("download");await page.getByRole("button",{name:"Download hello.txt"}).click();assert.equal((await downloadPromise).suggestedFilename(),"hello.txt");
 await page.goto(base);await page.getByRole("button",{name:"Bundle",exact:true}).click();await page.locator('input[type=file][multiple]').setInputFiles({name:"bundle.txt",mimeType:"text/plain",buffer:Buffer.from("bundle file")});await page.getByLabel("Add a note or links (optional)").fill("bundle note");await page.getByRole("button",{name:"Create transfer"}).click();await visible(page.getByRole("heading",{name:"Your transfer is ready"}));const bundleCode=await page.getByLabel("Share code",{exact:true}).inputValue();await page.goto(base+"/?code="+bundleCode);await page.getByRole("button",{name:"Find transfer"}).click();await page.getByRole("button",{name:"Read text snippet"}).click();await visible(page.getByLabel("Received text"));assert.equal(await page.getByLabel("Received text").inputValue(),"bundle note");const zip=page.waitForEvent("download");await page.getByRole("button",{name:"Download all as ZIP"}).click();assert.equal((await zip).suggestedFilename(),"tempdrop-"+bundleCode+".zip");
 await page.goto(base+"/status");await visible(page.getByRole("heading",{name:"System status"}));await visible(page.getByRole("heading",{name:"Operational",exact:true}));await axe("System status");
 await page.goto(base+"/room");await visible(page.getByRole("heading",{name:"TempDrop Rooms"}));await page.getByRole("button",{name:"Deploy New Room"}).click();await page.getByLabel("Display name").fill("BrowserTester");await page.getByRole("button",{name:"Join room"}).click();await visible(page.getByLabel("Message",{exact:true}));await page.getByLabel("Message",{exact:true}).fill("Browser message");await page.getByRole("button",{name:"Send message"}).click();await visible(page.getByText("Browser message",{exact:true}));
 await page.getByRole("button",{name:"Edit message"}).click();await page.getByLabel("Message",{exact:true}).fill("Edited browser message");await page.getByRole("button",{name:"Send message"}).click();await visible(page.getByText("Edited browser message",{exact:true}));
 for(const path of ["/about","/contact","/donate"]){await page.goto(base+path);await visible(page.getByRole("heading",{level:1}));await axe(path);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),path+" mobile overflow");}
 assert.deepEqual(errors,[]);console.log("Browser smoke and axe checks passed");
}catch(e){await page.screenshot({path:"browser-failure.png",fullPage:true});throw e;}finally{await browser.close();}
