import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const chrome=["google-chrome","chromium","chromium-browser"].find(c=>spawnSync("which",[c]).status===0);
if(!chrome)throw Error("Chrome/Chromium unavailable");
const port=18779,url="http://127.0.0.1:"+port+"/scripts/fixtures/menu-v2-harness.html";
const server=spawn("python3",["scripts/serve-menu-review.py","--port",String(port),"--quiet"],{cwd:root,stdio:["ignore","pipe","pipe"]});
try{
 for(let i=0;i<60;i++){try{const r=await fetch(url);if(r.ok)break;}catch{}if(i===59)throw Error("review server did not start");await new Promise(r=>setTimeout(r,100));}
 const result=spawnSync(chrome,["--headless=new","--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--no-first-run","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1","--window-size=1000,1000","--virtual-time-budget=45000","--dump-dom",url],{encoding:"utf8",timeout:100000,maxBuffer:12*1024*1024});
 const output=result.stdout||"";
 const evidence=output.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1]||"";
 console.log(evidence);
 if(result.status!==0||!output.includes('data-menu-v2-check="pass"'))throw Error("Menu V2 Chromium QA failed: "+(result.error?.message||result.stderr?.slice(-800)||"see result"));
 console.log("Isolated Chromium runtime PASS. No production booking POST, mail, calls or GA4.");
}finally{server.kill();}
