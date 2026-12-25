/* KovaQuote Marketing — minimal vanilla JS (<3KB) */
(function () {
  "use strict";

  const triggers = Array.from(document.querySelectorAll("[data-dropdown-trigger]"));
  const closeAllDropdowns = (except) => {
    for (const btn of triggers) {
      if (btn === except) continue;
      btn.setAttribute("aria-expanded", "false");
      const panel = document.getElementById(btn.getAttribute("aria-controls") || "");
      if (panel) panel.hidden = true;
    }
  };

  for (const btn of triggers) {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const expanded = btn.getAttribute("aria-expanded") === "true";
      closeAllDropdowns(btn);
      btn.setAttribute("aria-expanded", expanded ? "false" : "true");
      const panel = document.getElementById(btn.getAttribute("aria-controls") || "");
      if (panel) panel.hidden = expanded;
    });
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".nav-item")) closeAllDropdowns(null);
  });

  const mobileBtn = document.querySelector("[data-mobile-toggle]");
  const mobileDrawer = document.getElementById("mobile-nav-drawer");
  if (mobileBtn && mobileDrawer) {
    mobileBtn.addEventListener("click", () => {
      const open = mobileBtn.getAttribute("aria-expanded") === "true";
      mobileBtn.setAttribute("aria-expanded", open ? "false" : "true");
      mobileDrawer.hidden = open;
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllDropdowns(null);
      if (mobileBtn && mobileDrawer && !mobileDrawer.hidden) {
        mobileBtn.setAttribute("aria-expanded", "false");
        mobileDrawer.hidden = true;
        mobileBtn.focus();
      }
    }
  });

  /* Billing cadence toggle (used on /pricing) */
  const toggleBtns = Array.from(document.querySelectorAll("[data-billing-cadence]"));
  if (toggleBtns.length) {
    for (const btn of toggleBtns) {
      btn.addEventListener("click", () => {
        const mode = btn.getAttribute("data-billing-cadence");
        for (const b of toggleBtns) {
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        }
        document.documentElement.setAttribute("data-billing", mode || "monthly");
      });
    }
  }

  /* Subtle reveal on scroll */
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reveals = Array.from(document.querySelectorAll("[data-reveal]"));
  if (!prefersReduced && reveals.length && "IntersectionObserver" in window) {
    document.documentElement.classList.add("js-ready");
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );
    for (const el of reveals) io.observe(el);
  }
})();
