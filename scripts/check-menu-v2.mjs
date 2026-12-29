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
// Component order, treatment and minutes are contractual even when price and total match.
const combinations = {
  trial60: [["body",30],["foot",30]],
  recovery70: [["body",30],["foot",30],["head",10]],
  legs80: [["body",40],["foot",40]],
  satisfaction90: [["body",60],["foot",30]],
  aromaFoot60: [["oil",30],["foot",30]],
  aromaFoot90: [["oil",60],["foot",30]],
  aromaFoot120: [["oil",90],["foot",30]]
};
const componentNames = {
  ja:{body:"整体",foot:"足裏",oil:"アロマオイル",head:"ヘッド"},
  en:{body:"body",foot:"foot",oil:"aroma oil",head:"head"},
  zh:{body:"整体",foot:"足底",oil:"精油",head:"头部"},
  ko:{body:"바디",foot:"발",oil:"아로마 오일",head:"헤드"}
};
function validParts(text,lang,id,card=false) {
  if(!card){
    const cells=text.match(/^<span class="set-name">([^<]+)<\/span><span class="set-parts">(.+)<\/span>$/);
    if(!cells || /[：｜—]/.test(cells[2]))return false;
    text=cells[2];
  }
  const parts=text.replace('<span class="badge-pop">おすすめ</span>',"").split(/[：｜—]/).at(-1).split(/[+＋]/).map(t=>
    t.toLowerCase().replace(/\s/g,"").replace(/(?:min|分钟|分|분)$/,""));
  const expected=combinations[id];
  return parts.length===expected.length && expected.every(([service,minutes],index)=>{
    let name=componentNames[lang][service];
    if(card && lang==="ja" && service==="oil")name="アロマ";
    if(card && lang==="ko" && service==="oil")name="아로마";
    if(card && lang==="en" && service==="oil")name="oil";
    return parts[index]===name.replace(/\s/g,"")+minutes;
  });
}
let combinationsChecked=0;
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
  assert(+duration===p.duration&&+price===p.price&&(service(id)==="set"?visible.endsWith('<strong class="set-price">'+display+"</strong>"):visible.endsWith(display)),file+" price "+id);
  const durationText=lang==="ja"&&service(id)!=="set"?label:visible;
  assert(durationText.includes(String(p.duration)+({ja:"分",en:" min",zh:"分钟",ko:"분"}[lang])),file+" visible duration "+id);
  assert(cta.includes("course="+id+"&amp;service="+service(id)+"&amp;origin=menu&amp;cta=course_quick"),file+" course CTA "+id);
  if(service(id)==="set"){
   assert(validParts(label,lang,id),file+" combination "+id+" "+label);
   // In-memory counterexample only. Preserve the total while changing two components.
   let component=0;
   const altered=label.replace(/\d+/g,n=>String(Number(n)+([10,-10][component++]??0)));
   assert(!validParts(altered,lang,id),file+" failed to reject a changed split for "+id);
   combinationsChecked++;
  }
  total++;
 }
 const cards=[...html.matchAll(/<article class="v2-card" data-rec="([^"]+)">([\s\S]*?)<\/article>/g)];
 assert(JSON.stringify(cards.map(m=>m[1]))===JSON.stringify(expected),file+" recommended order");
 const cardPhotos=cards.map(m=>m[2].match(/<img src="([^"]+)"/)?.[1]);
 assert(new Set(cardPhotos).size===4&&cardPhotos.every(p=>p?.endsWith(".webp")),file+" distinct recommendation WebP paths");
 // Approved crops: distinguish trial foot work from body care, and standard oil from paid extras.
 const approvedPhotos={
  satisfaction90:"course-body-press.webp", aromaFoot90:"aroma-leg-care-new.webp",
  body60:"premium-seitai.webp", trial60:"course-foot-room.webp",
  aroma120:"course-oil-back.webp", aroma60:"neck-oil-care.webp"
 };
 expected.forEach((id,i)=>assert(cardPhotos[i]==="/assets/img/"+approvedPhotos[id],file+" wrong recommendation photo for "+id));
 for(const [,id,card] of cards){
  const pair={satisfaction90:"foot-pressure.webp",aromaFoot90:"menu-foot-close.webp"}[id];
  const pictures=[...card.matchAll(/<img src="([^"]+)"/g)].map(m=>m[1]);
  assert(pair ? pictures.length===2 && pictures[1]==="/assets/img/"+pair : pictures.length===1,file+" course image set "+id);
  if(service(id)==="set")assert(validParts(card.match(/<p>([^<]+)<\/p>/)?.[1]||"",lang,id,true),file+" card combination "+id);
  const p=byId[id],display=lang==="ja"?p.price.toLocaleString("en-US")+"円":"¥"+p.price.toLocaleString("en-US");
  assert(card.includes("<strong>"+display+"</strong>"),file+" recommendation visible price "+id);
  assert(card.includes("course="+id+"&amp;service="+service(id)+"&amp;origin=menu&amp;cta=top_course"),file+" recommendation CTA "+id);
 }
 const cat=html.match(/<nav class="v2-jump"[\s\S]*?<\/nav>/)?.[0]||"";
 assert((cat.match(/<a href="#/g)||[]).length===6,file+" six categories");
 const options=html.match(/<section[^>]*id="option"[\s\S]*?<\/section>/)?.[0]||"";
 assert(!options.includes("<img"),file+" unexpected add-on photo");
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
assert(combinationsChecked===28,"7 combination courses per language");
console.log("28 combination rows checked, 28 same-total counterexamples rejected in memory.");
assert(total===68,"four-language course count");
const en=await read("en/menu.html"),ja=await read("menu.html");
assert(en.includes("<h3>Extended Aroma Oil</h3>")&&en.includes("<h3>Aroma Oil</h3>")&&en.includes('Dec 31 &amp; Jan 1: 11 AM–8 PM'),"EN headings and holiday hours");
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
const sharedScripts=new Set();
const version="20261212-m2";
for(const file of pages){
 const html=await readFile(file,"utf8");
 for (const [,asset,suffix] of html.matchAll(/<script\b[^>]*src="[^"]*assets\/(language-routing|booking-mode|booking-mobile-preview)\.js([^"]*)"/g)) {
  assert(suffix==="?v="+(asset==="language-routing" ? version : "20261230-h1"),path.relative(root,file)+" inconsistent version on "+asset);
  sharedScripts.add(asset);
 }
 for(const m of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>|<article\b[^>]*>[\s\S]*?<\/article>|<div class="premium-alt-booking"[^>]*>[\s\S]*?<\/div>|\{key:"recovery70"[^}]+\}/g)){
  const block=m[0];
  if(/recovery70|Recovery (?:Set|Course)|お疲れケア|疲劳放松|疲劳恢复|피로 케어/i.test(block))
   assert(!/(?:¥\s*5,?500|5,?500\s*円|price:5500|data-price="5500")/.test(block),path.relative(root,file)+" stale recovery70 price");
 }
}
assert(sharedScripts.size===3,"expected 3 shared JS assets updated for Menu V2");
console.log("Menu V2 consistency PASS: "+total+" visible courses, "+links+" attributed booking links, "+images+" existing local image references, "+pages.length+" site HTML files checked, 22 sitemap URLs.");

// Menus are reachable from every locale's landing page and from the English guides.
for (const lang of ["ja", "en", "zh", "ko"]) {
  const route = routes[lang], prefix = route.slice(0, -"menu.html".length);
  const home = await read(prefix.slice(1) + "index.html"), menu = await read(route.slice(1));
  for (const page of [home, menu]) {
    assert(!/href="(?:\/(?:en|zh|ko)\/)?#menu"/.test(page), lang+" stale menu anchor");
    for (const nav of ["main-nav", "mobile-nav"]) {
      const block = page.split('class="'+nav+'"')[1]?.split(/<\/(?:nav|div)>/)[0];
      assert(block?.includes('href="'+route+'"'), lang+" "+nav+" menu link");
    }
    const photos = [...page.matchAll(/<img[^>]*src="[^"]*\/img\/([^"]+)"/g)].map(m=>m[1]);
    assert(photos.length===new Set(photos).size,lang+" repeated photo");
    assert(page.includes("/assets/salon.css?"),lang+" missing shared layout");
  }
  assert(home.split('class="salon-preview"')[0].includes('class="salon-menu" href="'+route+'"'),lang+" hero link");
  const deck = page => page.match(/<div class="v2-cards">[\s\S]*?<\/article><\/div>/)?.[0];
  assert(deck(home) && deck(home) === deck(menu).replaceAll("origin=menu","origin="+(lang==="ja"?"home":lang+"-home")).replaceAll('loading="eager"','loading="lazy"'),lang+" home recommendations differ from menu");
  if (lang!=="ja") assert(menu.includes('href="'+prefix+'#access"') && home.includes('id="access"') && !menu.includes('href="/shop.html"'),lang+" directions change locale");
  assert(menu.split("privacy.html?lang=").length===2,lang+" duplicate privacy");
}
for (const path of ["en/foot-massage-kamata.html","en/haneda-kamata-massage.html","en/late-night-massage-kamata.html"]) {
  const html=await read(path);
  assert(!html.includes("/en/#menu") && html.includes('href="/en/menu.html"'),path+" English menu link");
}
