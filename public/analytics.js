(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  var p = location.pathname || "/";
  if (p === "/owner" || p.indexOf("/owner/") === 0) return;

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID().replace(/-/g, "").slice(0, 24);
    }
    return Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
  }

  function getVisitorId() {
    try {
      var v = localStorage.getItem("kq_vid");
      if (v && v.length >= 8) return v;
      v = uid();
      localStorage.setItem("kq_vid", v);
      return v;
    } catch (_) {
      return uid();
    }
  }

  function getSessionId() {
    var now = Date.now();
    try {
      var raw = sessionStorage.getItem("kq_sid");
      if (raw) {
        var parts = raw.split(":");
        if (parts.length === 2 && now - Number(parts[1]) < 30 * 60 * 1000) {
          sessionStorage.setItem("kq_sid", parts[0] + ":" + now);
          return parts[0];
        }
      }
      var s = uid();
      sessionStorage.setItem("kq_sid", s + ":" + now);
      return s;
    } catch (_) {
      return uid();
    }
  }

  var vid = getVisitorId();
  var sid = getSessionId();
  var pvk = uid();
  var params = new URLSearchParams(location.search || "");

  function send(payload, useBeacon) {
    var body = JSON.stringify(payload);
    if (useBeacon && navigator.sendBeacon) {
      try {
        var blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon("/api/t", blob)) return;
      } catch (_) {}
    }
    try {
      fetch("/api/t", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: body,
        keepalive: true,
        credentials: "same-origin",
      }).catch(function () {});
    } catch (_) {}
  }

  var tz = "";
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch (_) {}

  // Initial pageview
  send(
    {
      type: "pageview",
      sid: sid,
      vid: vid,
      pvk: pvk,
      path: p,
      qs: (location.search || "").slice(0, 300),
      title: (document.title || "").slice(0, 200),
      ref: (document.referrer || "").slice(0, 500),
      utm_source: params.get("utm_source") || "",
      utm_medium: params.get("utm_medium") || "",
      utm_campaign: params.get("utm_campaign") || "",
      utm_content: params.get("utm_content") || "",
      utm_term: params.get("utm_term") || "",
      sw: window.screen ? window.screen.width : 0,
      sh: window.screen ? window.screen.height : 0,
      lang: navigator.language || "",
      tz: tz,
    },
    false
  );

  // Active time + scroll depth tracking
  var activeMs = 0;
  var visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
  var maxScroll = 0;
  var lastSentDur = 0;
  var lastSentScroll = 0;

  function updateScroll() {
    var doc = document.documentElement;
    var body = document.body;
    var scrollTop = window.scrollY || doc.scrollTop || (body ? body.scrollTop : 0) || 0;
    var docHeight = Math.max(doc.scrollHeight, body ? body.scrollHeight : 0) - window.innerHeight;
    var pct = docHeight <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100)));
    if (pct > maxScroll) maxScroll = pct;
  }

  var scrollTimer = null;
  window.addEventListener(
    "scroll",
    function () {
      if (scrollTimer) return;
      scrollTimer = setTimeout(function () {
        scrollTimer = null;
        updateScroll();
      }, 200);
    },
    { passive: true }
  );
  updateScroll();

  function currentActiveSeconds() {
    var total = activeMs + (visibleSince ? Date.now() - visibleSince : 0);
    return Math.min(14400, Math.max(0, Math.round(total / 1000)));
  }

  function flush(type, useBeacon) {
    updateScroll();
    var dur = currentActiveSeconds();
    if (type === "heartbeat" && dur <= lastSentDur && maxScroll <= lastSentScroll) return;
    lastSentDur = dur;
    lastSentScroll = maxScroll;
    send(
      {
        type: type,
        sid: sid,
        vid: vid,
        pvk: pvk,
        path: p,
        dur: dur,
        scroll: maxScroll,
      },
      useBeacon
    );
  }

  var hbTimer = setInterval(function () {
    if (document.visibilityState === "visible") flush("heartbeat", false);
  }, 20000);

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      if (visibleSince) {
        activeMs += Date.now() - visibleSince;
        visibleSince = 0;
      }
      flush("leave", true);
    } else if (document.visibilityState === "visible") {
      visibleSince = Date.now();
    }
  });

  window.addEventListener("pagehide", function () {
    if (visibleSince) {
      activeMs += Date.now() - visibleSince;
      visibleSince = 0;
    }
    clearInterval(hbTimer);
    flush("leave", true);
  });

  // Auto-track key CTA, signup, pricing, upgrade, send, and outbound clicks
  document.addEventListener(
    "click",
    function (e) {
      var target = e.target && e.target.closest ? e.target.closest("a, button") : null;
      if (!target) return;
      var tag = target.tagName.toLowerCase();
      var text = (target.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
      var href = tag === "a" ? target.getAttribute("href") || "" : "";
      var form = target.closest ? target.closest("form") : null;
      var action = form ? form.getAttribute("action") || "" : "";

      var evName = "";
      var meta = {};
      if (target.dataset && target.dataset.track) {
        evName = target.dataset.track;
      } else if (href === "/signup" || href.indexOf("/signup?") === 0) {
        evName = "cta_signup";
      } else if (href === "/login" || href.indexOf("/login?") === 0) {
        evName = "cta_login";
      } else if (href === "/pricing" || href.indexOf("/pricing?") === 0) {
        evName = "cta_pricing";
      } else if (action === "/billing/checkout") {
        evName = "cta_upgrade";
      } else if (
        (tag === "button" && target.value === "send") ||
        (action && action.indexOf("/send") >= 0)
      ) {
        evName = "cta_estimate_send";
      } else if (href && /^https?:\/\//i.test(href)) {
        try {
          var u = new URL(href);
          if (u.host !== location.host) {
            evName = "outbound_click";
            meta.url = href.slice(0, 200);
          }
        } catch (_) {}
      } else if (target.classList && target.classList.contains("btn-primary")) {
        evName = "cta_click";
      }

      if (!evName) return;
      if (href) meta.href = href.slice(0, 200);
      send(
        {
          type: "event",
          sid: sid,
          vid: vid,
          path: p,
          name: evName,
          label: text,
          meta: meta,
        },
        true
      );
    },
    true
  );
})();
