import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { Script } from "node:vm";

const errors = [];
const read = file => readFile(new URL(`../${file}`, import.meta.url), "utf8");
const requireText = (file, content, text, label = text) => {
  if (!content.includes(text)) errors.push(`${file}: missing ${label}`);
};
const forbidText = (file, content, text, label = text) => {
  if (content.includes(text)) errors.push(`${file}: still contains ${label}`);
};

for (const file of ["assets/booking-mode.js", "assets/secondary-pages.js"]) {
  const path = fileURLToPath(new URL(`../${file}`, import.meta.url));
  const result = spawnSync(process.execPath, ["--check", path], { encoding: "utf8" });
  if (result.status !== 0) errors.push(`${file}: JavaScript syntax check failed: ${result.stderr.trim()}`);
}

const booking = await read("assets/booking-mode.js");
const preview = await read("assets/booking-mobile-preview.js");
for (const fragment of ["const updateCourseHint = () =>", "course.key.toLowerCase().includes(\"aroma\")", "note.hidden = !"]) {
  requireText("assets/booking-mobile-preview.js",preview,fragment,"course-conditional aroma note: " + fragment);
}

const previewPath = fileURLToPath(new URL("../assets/booking-mobile-preview.js", import.meta.url));
const previewSyntax = spawnSync(process.execPath, ["--check",previewPath], {encoding:"utf8"});
if (previewSyntax.status !== 0) errors.push("preview JS syntax: " + previewSyntax.stderr.trim());
for (const token of ["updateCourseHint", "updatePhoneHints", "latePhoneHint", "sameDayCallHint", "noSlots", "sameRoomHint"]) {
  requireText("assets/booking-mobile-preview.js",preview,token,"preview enhancement " + token);
}
for (const [text, label] of [
  ["const order = [\"web\", \"whatsapp\", \"line\", \"phone\"]", "four always-visible direct booking channels"],
  ["requestedCourse", "explicit course preselection without filtering"],
  ["service_context", "service context analytics"],
  ["course_group", "course group analytics"],
  ["origin_page", "origin page analytics"],
  ["sy_o=", "web submission origin persistence"],
  ["sy_c=", "web submission CTA persistence"],
  ["sy_s=", "web submission service persistence"],
  ["payload.utm_content", "web submission machine-readable attribution field"],
  ["service: ${bookingContext.service}", "human-readable service attribution fallback"],
  ["booking_form_duplicate", "duplicate submission analytics separation"],
  ["roundUp", "elapsed-time-only same-day slot filtering"],
  ["currentDayEarlyTimes", "after-midnight current-calendar slots"],
  ["00:00 (next day)", "24:00 next-day booking request"],
  ["00:30 (next day)", "24:30 next-day booking request"],
  ["01:00 (next day)", "25:00 next-day booking request"],
  ["全コースの最終希望開始時刻は翌1:00（25:00）です", "All-course 25:00 final requested start wording"],
  ["23:00以降に実際にご来店の場合のみ深夜料金800円", "arrival-based late-night fee wording"],
  ["originalTrackEvent(\"booking_form_duplicate\", eventParameters);\n      return;", "duplicate event early return"]
]) requireText("assets/booking-mode.js", booking, text, label);

for (const [text, label] of [
  ["minAdvanceMinutes", "hard lead-time restriction"],
  ["quietHoursEarliestMinutes", "pre-opening noon floor"],
  ["bookingAlternative", "second-choice scheduling block"],
  ["secondDate", "second preferred date"],
  ["secondTime", "second preferred time"],
  ["timeFlex", "time flexibility selector"],
  ["showAllCourses", "course filtering toggle"],
  ["filterableServices", "source-page course filtering"],
  ["channelHpb", "HotPepper booking-page channel"],
  ["booking-v2-other-channels", "collapsed secondary booking channels"],
  ["preferred = (lang ===", "language-specific channel hiding"],
  ["closingMinutes", "no per-course closing-time restriction"],
  ["requestedTreatmentMinutes", "no per-course length filtering"]
]) forbidText("assets/booking-mode.js", booking, text, label);

const secondary = await read("assets/secondary-pages.js");
for (const [path, service] of [
  ["/bodycare-kamata.html", "body"],
  ["/aroma-oil-kamata.html", "aroma"],
  ["/ashitsubo-fukurahagi.html", "foot"],
  ["/headspa-kamata.html", "head"],
  ["/kamata-late-night.html", "late"]
]) {
  requireText("assets/secondary-pages.js", secondary, `\"${path}\": \"${service}\"`, `${path} booking context`);
}
requireText("assets/secondary-pages.js", secondary, 'url.searchParams.set("service", serviceContext)', "service parameter propagation");
requireText("assets/secondary-pages.js", secondary, 'url.searchParams.set("origin", origin)', "origin parameter propagation");

const bookingHtml = await read("booking.html");
for (const [file, source] of [["booking.html", bookingHtml], ["assets/booking-mobile-preview.js", preview]]) {
  requireText(file, source, "Hours: 11 AM–2 AM · Latest requested start: 1 AM (next day)", "concise English hours headline");
  requireText(file, source, "Japan time (JST) · Confirmation by reply · ¥800/person for arrivals from 11 PM", "concise English fee and confirmation copy");
}
requireText("booking.html", bookingHtml, 'id="enSelectedStart"', "English full-date selection confirmation");
requireText("booking.html", bookingHtml, 'window.syaBookingEnglishStart()', "English preview uses the actual date");
requireText("booking.html", bookingHtml, 'time:timeLabel().slice(0,40)', "original Apps Script time payload preserved");
requireText("assets/booking-mode.js", booking, 'window.syaBookingEnglishStart = englishSelectedStart', "selected start date formatter");
requireText("assets/booking-mode.js", booking, 'lang === "en" ? englishOptionLabel(item.label, dateValue) : item.label', "English-only display formatting");
requireText("assets/booking-mode.js", booking, '<option value="${item.minutes}|${item.label}">', "unchanged time submission value");
requireText("assets/booking-mobile-preview.js", preview, 'hours.style.whiteSpace = lang === "en" ? "pre-line" : ""', "English two-line display only");

requireText("booking.html",bookingHtml,'formTitle:"ご希望の日時を選択"',"short Japanese booking heading");
forbidText("booking.html",bookingHtml,'id="secondCourseDifferent"',"guest 2 must not be forced into separate course selection");
forbidText("booking.html",bookingHtml,"03-6874-6808 ↗","external-link arrow must not label phone dial");
for (const marker of ['id="latePhoneHint"', 'id="sameDayCallHint"', '<script src="assets/booking-mobile-preview.js?v=20261212-m2"></script>']) {
  requireText("booking.html",bookingHtml,marker,"preview UI element " + marker);
}
forbidText("booking.html", bookingHtml, 'id="nominationOptions"', "staff nomination selector must not appear");
forbidText("booking.html", bookingHtml, 'name="nomination"', "staff nomination radio controls must not appear");
forbidText("booking.html", bookingHtml, 'const NOMINATIONS=', "staff nomination choices must not be offered");
requireText("booking.html", bookingHtml, 'return "none";', "legacy Apps Script booking compatibility");
const menuHtml = await read("menu.html");
forbidText("menu.html", menuHtml, "<th>スタッフ指名</th>", "unavailable staff nomination fee");
forbidText("menu.html", menuHtml, "<th>店長指名</th>", "unavailable manager nomination fee");
requireText("booking.html", bookingHtml, '<script src="assets/booking-mode.js?v=20261212-m2"></script>', "booking-mode runtime include");
requireText("booking.html", bookingHtml, "FORM_LIVE_TESTED = true", "live-tested web form lock");
requireText("booking.html", bookingHtml, '<meta name="robots" content="noindex,follow">', "booking page remains noindex");
for (const [text, label] of [
  ["addons:webAddonsValue()", "structured add-ons in web payload"],
  ["addonsLabel:webAddonsLabel()", "localized add-on labels in web payload"],
  ["nomination:webNominationValue()", "structured nomination in web payload"],
  ["nominationLabel:webNominationLabel()", "localized nomination label in web payload"],
  ["addons:webAddonsValue(),\n    nomination:webNominationValue()", "add-ons and nomination in submission signature"],
  ["sameRoomRequested:sameRoomRequested()", "same-room request in submission signature and payload"],
  ['id="sameRoomSection" hidden', "same-room request UI starts hidden"],
  ['id="sameRoom"', "same-room request checkbox"],
  ['params.get("room")==="pair"', "pair-room URL preselection"],
  ['guests==="2"', "same-room request restricted to exactly two guests"],
  ["webOutcomeUnknown:", "multilingual unknown-outcome copy"],
  ["webSubmissionOutcomeUnknownSignature", "same-payload timeout lock"],
  ["booking_form_submit_unknown", "unknown-outcome analytics"],
  ['error?.name==="AbortError"', "timeout detection"],
  ['"transport_or_response"', "transport failure unknown-outcome reason"],
  ['reason:"backend_rejected"', "explicit backend rejection analytics"]
]) requireText("booking.html", bookingHtml, text, label);

const backend = await read("docs/google-apps-script/Code.gs");
try {
  new Script(backend, { filename: "docs/google-apps-script/Code.gs" });
} catch (error) {
  errors.push(`docs/google-apps-script/Code.gs: JavaScript syntax check failed: ${error.message}`);
}
for (const [text, label] of [
  ['var SERVICE_VERSION = "5"', "booking backend schema version 5"],
  ['"addons",\n  "addons_label",\n  "nomination",\n  "nomination_label",\n  "same_room_requested"', "append-only booking sheet fields including same-room request"],
  ["addons: 240", "backend add-ons validation limit"],
  ["addonsLabel: 700", "backend add-on label validation limit"],
  ["nomination: 40", "backend nomination validation limit"],
  ["nominationLabel: 160", "backend nomination label validation limit"],
  ["normalizeBookingKey_(payload.addons)", "add-ons in duplicate fingerprint"],
  ['normalizeBookingKey_(payload.nomination || "none")', "nomination in duplicate fingerprint"],
  ["normalizeSameRoomKey_(payload.sameRoomRequested)", "same-room request in duplicate fingerprint"],
  ["getRange(startRow, 1, lastRow - startRow + 1, 23)", "duplicate scan includes same-room field"],
  ["payload.addonsLabel", "add-on label persisted and mailed"],
  ["payload.nominationLabel", "nomination label persisted and mailed"],
  ['payload.sameRoomRequested ? "TRUE" : "FALSE"', "same-room request persisted in column W"],
  ["text.sameRoom", "same-room request included in store notification mail"],
  ['data.sameRoomRequested = raw.sameRoomRequested === true', "same-room request validated as a boolean"],
  ['data.guests !== "2"', "same-room request rejected unless exactly two guests"]
]) requireText("docs/google-apps-script/Code.gs", backend, text, label);

// English CRO final QA: avoid a silent WhatsApp non-send and trains skipping Keikyu Kamata.
const hanedaHtml = await read("en/haneda-kamata-massage.html");
requireText("en/haneda-kamata-massage.html", hanedaHtml, "Airport Limited Express (エアポート快特 / Airport Kaitoku)", "non-stopping airport train warning");
requireText("en/haneda-kamata-massage.html", hanedaHtml, "Keikyu Kamata Station (KK11)", "correct airport train destination");
requireText("booking.html", bookingHtml, 'id="whatsappSendHint"', "WhatsApp send-again notice at submit button");
requireText("assets/booking-mode.js", booking, 'if (whatsappHint) whatsappHint.hidden = webMode;', "WhatsApp-only notice visibility");
for (const language of ["en", "zh", "ja", "ko"]) {
  const start = bookingHtml.indexOf(`Object.assign(I18N.${language},{`);
  const end = bookingHtml.indexOf("\n});", start);
  const i18nBlock = start < 0 || end < 0 ? "" : bookingHtml.slice(start, end);
  requireText("booking.html", i18nBlock, "whatsappSendHint:", `${language} translated WhatsApp send notice`);
}

// Verify selected-course summary from the actual production booking source.
// No network, booking submission, or production analytics is involved.
try {
  const groupsStart=bookingHtml.indexOf("const COURSE_GROUPS=");
  const groupsEnd=bookingHtml.indexOf("const ADDONS=",groupsStart);
  const groupsSource=bookingHtml.slice(groupsStart,groupsEnd);
  const courses=new Script(groupsSource+"\nCOURSE_GROUPS.flatMap(group=>group.items)").runInNewContext({});
  const summaryStart=bookingHtml.indexOf("function updateSelectedCourseSummary(){");
  const summaryEnd=bookingHtml.indexOf("function updatePreview(){",summaryStart);
  const summarySource=bookingHtml.slice(summaryStart,summaryEnd);
  const nodes=Object.fromEntries(["selectedCourseSummary","selectedCourseName","selectedCourseDetail","changeCourseButton"].map(id=>[id,{hidden:false,textContent:""}]));
  const labels={ja:"コースを変更",en:"Change course",zh:"更换套餐",ko:"코스 변경"};
  const durations={ja:"分",en:" min",zh:"分钟",ko:"분"};
  let active=null;
  const ctx={lang:"en",selectedCourse:()=>active,$:id=>nodes[id],money:n=>"¥"+n.toLocaleString("en-US")};
  const script=new Script(summarySource+"\nupdateSelectedCourseSummary()");
  let verified=0;
  for(const language of Object.keys(labels)){
    ctx.lang=language;
    for(const course of courses){
      active=course;
      script.runInNewContext(ctx);
      if(nodes.selectedCourseSummary.hidden||nodes.selectedCourseName.textContent!==course[language]||!nodes.selectedCourseDetail.textContent.includes(course.min+durations[language])||!nodes.selectedCourseDetail.textContent.includes(ctx.money(course.price))||nodes.changeCourseButton.textContent!==labels[language])throw new Error(language+":"+course.key+" summary mismatch");
      verified++;
    }
  }
  active=null;
  script.runInNewContext(ctx);
  if(!nodes.selectedCourseSummary.hidden||verified!==68)throw new Error("empty state or 68-course-language coverage mismatch");
  requireText("booking.html",bookingHtml,'selectTime:"Select time"',"short English time placeholder");
  requireText("booking.html",bookingHtml,'id="changeCourseButton"',"course change button");
  requireText("booking.html",bookingHtml,'updateSelectedCourseSummary();',"course summary bound to original preview update");
} catch(error) {
  errors.push("booking.html: selected-course summary check failed: "+error.message);
}

if (errors.length) {
  console.error(`Booking Simple Recovery check failed:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log("Booking Simple Recovery check passed: all courses stay visible, four direct channels stay visible, only elapsed times are filtered, and analytics guards remain intact.");
