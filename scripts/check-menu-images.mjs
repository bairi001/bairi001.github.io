import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { createHash } from "node:crypto";
const root=path.resolve(new URL("../",import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,"$1"));
const errors=[]; const fail=m=>errors.push(m); const text=async p=>readFile(path.join(root,p),"utf8"); const bin=async p=>readFile(path.join(root,p));
function section(html,id){return html.match(new RegExp(`<section\\b[^>]*id=["']${id}["'][\\s\\S]*?<\\/section>`,"i"))?.[0]||""}
function dims(b){if(b.length<30||b.toString("ascii",0,4)!=="RIFF"||b.toString("ascii",8,12)!=="WEBP")throw new Error("invalid WebP header");let p=12;while(p+8<=b.length){const t=b.toString("ascii",p,p+4),n=b.readUInt32LE(p+4),d=p+8;if(t==="VP8X")return[1+b.readUIntLE(d+4,3),1+b.readUIntLE(d+7,3)];if(t==="VP8L"&&b[d]===0x2f){const x=b.readUInt32LE(d+1);return[(x&0x3fff)+1,((x>>14)&0x3fff)+1]}if(t==="VP8 "){for(let i=d;i<Math.min(d+n,d+64,b.length-7);i++)if(b[i]===0x9d&&b[i+1]===1&&b[i+2]===0x2a)return[b.readUInt16LE(i+3)&0x3fff,b.readUInt16LE(i+5)&0x3fff]}p=d+n+(n&1)}throw new Error("cannot determine WebP dimensions")}
const menu=await text("menu.html");
const option=section(menu,"option");if(!option || option.includes("<img") || (option.match(/class="option-card"/g)||[]).length!==6)fail("six text-only option cards required");const mains=["set","foot","bodycare","aroma","head"].map(id=>section(menu,id)).join("\n");if(mains.includes("leg-option-care-new.webp"))fail("leg oil photo used as main image");if(!menu.includes(".menu-photo img{filter:none!important}"))fail("menu main photos must preserve source clarity");
const home=await text("index.html");
function serviceCard(html,num){const marker=`<div class="service-card-num">Service ${num}</div>`;const pos=html.indexOf(marker);if(pos<0)return"";const start=html.lastIndexOf('<article class="service-card">',pos);const end=html.indexOf('</article>',pos);return start>=0&&end>=0?html.slice(start,end+10):""}
const serviceLocks={"01":"menu-foot-reflexology.webp","02":"home-service02-pair-room-v2-20260921.webp","03":"course-aroma-oil-120.webp"};
for(const[num,image]of Object.entries(serviceLocks)){const card=serviceCard(home,num);if(!card)fail(`home Service ${num} card missing`);else if(!card.includes(image))fail(`home Service ${num} must use ${image}`);}
const pairFile="assets/img/home-service02-pair-room-v2-20260921.webp";
try{
  const image=await bin(pairFile),[w,h]=dims(image),info=await stat(path.join(root,pairFile)),card=serviceCard(home,"02");
  if(w!==1200||h!==900)fail(`${pairFile} unexpected dimensions ${w}x${h}`);
  if(info.size<30000||info.size>150000)fail(`${pairFile} unexpected file size ${info.size}`);
  if(createHash("sha256").update(image).digest("hex")!=="92f86ce299e3d5718f591ac2617158bf8bfc1d9c2ed719507bfbaaefb65d7d95")fail(`${pairFile} SHA-256 mismatch`);
  if(!card.includes(`width="${w}"`)||!card.includes(`height="${h}"`))fail("home Service 02 intrinsic dimensions mismatch");
  if(!card.includes('alt="2名同時に施術を受けられるペアルームでの整体ボディケア"'))fail("home Service 02 alt mismatch");
}catch(e){fail(`${pairFile}: ${e.message}`)}
const heroFile="assets/img/home-hero-bodycare-v2-20260921.webp";
if(!home.includes(`src="${heroFile}"`))fail(`home hero must use ${heroFile}`);
if(!home.includes('alt="施術着の上から背中を丁寧にもみほぐす整体ボディケア"'))fail("home hero alt mismatch");
try{
  const image=await bin(heroFile),[w,h]=dims(image),info=await stat(path.join(root,heroFile));
  if(w!==1100||h!==923)fail(`${heroFile} unexpected dimensions ${w}x${h}`);
  if(info.size<25000||info.size>120000)fail(`${heroFile} unexpected file size ${info.size}`);
  if(createHash("sha256").update(image).digest("hex")!=="08c3fb0fe9a88a6bc819b820f28cad3a724f94c3061f74179efe3e64d302ab56")fail(`${heroFile} SHA-256 mismatch`);
  if(!home.includes(`width="${w}"`)||!home.includes(`height="${h}"`))fail("home hero intrinsic dimensions mismatch");
}catch(e){fail(`${heroFile}: ${e.message}`)}
const head=await text("headspa-kamata.html");if(!head.includes("head-scalp-care.webp"))fail("headspa page must use head-care image");if(head.includes('og:image" content="https://shinyuuan.jp/assets/img/shop-room.jpg"'))fail("headspa OG still uses room photo");
const approved = {"satisfaction90": {"file": "course-body-foot-90.jpg", "width": 1200, "height": 900, "sha256": "ae1aee3d436f55d648d0cd7caf80cc4202e7e82ebbc440fc1a9c77be01ad142d", "source": "HPB_body_foot_4x3.jpg", "responsive": {"file": "course-body-foot-90-640.webp", "width": 640, "height": 480, "sha256": "3954d28fb06ef52688fe6d15f5bd02b02a8a7483d3409e7463f62e1e6ee5d548", "bytes": 31376}}, "trial60": {"file": "course-body-foot-60.webp", "width": 2048, "height": 1536, "sha256": "c7529780e6eea108a378acb7a8594593c653b6c71b70da7185000218e8075a11", "source": "4d8d4187-3178-4e65-9e56-9ab0cf070c01.webp", "responsive": {"file": "course-body-foot-60-640.webp", "width": 640, "height": 480, "sha256": "f2cd0ff45dc5e37eeed5549045919738cfcbcce59dcb0aefeaf7451fc7d7fd0e", "bytes": 42922}}, "aromaFoot90": {"file": "course-aroma-foot-90.webp", "width": 2048, "height": 1536, "sha256": "379ad8356fad1fc2ec0c77e79d192b2b09874b250bb9b6264ef421b5dfa3051b", "source": "a352ae7a-421f-45bc-9f07-09b41d5b6a00.webp", "responsive": {"file": "course-aroma-foot-90-640.webp", "width": 640, "height": 480, "sha256": "3fd280d3af9630015eecae0fe19da50bf80795e7cb374138319e43be11e29568", "bytes": 34216}}, "body60": {"file": "course-body-care-60.webp", "width": 2048, "height": 1536, "sha256": "8f9b6d1af9b7bda61423bb090b7489acdfe3c7e752ccbf4b8915b015b2712698", "source": "2026-12-17-1.webp", "responsive": {"file": "course-body-care-60-640.webp", "width": 640, "height": 480, "sha256": "f3d3f0df8794362477662d1d24ab42ae53389f9907306c6c4b8641517c158fa0", "bytes": 57552}}, "aroma120": {"file": "course-aroma-oil-120.webp", "width": 2048, "height": 1536, "sha256": "763d7c39300669668dddedb3c90137f815bb4c3ce2355f2a1d0a556ea06c0e59", "source": "ea470576-173e-499f-85d9-58bc1e306a12.webp", "responsive": {"file": "course-aroma-oil-120-640.webp", "width": 640, "height": 480, "sha256": "b4b28ee8eecc5e2cb7a94a6496b997a6b41f490cf81fc979232ad681112fec7b", "bytes": 21098}}, "aroma60": {"file": "course-aroma-oil-60.webp", "width": 1152, "height": 864, "sha256": "d3c517ef19486b51bf399334e5e9e9a104f38424bbc300c69572c49880b54d26", "source": "5ae4d159-7646-4789-8fa4-32a9abc1f75e.webp", "responsive": {"file": "course-aroma-oil-60-640.webp", "width": 640, "height": 480, "sha256": "0cb4e6a9cc5734dfd59c76c66284ec75cc87db22d6ae1e7891a4a09fcb859b80", "bytes": 35412}}, "foot": {"file": "menu-foot-reflexology.webp", "width": 1448, "height": 1086, "sha256": "10674f7af4f5f85cc187eac21a8751274bb6bf42024fb3eccfcc48ed6d5d26a2", "source": "温馨理疗室足部按摩.webp", "responsive": {"file": "menu-foot-reflexology-640.webp", "width": 640, "height": 480, "sha256": "fbbc611a757b95114d7f1fdd39ee615cb93529e377da252f5bf8b6d1266d7c47", "bytes": 27872}}, "bodycare": {"file": "menu-body-care.webp", "width": 2048, "height": 1536, "sha256": "78de1082d01c70b8bc147e7fbd21c54c500e45c628135f7ca29cb7795447d088", "source": "3dc9552f-ce73-404c-a88b-c573850eb1e0.webp", "responsive": {"file": "menu-body-care-640.webp", "width": 640, "height": 480, "sha256": "0b3304c88e1574757b19a98fb07ee3870fdd6b5e65f0353ff2c3bf12befa069f", "bytes": 33918}}, "aroma": {"file": "menu-aroma-oil.webp", "width": 2048, "height": 1536, "sha256": "eaa906c751740f361bc76936cea0ae28d691e3a0f22a011fef83c1535f97df72", "source": "5ff38ae3-e1ab-4916-b5ec-0c1534878620.webp", "responsive": {"file": "menu-aroma-oil-640.webp", "width": 640, "height": 480, "sha256": "84f9a39aee76c1ca57dd88082a2a03fc844a89c5f1ee59f341bb5bcdf9d41e0c", "bytes": 27862}}, "head": {"file": "menu-head-care.webp", "width": 2048, "height": 1536, "sha256": "f1d6fa4635112614a543c9cecf7b672048f7ad082d8518508b06806fa19d6185", "source": "8917d633-5797-43ac-b630-8ac1aa74b816.webp", "responsive": {"file": "menu-head-care-640.webp", "width": 640, "height": 480, "sha256": "089c9c2388baf630a75ffa2f68e11a8a1293c7566655d2c967ceba3ed000b60a", "bytes": 37300}}};
const expectedAlts = {"ja": {"satisfaction90": "施術着の上からの整体と足裏リフレクソロジー", "trial60": "施術着を着た女性の整体と足裏ケア", "aromaFoot90": "背中のアロマオイルケアと足裏リフレクソロジー", "body60": "施術着の上からタオル越しに行う整体ボディケア", "aroma120": "背中のアロマオイルトリートメント", "aroma60": "脚のアロマオイルトリートメント", "foot": "足裏を手でほぐすリフレクソロジー", "bodycare": "施術着の上から背中をほぐす整体ボディケア", "aroma": "脚のアロマリンパ・オイルトリートメント", "head": "頭まわりを両手でほぐすドライヘッドケア"}, "en": {"satisfaction90": "Clothed body care and foot reflexology", "trial60": "Clothed body care and foot care", "aromaFoot90": "Back aroma oil treatment and foot reflexology", "body60": "Clothed body care through a towel", "aroma120": "Back aroma oil treatment", "aroma60": "Aroma oil leg treatment", "foot": "Foot reflexology treatment", "bodycare": "Clothed back body care", "aroma": "Aroma oil calf treatment", "head": "Dry head care"}, "zh": {"satisfaction90": "隔衣整体与足底按摩", "trial60": "女性顾客隔衣整体与足底按摩", "aromaFoot90": "背部精油按摩与足底按摩", "body60": "隔衣隔毛巾整体按摩", "aroma120": "背部精油按摩", "aroma60": "腿部精油按摩", "foot": "足底按摩", "bodycare": "隔衣背部整体按摩", "aroma": "小腿精油按摩", "head": "干式头部按摩"}, "ko": {"satisfaction90": "옷을 입은 상태의 바디 케어와 발바닥 마사지", "trial60": "여성 고객의 바디 케어와 발바닥 마사지", "aromaFoot90": "등 아로마 오일 케어와 발바닥 마사지", "body60": "옷과 타월 위로 받는 바디 케어", "aroma120": "등 아로마 오일 케어", "aroma60": "다리 아로마 오일 케어", "foot": "발바닥 리플렉솔로지", "bodycare": "옷을 입은 상태의 등 바디 케어", "aroma": "종아리 아로마 오일 케어", "head": "드라이 헤드 케어"}};
for (const [key,m] of Object.entries(approved)) {
  const b=await bin("assets/img/"+m.file);
  if(createHash("sha256").update(b).digest("hex")!==m.sha256)fail(key+" original photo SHA-256 mismatch");
  if(m.width*3!==m.height*4)fail(key+" must be 4:3");
  const small=await bin("assets/img/"+m.responsive.file);
  if(createHash("sha256").update(small).digest("hex")!==m.responsive.sha256 || dims(small).join("x")!=="640x480" || small.length>=m.responsive.bytes+1 || small.length>100000)fail(key+" responsive photo mismatch");
  if(m.file.endsWith(".webp")&&dims(b).join("x")!==[m.width,m.height].join("x"))fail(key+" dimensions mismatch");
  if(m.file.endsWith(".jpg")&&(b[0]!==255||b[1]!==216))fail(key+" incorrect JPEG signature");
  if(m.width>=1200 && (m.width>1200||m.file.endsWith(".jpg"))){
    const medium=m.file.replace(/\.(webp|jpg)$/,"-1200.webp"), mb=await bin("assets/img/"+medium);
    if(dims(mb).join("x")!=="1200x900"||mb.length>250000)fail(key+" responsive 1200w image invalid");
  }
}
function checkPhoto(b,key,lang,label){
  const m=approved[key], imgs=[...b.matchAll(/<img\b[^>]*>/g)].map(x=>x[0]);
  if(!m||imgs.length!==1){fail(label+" must use exactly one approved source image");return;}
  for(const part of ['src="/assets/img/'+m.file+'"','width="'+m.width+'"','height="'+m.height+'"','alt="'+expectedAlts[lang][key]+'"',('srcset="/assets/img/'+m.responsive.file+' 640w, '+(m.width>1200?'/assets/img/'+m.file.replace(/\.webp$/,"-1200.webp")+' 1200w, ':'')+'/assets/img/'+(m.file.endsWith(".jpg")?m.file.replace(/\.jpg$/,"-1200.webp"):m.file)+' '+m.width+'w"')])if(!imgs[0].includes(part))fail(label+" mismatch "+part);
}
for(const lang of ["ja","en","zh","ko"])for(const page of ["index","menu"]){
  const f=(lang==="ja"?"":lang+"/")+page+".html", h=await text(f);
  const cards=[...h.matchAll(/<article class="v2-card" data-rec="([^"]+)">([\s\S]*?)<\/article>/g)];
  if(cards.length!==4)fail(f+" expected four cards");
  for(const [,key,card] of cards)checkPhoto(card,key,lang,f+" "+key);
  if(page==="menu")for(const key of ["foot","bodycare","aroma","head"]){
    const b=section(h,key), photo=b.match(/<div class="menu-photo">([\s\S]*?)<\/div>/)?.[1]||"";
    checkPhoto(photo,key,lang,f+" "+key);
  }
  if(!h.includes("(max-width: 880px) calc((100vw - 52px) / 2)"))fail(f+" tablet card sizes must match two-column breakpoint");
  if(h.includes('src="/assets/img/foot-pressure.webp"'))fail(f+" old orange foot photo present");
}

if(errors.length){console.error(`Menu/image semantic check failed:\n- ${errors.join("\n- ")}`);process.exit(1)}console.log("Menu/image semantic check passed: service-intent photos, intrinsic dimensions, clarity, homepage cards and head-care visual are locked.");
