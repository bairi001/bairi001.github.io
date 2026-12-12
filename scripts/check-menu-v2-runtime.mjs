import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
const root=fileURLToPath(new URL("../",import.meta.url));
const chrome=["google-chrome","chromium","chromium-browser"].find(c=>spawnSync("which",[c]).status===0);
if(!chrome)throw Error("Chrome/Chromium unavailable");
const port=18779,debug=18780,url="http://127.0.0.1:"+port+"/scripts/fixtures/menu-v2-harness.html";
const profile=await mkdtemp(path.join(tmpdir(),"menu-v2-chrome-"));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn("python3",["scripts/serve-menu-review.py","--port",String(port),"--quiet","--qa"],{cwd:root,stdio:"ignore"});
let browser,ws;
try{
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break;}catch{}if(i===59)throw Error("review server did not start");await sleep(100);}
 browser=spawn(chrome,["--headless=new","--no-sandbox",
    "--proxy-server=http://127.0.0.1:1","--proxy-bypass-list=localhost;127.0.0.1",
    "--disable-sync","--disable-component-update","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--no-first-run","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1","--window-size=1000,1000","--remote-debugging-port="+debug,"--user-data-dir="+profile,url],{stdio:"ignore"});
 let target;
 for(let i=0;i<100;i++){try{const pages=await (await fetch("http://127.0.0.1:"+debug+"/json/list")).json();target=pages.find(p=>p.type==="page"&&p.url===url);if(target)break;}catch{}await sleep(100);}
 if(!target)throw Error("Chrome review target not available");
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((ok,bad)=>{ws.addEventListener("open",ok,{once:true});ws.addEventListener("error",bad,{once:true});});
 let seq=0;
 function call(method,params){
  const id=++seq;
  return new Promise((ok,bad)=>{
   const timer=setTimeout(()=>{ws.removeEventListener("message",handler);bad(Error("CDP timeout "+method));},10000);
   function handler(event){const data=JSON.parse(event.data);if(data.id!==id)return;clearTimeout(timer);ws.removeEventListener("message",handler);if(data.error)bad(Error(JSON.stringify(data.error)));else ok(data.result);}
   ws.addEventListener("message",handler);ws.send(JSON.stringify({id,method,params}));
  });
 }
 let state;
 for(let i=0;i<160;i++){
  const result=await call("Runtime.evaluate",{expression:"({status:document.documentElement.dataset.menuV2Check||'',evidence:document.getElementById('result')?.textContent||''})",returnByValue:true});
  state=result.result.value;
  if(state.status==="pass"||state.status==="fail")break;
  await sleep(500);
 }
 console.log(state?.evidence||"No browser evidence");
 if(state?.status!=="pass")throw Error("Menu V2 Chromium QA did not pass: "+(state?.status||"timeout"));
 console.log("Isolated Chromium runtime PASS. No production booking POST, mail, calls or GA4.");
}finally{ws?.close();browser?.kill();server.kill();await sleep(500);await rm(profile,{recursive:true,force:true}).catch(()=>{});}
