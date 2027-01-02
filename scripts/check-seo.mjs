import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = path.resolve(new URL("../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const errors = [];
const read = relative => readFile(path.join(root, relative), "utf8");
const fail = (file, message) => errors.push(`${file}: ${message}`);

const sitemap = await read("sitemap.xml");
const sitemapUrls = [...sitemap.matchAll(/<loc>(https:\/\/shinyuuan\.jp\/[^<]*)<\/loc>/g)].map(match => match[1]);

function urlToFile(url) {
  const pathname = new URL(url).pathname;
  if (pathname === "/") return "index.html";
  if (pathname.endsWith("/")) return `${pathname.slice(1)}index.html`;
  return pathname.slice(1);
}

function firstMatch(source, pattern) {
  return source.match(pattern)?.[1]?.trim() || "";
}

function requireFragments(file, source, fragments, label) {
  for (const fragment of fragments) {
    if (!source.includes(fragment)) fail(file, `${label} missing: ${fragment}`);
  }
}

const indexableFiles = new Map();
for (const url of sitemapUrls) indexableFiles.set(urlToFile(url), url);

for (const [file, url] of indexableFiles) {
  const html = await read(file);
  if (!/<title>[^<]+<\/title>/i.test(html)) fail(file, "missing non-empty title");
  if (!/<meta\s+name=["']description["']\s+content=["'][^"']+["']/i.test(html)) fail(file, "missing non-empty meta description");
  if (!/<h1\b[^>]*>[\s\S]*?<\/h1>/i.test(html)) fail(file, "missing H1");
  if (/<meta\s+name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)) fail(file, "sitemap page must not be noindex");

  const canonical = firstMatch(html, /<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i);
  if (!canonical) fail(file, "missing canonical");
  else if (canonical !== url) fail(file, `canonical mismatch: expected ${url}, found ${canonical}`);

  if (/https?:\/\/wa\.me\//i.test(html)) fail(file, "indexable page must not bypass the structured booking form with a direct wa.me link");
  if (/(完全個室|個室サロン|全室個室)/.test(html)) fail(file, "forbidden private-room wording remains in raw HTML");

  for (const [index, match] of [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].entries()) {
    try { JSON.parse(match[1]); }
    catch (error) { fail(file, `invalid JSON-LD block ${index + 1}: ${error.message}`); }
  }
}

const noindexFiles = ["booking.html", "privacy.html", "404.html", "company.html", "yoyaku.html"];
for (const file of noindexFiles) {
  const html = await read(file);
  if (!/<meta\s+name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)) fail(file, "expected noindex directive");
}
const privacy = await read("privacy.html");
if (/<link\s+rel=["']alternate["'][^>]*hreflang=/i.test(privacy)) {
  fail("privacy.html", "noindex privacy page should not publish parameter-based hreflang alternates");
}
if (sitemap.includes("https://shinyuuan.jp/privacy.html")) fail("sitemap.xml", "privacy page must stay out of sitemap");

const importantPaths = [
  "/ashitsubo-fukurahagi.html",
  "/bodycare-kamata.html",
  "/aroma-oil-kamata.html",
  "/kamata-late-night.html",
  "/headspa-kamata.html",
  "/en/foot-massage-kamata.html",
  "/en/late-night-massage-kamata.html",
  "/en/haneda-kamata-massage.html",
  "/recruit/contractor.html",
  "/recruit/full-time.html",
  "/recruit/part-time.html"
];
const indexableHtml = Object.fromEntries(await Promise.all([...indexableFiles.keys()].map(async file => [file, await read(file)])));
for (const target of importantPaths) {
  const targetFile = urlToFile(`https://shinyuuan.jp${target}`);
  const linkedFrom = Object.entries(indexableHtml).some(([file, html]) => file !== targetFile && new RegExp(`href=["'](?:https:\\/\\/shinyuuan\\.jp)?${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[?#][^"']*)?["']`, "i").test(html));
  if (!linkedFrom) fail(targetFile, "important page has no crawlable internal link from another indexable page");
}

const logoPath = "https://shinyuuan.jp/assets/logo-square.svg";
const logoSvg = await read("assets/logo-square.svg");
if (!/viewBox=["']0 0 512 512["']/.test(logoSvg) || !logoSvg.includes("身悠晏")) {
  fail("assets/logo-square.svg", "brand logo must remain a square 512-viewBox asset with the brand name");
}
for (const file of ["index.html", "shop.html", "en/index.html", "zh/index.html", "ko/index.html"]) {
  const html = indexableHtml[file];
  if (!html.includes('"validFrom":"2026-12-31"') || !html.includes('"validThrough":"2027-01-01"')) {
    fail(file, "LocalBusiness structured data is missing New Year short hours override");
  }
  if (!html.includes(`"logo":"${logoPath}"`)) fail(file, "LocalBusiness structured data is missing the official square logo");
}

for (const file of ["zh/index.html", "ko/index.html"]) {
  if (indexableHtml[file]?.includes("</p>\\n")) fail(file, "literal \\n leaked into rendered paragraph markup");
}

const multilingualClarityChecks = {
  "zh/index.html": ["支付方式：</strong>现金、信用卡、PayPay", "12月31日、1月1日营业时间为11:00–20:00"],
  "ko/index.html": ["결제 방법:</strong> 현금, 신용카드, PayPay", "12월 31일·1월 1일 11:00~20:00"],
  "en/haneda-kamata-massage.html": ["in-store relaxation salon in Kamata", "do not provide hotel or outcall services", "the evening before a flight", "Latest requested start: 1:00 AM (25:00)", "Popular courses and prices", "Getting here from Haneda Airport", "the evening before a morning flight", "select 2 guests", "mode=whatsapp", "about a 10-minute walk away", "Keikyu Kamata Asuto shopping street", "Walking route from Keikyu Kamata"],
  "en/late-night-massage-kamata.html": ["in-store salon in Kamata", "do not provide hotel or outcall services", "All courses can request a start time through 1:00 AM the next day (25:00)"]
};
for (const [file, phrases] of Object.entries(multilingualClarityChecks)) {
  for (const phrase of phrases) {
    if (!indexableHtml[file]?.includes(phrase)) fail(file, `multilingual clarity missing: ${phrase}`);
  }
}


// English CRO: persistent booking actions must stay in one mobile row, with
// course-prefilled booking paths and an accessible international phone link.
const enPageCss = await read("assets/secondary-pages.css");
if (!/\.en-page\.secondary-page\s+\.mobile-fixed-cta\s*\{grid-template-columns:/.test(enPageCss)) {
  fail("assets/secondary-pages.css", "three-column mobile CTA grid missing for English secondary pages");
}
for (const [file, origin, courses, heroWhatsApp] of [
  ["en/haneda-kamata-massage.html", "en/haneda-kamata-massage", ["body60", "foot60", "aroma60", "recovery70"], false],
  ["en/late-night-massage-kamata.html", "en/late-night-massage-kamata", ["body60", "foot60", "aroma60"], true],
  ["en/foot-massage-kamata.html", "en/foot-massage-kamata", ["foot30", "foot45", "foot60"], true]
]) {
  const html = indexableHtml[file] || "";
  if (!html.includes('href="tel:+81368746808"')) fail(file, "international dial URI missing");
  if (heroWhatsApp && !html.includes(`mode=whatsapp&amp;service=${file.includes("late-night") ? "late" : "foot"}&amp;origin=${origin}&amp;cta=hero_whatsapp`)) {
    fail(file, "hero WhatsApp route or source tracking missing");
  }
  for (const id of courses) {
    if (!html.includes(`course=${id}&amp;origin=${origin}&amp;cta=`)) fail(file, `course-prefilled booking source missing: ${id}`);
  }
}

const lateNightChecks = {
  "menu.html": "深夜料金（23:00以降にご来店の場合）",
  "kamata-late-night.html": "23:00以降にご来店の場合",
  "en/late-night-massage-kamata.html": "All courses can request a start time through 1:00 AM the next day (25:00)",
  "en/haneda-kamata-massage.html": "Latest requested start: 1:00 AM (25:00)"
};
for (const [file, phrase] of Object.entries(lateNightChecks)) {
  if (!indexableHtml[file]?.includes(phrase)) fail(file, `late-night arrival rule missing: ${phrase}`);
}

const homepageTimingLeaks = {
  "index.html": "最終受付23:30",
  "en/index.html": "11:30 PM",
  "zh/index.html": "23:30",
  "ko/index.html": "23:30"
};
for (const [file, phrase] of Object.entries(homepageTimingLeaks)) {
  if (indexableHtml[file]?.includes(phrase)) fail(file, `homepage should keep 23:30/latest-start details off the homepage: ${phrase}`);
}

if (indexableHtml["en/haneda-kamata-massage.html"]?.includes("before an early flight")) {
  fail("en/haneda-kamata-massage.html", "stale early-flight wording remains");
}
if (indexableHtml["en/late-night-massage-kamata.html"]?.includes("Final availability depends on treatment length")) {
  fail("en/late-night-massage-kamata.html", "stale variable final-reception wording remains");
}

const menu = indexableHtml["menu.html"];
if ((menu.match(/HotPepperでこのメニューを見る/g) || []).length !== 0) fail("menu.html", "repeated per-menu HotPepper CTA has returned");
for (const image of ["course-body-foot-90.jpg", "course-aroma-foot-90.webp", "course-body-care-60.webp", "course-body-foot-60.webp", "menu-foot-reflexology.webp", "menu-body-care.webp", "menu-aroma-oil.webp", "menu-head-care.webp"]) {
  if (!menu.includes(image)) fail("menu.html", `new treatment image is not statically referenced: ${image}`);
}

for (const file of ["index.html", "menu.html", "shop.html", "faq.html", "en/index.html", "zh/index.html", "ko/index.html", "assets/language-routing.js", "assets/secondary-pages.js"]) {
  const source = file.endsWith(".html") ? (indexableHtml[file] || await read(file)) : await read(file);
  if (source.includes("site-closeout.js")) fail(file, "runtime SEO closeout script must not be referenced");
}

const bookingMode = await read("assets/booking-mode.js");
if (!/const\s+WHATSAPP_CHANNEL_ENABLED\s*=\s*true\s*;/.test(bookingMode)) fail("assets/booking-mode.js", "WhatsApp channel should remain enabled");
if (!bookingMode.includes('get("mode")') || !bookingMode.includes('requestedMode === "whatsapp"')) fail("assets/booking-mode.js", "booking page must support mode=whatsapp without bypassing the form");

const booking = await read("booking.html");
if (!booking.includes("https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(messageText())}")) fail("booking.html", "WhatsApp handoff must use the generated structured message");
for (const required of ["labels.course", "labels.date", "labels.time", "labels.guests", "labels.name", "via shinyuuan.jp/booking.html"]) {
  if (!booking.includes(required)) fail("booking.html", `structured WhatsApp message field missing: ${required}`);
}

for (const phrase of ["Open daily","毎日営業","每天营业","매일 영업","Private room space","個室空間"]) { if (booking.includes(phrase)) fail("booking.html", `stale raw booking claim remains: ${phrase}`); }
for (const phrase of ["予約時刻ではなく実際のご来店時刻が基準です","arrive at or after 11:00 PM",'"opens":"11:00","closes":"20:00","validFrom":"2026-12-31"',"半個室の施術スペース","Semi-private treatment spaces","半独立护理空间","반개방형 관리 공간"]) { if (!booking.includes(phrase)) fail("booking.html", `truthful raw booking wording missing: ${phrase}`); }
if (booking.includes("isLate()")) fail("booking.html", "selected booking time must not calculate or append the late-night fee");
for (const file of ["index.html","shop.html","en/index.html"]) { const html=indexableHtml[file]; for (const image of ["shop-front.jpg","premium-seitai.webp","menu-aroma-back.webp","menu-foot-close.webp","head-scalp-care.webp"]) if (!html.includes(image)) fail(file, `LocalBusiness representative image missing: ${image}`); }
const legacyCloseout = await read("assets/site-closeout.js");
for (const stale of ["body-shoulder-care-new.webp","aroma-leg-care-new.webp","Open daily","Private room space","patchMenu","patchFaq"]) if (legacyCloseout.includes(stale)) fail("assets/site-closeout.js", `legacy compatibility shim still contains stale DOM patch: ${stale}`);

const spaceWordingLocks = {
  "index.html": ["半個室（入口はカーテン）"],
  "shop.html": ["半個室（入口はカーテン）", "三方を壁で仕切った半個室です。入口はカーテンになっています。"],
  "faq.html": ["個室ですか？", "三方を壁で仕切った半個室です。入口はカーテンになっています。"],
  "en/index.html": ["Semi-private treatment spaces"],
  "zh/index.html": ["半独立护理空间", "三面由隔断墙分隔，入口使用帘子"],
  "ko/index.html": ["반개방형 관리 공간", "세 면은 벽으로 구분되어 있고 입구는 커튼으로 되어 있습니다."]
};
for (const [file, phrases] of Object.entries(spaceWordingLocks)) requireFragments(file, indexableHtml[file], phrases, "private-space wording");
for (const phrase of ["半個室の施術スペース","Semi-private treatment spaces","半独立护理空间","반개방형 관리 공간"]) if (!bookingMode.includes(phrase)) fail("assets/booking-mode.js", `booking runtime space wording missing: ${phrase}`);

const sameRoomLocks = {
  "index.html": ["2名同室は追加料金なし・全コースでリクエストできます", "コースはご希望の目安です", "備考への記入も可能です（任意）", "予約申請時点では同室は確定しません"],
  "en/index.html": ["There is no extra room fee for a same-room request", "requested for any course", "selected course is a preference", "You may note different preferences", "Same-room use is confirmed only in our reply"],
  "zh/index.html": ["双人同室不收取额外房间费用", "所有课程均可提出同室申请", "两位客人也可以选择不同课程", "如有不同的套餐偏好", "以店铺回复为准"],
  "ko/index.html": ["별도 객실 추가 요금은 없습니다", "모든 코스에서 같은 공간을 요청할 수 있고", "서로 다른 코스를 선택할 수도 있습니다", "각자 다른 코스를 원하시면", "신청만으로 같은 공간 이용이 확정되지는 않습니다"],
  "faq.html": ["2名で同じ部屋で施術を受けられますか？", "2名同室に追加料金はかかりません", "すべてのコースで同室をリクエスト", "お二人で異なるコースも選べます", "備考への記入も可能です（任意）", "予約申請時点では同室は確定しません"],
  "shop.html": ["2名同室リクエスト可", "2名同室に追加料金はかかりません", "すべてのコースで同室をリクエスト", "お二人で異なるコースも選べます", "備考への記入も可能です（任意）", "予約申請時点では同室は確定しません"]
};
for (const [file, phrases] of Object.entries(sameRoomLocks)) {
  const source = indexableHtml[file] || await read(file);
  requireFragments(file, source, phrases, "confirmed same-room business rules");
}

const bookingSameRoom = await read("booking.html");
requireFragments("booking.html", bookingSameRoom, [
  "2名同室に追加料金はかかりません",
  "すべてのコースで同室をリクエストでき",
  "ご要望欄にご記入いただけます（任意）",
  "There is no extra room fee for a same-room request",
  "requested for any course",
  "you may mention them in Notes (optional)",
  "双人同室不收取额外房间费用",
  "所有课程均可提出同室申请",
  "可在备注中说明（选填）",
  "별도 객실 추가 요금은 없습니다",
  "모든 코스에서 같은 공간을 요청할 수 있고",
  "메모에 남길 수 있습니다(선택 사항)"
], "booking same-room business rules");

const routing = await read("assets/language-routing.js");
if (/https?:\/\/wa\.me\//i.test(routing)) fail("assets/language-routing.js", "homepage WhatsApp CTA must route through booking.html, not directly to wa.me");
if (/configureHomeMobileCta|replaceChildren\s*\(/.test(routing)) fail("assets/language-routing.js", "mobile conversion CTA must be static HTML, not rebuilt at runtime");
if (!routing.includes('mobile_conversion_click') || !routing.includes('dataset.channel')) fail("assets/language-routing.js", "static mobile CTA conversion tracking is missing");
if (!routing.includes('gridTemplateColumns = "minmax(0,1fr) minmax(0,1fr) minmax(56px,.72fr)"')) fail("assets/language-routing.js", "three-button EN/ZH/KO mobile CTA layout guard is missing");

const staticCtas = {
  "index.html": ['data-channel="hpb">HotPepper予約', 'data-channel="web">ウェブ予約', 'data-channel="line">LINE相談'],
  "menu.html": ['data-channel="hpb">HotPepper予約', 'data-channel="web">ウェブ予約', 'data-channel="line">LINE相談'],
  "shop.html": ['data-channel="hpb">HotPepper予約', 'data-channel="web">ウェブ予約', 'data-channel="line">LINE相談'],
  "faq.html": ['data-channel="hpb">HotPepper予約', 'data-channel="web">ウェブ予約', 'data-channel="line">LINE相談'],
  "en/index.html": ['data-channel="web">Book Online', 'data-channel="whatsapp">WhatsApp', 'data-channel="phone">Call'],
  "zh/index.html": ['data-channel="web">网页预约', 'data-channel="whatsapp">WhatsApp', 'data-channel="line">LINE'],
  "ko/index.html": ['data-channel="web">온라인 예약', 'data-channel="whatsapp">WhatsApp', 'data-channel="line">LINE']
};
for (const [file, fragments] of Object.entries(staticCtas)) requireFragments(file, indexableHtml[file], fragments, "static mobile CTA");
for (const file of ["en/index.html", "zh/index.html", "ko/index.html"]) {
  if (!indexableHtml[file].includes("mode=whatsapp")) fail(file, "WhatsApp CTA must deep-link to booking mode=whatsapp");
}

requireFragments("zh/index.html", indexableHtml["zh/index.html"], ["东京蒲田站东口步行约1分钟", "足底・身体・香薰放松护理"], "search-intent H1");
requireFragments("ko/index.html", indexableHtml["ko/index.html"], ["도쿄 가마타역 동쪽 출구 도보 약 1분", "발・바디・아로마 릴랙세이션"], "search-intent H1");

for (const file of ["shop.html", "faq.html"]) {
  const html = indexableHtml[file];
  if (!html.includes("mode=whatsapp") || !html.includes("WhatsApp")) fail(file, "restored WhatsApp option must be visible and routed through booking.html");
  if (/https?:\/\/wa\.me\//i.test(html)) fail(file, "WhatsApp option must never bypass structured booking form");
}
if (indexableHtml["shop.html"].includes("完整な")) fail("shop.html", "mixed-language WhatsApp helper copy remains");

const jpExposureLocks = {
  "index.html": ["蒲田のマッサージ・リラクゼーション", "マッサージ・", "半個室（入口はカーテン）", "男性のお客様も歓迎"],
  "ashitsubo-fukurahagi.html": ["足裏マッサージ", "足つぼ", "ふくらはぎマッサージ", "足裏リフレクソロジー", "45分3,980円", "無料の足湯", "足裏マッサージ・足つぼの口コミを確認できます"],
  "bodycare-kamata.html": ["蒲田でもみほぐし・整体ボディケア", "整体ボディケア", "半個室（入口はカーテン）", "エレベーター", "60分4,500円", "施術着は無料", "整体・もみほぐしの口コミを確認できます"],
  "aroma-oil-kamata.html": ["オイルマッサージ", "アロマリンパ", "アロママッサージ", "半個室（入口はカーテン）", "エレベーター", "60分5,500円", "6種の香り", "アロママッサージ・オイルマッサージの口コミを確認できます"]
};
for (const [file, phrases] of Object.entries(jpExposureLocks)) requireFragments(file, indexableHtml[file], phrases, "Japanese money-keyword coverage");

for (const [file, html] of Object.entries(indexableHtml)) {
  if (/(nuru|adult|soap|soapy|風俗|リンガム)/i.test(html)) fail(file, "adult/incorrect-intent keyword leaked into an indexable page");
  if (/(指圧|あん摩)/.test(html)) fail(file, "regulated massage-service wording leaked into an indexable page");
}

if (sitemapUrls.length !== 22) fail("sitemap.xml", `expected 22 indexable URLs after Japanese money-page expansion, found ${sitemapUrls.length}`);

const expectedLastmod = {
  "https://shinyuuan.jp/recruit.html": "2027-01-02",
  "https://shinyuuan.jp/": "2027-01-02",
  "https://shinyuuan.jp/menu.html": "2027-01-02",
  "https://shinyuuan.jp/en/menu.html": "2027-01-02",
  "https://shinyuuan.jp/zh/menu.html": "2027-01-02",
  "https://shinyuuan.jp/ko/menu.html": "2027-01-02",
  "https://shinyuuan.jp/ashitsubo-fukurahagi.html": "2027-01-02",
  "https://shinyuuan.jp/bodycare-kamata.html": "2027-01-02",
  "https://shinyuuan.jp/aroma-oil-kamata.html": "2026-12-30",
  "https://shinyuuan.jp/kamata-late-night.html": "2026-12-30",
  "https://shinyuuan.jp/shop.html": "2026-12-30",
  "https://shinyuuan.jp/faq.html": "2026-12-30",
  "https://shinyuuan.jp/en/": "2027-01-02",
  "https://shinyuuan.jp/zh/": "2027-01-02",
  "https://shinyuuan.jp/ko/": "2027-01-02",
  "https://shinyuuan.jp/en/late-night-massage-kamata.html": "2026-12-30",
  "https://shinyuuan.jp/en/haneda-kamata-massage.html": "2026-12-30",
  "https://shinyuuan.jp/en/foot-massage-kamata.html": "2027-01-02",
  "https://shinyuuan.jp/headspa-kamata.html": "2026-12-30"
};
for (const [url, expectedDate] of Object.entries(expectedLastmod)) {
  const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const value = sitemap.match(new RegExp(`<url><loc>${escaped}</loc><lastmod>([^<]+)</lastmod>`))?.[1];
  if (value !== expectedDate) fail("sitemap.xml", `${url} lastmod should be ${expectedDate}`);
}
if (errors.length) {
  console.error(`SEO consistency check failed:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`SEO consistency check passed for ${indexableFiles.size} sitemap pages: canonical/index rules, structured data, internal links, Japanese money-keyword coverage, incorrect-intent exclusions, January closure, official logo, static multilingual mobile CTAs, restored WhatsApp handoff, search-intent H1s, local-business facts and regression guards.`);