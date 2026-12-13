// The links work with JavaScript disabled. Keep the two mobile menus independent.
(() => {
  const picker = document.querySelector(".salon-language");
  const button = document.querySelector("#hamburger");
  if (!picker) return;
  for (const event of ["click", "focusin"]) {
    document.addEventListener(event, e => {
      if (!picker.contains(e.target)) picker.open = false;
    });
  }
  picker.addEventListener("toggle", () => {
    if (picker.open && button?.classList.contains("active")) button.click();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && picker.open) {
      picker.open = false;
      picker.querySelector("summary").focus();
    }
  });
})();
