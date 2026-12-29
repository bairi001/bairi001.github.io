// Mobile booking presentation: no new guest-course fields or backend changes.
// Booking selection is a preference, not an irrevocable course commitment.
(() => {
  "use strict";
  if (typeof I18N !== "object" || typeof $ !== "function" || !$("latePhoneHint")) return;
  const copy = {
    ja: {
      noSlots: "本日のウェブ予約で選べる時刻は終了しました。今夜のご来店をご希望の場合は、お電話で空き状況をご相談ください。",
      urgent: "本日お急ぎの場合は、電話で空き状況をご確認ください。",
      hours: "全コースの最終希望開始時刻は翌1:00（25:00）です。空き状況は当店からの返信でご案内します。営業時間11:00〜翌2:00。実際のご来店が23:00以降の場合は深夜料金は1名様につき800円です。すべて日本標準時（JST）です。",
      room: "2名同室の追加料金はかかりません。別々のコースをご希望の場合はご要望欄に記入できます（任意）。お部屋・スタッフ・開始時間を確認し、同室利用の可否は店舗からの返信でお知らせします。"
    },
    en: {
      noSlots: "There are no selectable web booking times left today. Please call to check whether a later visit can be arranged.",
      urgent: "Need to visit today? Call to check availability.",
      hours: "Hours: 11 AM–2 AM · Latest requested start: 1 AM (next day)\nJapan time (JST) · Confirmation by reply · ¥800/person for arrivals from 11 PM",
      room: "There is no extra charge for requesting the same room. You can mention different course preferences in Notes (optional). Room, staff and time are subject to our confirmation."
    },
    zh: {
      noSlots: "今天网页可选的预约时间已结束。如希望今晚晚些到店，请电话咨询能否安排。",
      urgent: "今天希望尽快到店？请电话确认是否有空位。",
      hours: "所有套餐的最晚希望开始时间统一为次日01:00（25:00），以店铺回复确认为准。营业时间11:00—次日2:00。实际23:00或之后到店每位加收深夜费¥800。所有时间均为日本时间。",
      room: "双人同室不额外收费。如果两人希望选择不同套餐，可以在备注中说明（选填）。是否能同室及具体安排以店铺回复为准。"
    },
    ko: {
      noSlots: "오늘 웹 예약에서 선택 가능한 시간이 종료되었습니다. 오늘 밤 늦게 방문하려면 전화로 가능 여부를 확인해 주세요.",
      urgent: "오늘 급히 방문하시려면 전화로 가능한 시간을 확인해 주세요.",
      hours: "모든 코스의 마지막 희망 시작 시간은 다음 날 오전 1시(25:00)입니다. 매장 답변으로 확정됩니다. 영업시간 11:00~다음 날 2:00. 실제 23:00 이후 방문 시 1인당 심야 요금 800엔이 적용됩니다. 일본 표준시 기준입니다.",
      room: "같은 공간 요청에는 추가 요금이 없습니다. 서로 다른 코스를 원하시면 메모에 남길 수 있습니다(선택 사항). 공간, 담당자 및 시간은 매장 답변으로 확정됩니다."
    }
  };
  const todayJst = () => {
    const p = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const get = kind => p.find(item => item.type === kind)?.value || "";
    return get("year") + "-" + get("month") + "-" + get("day");
  };
  const updateCourseHint = () => {
    const note = document.querySelector(".arrival-choice-note");
    if (!note) return;
    const course = selectedCourse();
    note.hidden = !(course && course.key.toLowerCase().includes("aroma"));
  };
  const updatePhoneHints = () => {
    const sameDay = $("date").value === todayJst();
    const noSlots = sameDay && $("time").options.length <= 1;
    const late = $("latePhoneHint");
    const urgent = $("sameDayCallHint");
    const date = $("date").value;
    const special = window.syaShortDay?.(date);
    const carry = date === "2026-12-31" && Array.from($("time").options).some(o => o.value && parseInt(o.value, 10) < 120);
    const schedule = {
      ja:"12/31・1/1は11:00〜20:00。ご予約は当店の返信で確定します。",
      en:"Dec 31 & Jan 1: 11 AM–8 PM JST. Confirmed by reply.",
      zh:"12月31日和1月1日营业时间为11:00–20:00（日本时间），预约以回复确认为准。",
      ko:"12월 31일·1월 1일 11:00~20:00 (일본 시간). 매장 답변으로 확정됩니다."
    }[lang];
    const early = {ja:"12/31の午前2時までは前日分の深夜営業です（深夜料金1名様800円）。",en:"Dec 31 before 2 AM is part of Dec 30 service (+¥800 each).",zh:"12月31日凌晨2点前属前一晚营业，每位另加800日元。",ko:"12월 31일 새벽 2시까지는 전날 심야 영업입니다(1인당 800엔 추가)."}[lang];
    const closed = {ja:"この日はご希望のコースに合う時間がありません。別の日付をお選びください。",en:"No times remain for this selection. Please choose another date.",zh:"当天该项目已无可选时段，请改选日期。",ko:"선택 가능한 시간이 없습니다. 다른 날짜를 선택해 주세요."}[lang];
    const ended = special && $("time").options.length <= 1;
    const hours = document.querySelector('[data-i18n="hoursHint"]');
    if (hours) hours.textContent = special ? [schedule,carry ? early : "",ended ? closed : ""].filter(Boolean).join(" ") : copy[lang].hours;
    const trust = document.querySelector('[data-i18n="trustHoursSub"]');
    if (trust) trust.textContent = special ? schedule : I18N[lang].trustHoursSub;
    late.hidden = !noSlots || special;
    urgent.hidden = !sameDay || noSlots;
    late.querySelector(".phone-copy").textContent = copy[lang].noSlots;
    urgent.querySelector(".phone-copy").textContent = copy[lang].urgent;
  };
  const originalApplyLanguage = applyLanguage;
  applyLanguage = function(next, options) {
    originalApplyLanguage(next, options);
    I18N[lang].hoursHint = copy[lang].hours;
    I18N[lang].sameRoomHint = copy[lang].room;
    const hours = document.querySelector('[data-i18n="hoursHint"]');
    const room = document.querySelector('[data-i18n="sameRoomHint"]');
    if (hours) {
      hours.textContent = copy[lang].hours;
      hours.style.whiteSpace = lang === "en" ? "pre-line" : "";
    }
    if (room) room.textContent = copy[lang].room;
    updateCourseHint();
    updatePhoneHints();
  };
  $("bookingForm").addEventListener("input", e => {
    if (e.target.matches("#date, #course, [data-addon]")) updatePhoneHints();
  });
  $("bookingForm").addEventListener("change", e => {
    if (e.target.matches("#course, [data-addon]")) updatePhoneHints();
  });
  $("course").addEventListener("change", updateCourseHint);
  $("date").addEventListener("change", updatePhoneHints);
  $("time").addEventListener("change", updatePhoneHints);
  // Apply the copy on initial page load as well as subsequent language switches.
  applyLanguage(lang);
})();
