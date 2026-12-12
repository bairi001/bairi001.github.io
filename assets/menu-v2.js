(() => {
  "use strict";
  const page=document.querySelector(".menu-v2");
  if(!page)return;
  const filter=page.querySelector(".v2-duration"),rows=[...page.querySelectorAll("tr[data-id]")],buttons=[...filter.querySelectorAll("[data-filter]")],counter=filter.querySelector(".v2-count");
  function apply(value){
    let count=0;
    const [lo,hi]=value.split("-").map(Number);
    rows.forEach(row=>{const min=Number(row.dataset.duration);const visible=value==="all"||(min>=lo&&min<=(hi||lo));row.hidden=!visible;if(visible)count++;});
    page.querySelectorAll(".menu-section").forEach(section=>{const courses=[...section.querySelectorAll("tr[data-id]")];if(courses.length)section.hidden=courses.every(row=>row.hidden);});
    buttons.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.filter===value)));
    counter.textContent=value==="all"?filter.dataset.all:count+filter.dataset.shown;
  }
  buttons.forEach(button=>button.addEventListener("click",()=>apply(button.dataset.filter)));
  page.querySelectorAll("[data-reset-filter],.v2-jump a").forEach(link=>link.addEventListener("click",()=>apply("all")));
})();
