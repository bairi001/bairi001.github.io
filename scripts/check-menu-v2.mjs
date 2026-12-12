import { readFile, stat, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = p => readFile(path.join(root,p),"utf8");
const assert = (ok,message) => { if (!ok) throw new Error(message); };
const master=JSON.parse(await read("data/prices.json"));
const byId=Object.fromEntries(master.items.map(item=>[item.id,item]));
assert(master.items.length===17 && Object.keys(byId).length===17,"17 unique master courses");
assert(byId.recovery70.price===5800 && byId.aromaFoot120.price===10500 && byId.aroma120.price===9980 && byId.aroma60.price===5500,"critical frozen prices");
const routes={ja:"/menu.html",en:"/en/menu.html",zh:"/zh/menu.html",ko:"/ko/menu.html","x-default":"/en/menu.html"};
const ids=Object.keys(byId).sort(),sitemap=await read("sitemap.xml");
const locations=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert(locations.length===22 && new Set(locations).size===22,"22 unique sitemap URLs");
const service=id=>id.startsWith("aromaFoot")||["trial60","recovery70","legs80","satisfaction90"].includes(id)?"set":id.startsWith("body")?"body":id.startsWith("foot")?"foot":"aroma";
let total=0,images=0,links=0;
for(const lang of ["ja","en","zh","ko"]){
 const route=routes[lang],file=route.slice(1),html=await read(file);
 const expected=lang==="en"?["satisfaction90","aromaFoot90","aroma120","aroma60"]:["satisfaction90","aromaFoot90","body60","trial60"];
 assert(!/data:image|href="#"|noindex|preview-bar|Content-Security-Policy/i.test(html),file+" preview artifacts");
 assert(html.includes('<link rel="canonical" href="https://shinyuuan.jp'+route+'">'),file+" canonical");
 assert((html.match(/<h1\b/g)||[]).length===1,file+" one H1");
 const sitemapBlock=[...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)].map(m=>m[0]).find(s=>s.includes("<loc>https://shinyuuan.jp"+route+"</loc>"))||"";
 for(const [k,p] of Object.entries(routes)){
  const tag=k==="zh"?"zh-Hans":k;
  const fragment='hreflang="'+tag+'" href="https://shinyuuan.jp'+p+'"';
  assert(html.includes(fragment),file+" page alternate "+tag);
  assert(sitemapBlock.includes(fragment),file+" sitemap alternate "+tag);
 }
 const rows=[...html.matchAll(/<tr data-id="([^"]+)" data-duration="(\d+)" data-price="(\d+)"><th>([\s\S]*?)<\/th><td>([\s\S]*?)<\/td><td class="v2-row-action">([\s\S]*?)<\/td><\/tr>/g)];
 assert(JSON.stringify(rows.map(m=>m[1]).sort())===JSON.stringify(ids),file+" course coverage");
 for(const [,id,duration,price,label,visible,cta] of rows){
  const p=byId[id],display=lang==="ja"?p.price.toLocaleString("en-US")+"円":"¥"+p.price.toLocaleString("en-US");
  assert(+duration===p.duration&&+price===p.price&&visible.endsWith(display),file+" price "+id);
  const durationText=lang==="ja"&&service(id)!=="set"?label:visible;
  assert(durationText.includes(String(p.duration)+({ja:"分",en:" min",zh:"分钟",ko:"분"}[lang])),file+" visible duration "+id);
  assert(cta.includes("course="+id+"&amp;service="+service(id)+"&amp;origin=menu&amp;cta=course_quick"),file+" course CTA "+id);
  total++;
 }
 const cards=[...html.matchAll(/<article class="v2-card" data-rec="([^"]+)">([\s\S]*?)<\/article>/g)];
 assert(JSON.stringify(cards.map(m=>m[1]))===JSON.stringify(expected),file+" recommended order");
 const cardPhotos=cards.map(m=>m[2].match(/<img src="([^"]+)"/)?.[1]);
 assert(new Set(cardPhotos).size===4&&cardPhotos.every(p=>p?.endsWith(".webp")),file+" distinct recommendation WebP paths");
 for(const [,id,card] of cards){
  const p=byId[id],display=lang==="ja"?p.price.toLocaleString("en-US")+"円":"¥"+p.price.toLocaleString("en-US");
  assert(card.includes("<strong>"+display+"</strong>"),file+" recommendation visible price "+id);
  assert(card.includes("course="+id+"&amp;service="+service(id)+"&amp;origin=menu&amp;cta=top_course"),file+" recommendation CTA "+id);
 }
 const cat=html.match(/<nav class="v2-jump"[\s\S]*?<\/nav>/)?.[0]||"";
 assert((cat.match(/<a href="#/g)||[]).length===6,file+" six categories");
 const options=html.match(/<section[^>]*id="option"[\s\S]*?<\/section>/)?.[0]||"";
 assert((options.match(/class="option-card"/g)||[]).length===6,file+" six option cards");
 assert(html.includes("cta=group_booking&amp;guests=2")&&html.includes("cta=pair_booking&amp;guests=2&amp;room=pair"),file+" distinct group and same-room requests");
 assert(html.includes("privacy.html?lang="+lang),file+" privacy language");
 for(const m of html.matchAll(/href="(\/booking\.html\?[^"]+)"/g)){
  const q=new URL(m[1].replace(/&amp;/g,"&"),"https://shinyuuan.jp").searchParams,id=q.get("course");
  assert(q.get("lang")===lang&&q.get("origin")==="menu"&&q.get("cta"),file+" attribution "+m[1]);
  if(id)assert(byId[id]&&q.get("service")===service(id),file+" course service "+id);
  else assert(!q.has("course"),file+" generic CTA includes blank course");
  links++;
 }
 for(const m of html.matchAll(/<img\b[^>]*src="([^"]+)"/g)){
  const src=m[1];if(src.startsWith("http"))continue;
  const full=src.startsWith("/")?path.join(root,src.slice(1)):path.resolve(root,path.dirname(file),src);
  assert((await stat(full)).isFile(),file+" missing original image "+src);images++;
 }
}
assert(total===68,"four-language course count");
const en=await read("en/menu.html"),ja=await read("menu.html");
assert(en.includes("Aroma Oil 120 min")&&en.includes("Aroma Oil 60 min")&&en.includes('<span class="v2-nowrap">Closed Jan 1</span>'),"EN headings and closure");
assert(en.includes('class="v2-button v2-outline v2-desktop-wa"'),"EN redundant mobile WhatsApp class");
assert(ja.includes("全17コース")&&ja.includes('data-shown="件表示"'),"JA filter count wording");
const booking=await read("booking.html");
assert(booking.includes('<meta name="robots" content="noindex,follow">'),"booking noindex");
const bookingRows=[...booking.split("const COURSE_GROUPS=")[1].split("const ADDONS=")[0].matchAll(/key:"(\w+)",min:(\d+),price:(\d+)/g)];
assert(bookingRows.length===17&&bookingRows.every(m=>byId[m[1]]?.duration===+m[2]&&byId[m[1]]?.price===+m[3]),"booking source prices");
assert(booking.includes('key:"head",min:10,price:1000')&&booking.includes('key:"facial",min:40,price:4000'),"head and facial remain bookable");
async function walk(dir){
 const entries=await readdir(dir,{withFileTypes:true}),all=[];
 for(const e of entries){if(e.name.startsWith(".")||["scripts","docs","assets","node_modules"].includes(e.name))continue;
 const f=path.join(dir,e.name);
 if(e.isDirectory())all.push(...await walk(f));else if(e.name.endsWith(".html"))all.push(f);}
 return all;
}
const pages=await walk(root);
for(const file of pages){
 const html=await readFile(file,"utf8");
 for(const m of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>|<article\b[^>]*>[\s\S]*?<\/article>|<div class="premium-alt-booking"[^>]*>[\s\S]*?<\/div>|\{key:"recovery70"[^}]+\}/g)){
  const block=m[0];
  if(/recovery70|Recovery (?:Set|Course)|お疲れケア|疲劳放松|疲劳恢复|피로 케어/i.test(block))
   assert(!/(?:¥\s*5,?500|5,?500\s*円|price:5500|data-price="5500")/.test(block),path.relative(root,file)+" stale recovery70 price");
 }
}
console.log("Menu V2 consistency PASS: "+total+" visible courses, "+links+" attributed booking links, "+images+" existing local image references, "+pages.length+" site HTML files checked, 22 sitemap URLs.");
