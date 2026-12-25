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
    if (!(e.target instanceof Element) || !e.target.closest(".nav-item")) closeAllDropdowns(null);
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
  /* Pricing billing cadence switch (Monthly / Yearly, no slider) */
  const switchEl = document.querySelector("[data-billing-switch]");
  if (switchEl) {
    const opts = Array.from(switchEl.querySelectorAll("[data-billing-opt]"));
    const monthlyEls = Array.from(document.querySelectorAll("[data-price-monthly]"));
    const yearlyEls = Array.from(document.querySelectorAll("[data-price-yearly]"));
    const planInput = document.querySelector("[data-billing-plan-input]");
    const planSubmit = document.querySelector("[data-billing-submit]");
    function setPeriod(period) {
      const isYearly = period === "yearly";
      for (const btn of opts) {
        const active = btn.getAttribute("data-billing-opt") === period;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      }
      for (const el of monthlyEls) el.hidden = isYearly;
      for (const el of yearlyEls) el.hidden = !isYearly;
      if (planInput) planInput.value = period;
      if (planSubmit) planSubmit.textContent = isYearly ? "Upgrade to Unlimited ($149/yr)" : "Upgrade to Unlimited ($19/mo)";
    }
    for (const btn of opts) {
      btn.addEventListener("click", () => setPeriod(btn.getAttribute("data-billing-opt")));
    }
  }

  /* Quote template pages: copy plain-text template and print */
  const copyBtns = Array.from(document.querySelectorAll("[data-copy-template]"));
  for (const btn of copyBtns) {
    btn.addEventListener("click", async () => {
      const src = document.getElementById(btn.getAttribute("data-copy-template") || "");
      const status = btn.parentElement ? btn.parentElement.querySelector("[data-copy-status]") : null;
      if (!src) return;
      const text = src.textContent || "";
      let ok = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          ok = true;
        }
      } catch {
        ok = false;
      }
      if (!ok) {
        try {
          const range = document.createRange();
          range.selectNodeContents(src);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          ok = document.execCommand("copy");
          sel.removeAllRanges();
        } catch {
          ok = false;
        }
      }
      if (status) status.textContent = ok ? "Copied" : "Select the text below and copy it";
    });
  }

  for (const btn of Array.from(document.querySelectorAll("[data-print-template]"))) {
    btn.addEventListener("click", () => window.print());
  }
})();
