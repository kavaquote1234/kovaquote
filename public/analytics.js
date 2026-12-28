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

  function isInternalUtm(src, med) {
    var s = String(src || "").trim().toLowerCase();
    var m = String(med || "").trim().toLowerCase();
    if (!s) return false;
    if (s === "product") return false;
    if (s === "site" || s === "internal") return true;
    if (s === "seo" && (!m || m === "content")) return true;
    return false;
  }

  function isInternalHost(host) {
    var h = String(host || "").trim().toLowerCase().replace(/^www\./, "");
    if (!h) return true;
    return (
      h === location.hostname.toLowerCase().replace(/^www\./, "") ||
      h === "kovaquote.com" ||
      h.slice(-14) === ".kovaquote.com" ||
      h === "kovaquote.apps.grok.bot" ||
      h === "localhost" ||
      h === "127.0.0.1"
    );
  }

  function seoStepFromPath(pathname) {
    var clean = String(pathname || "").split("?")[0].split("#")[0].replace(/\/+$/, "");
    var m = clean.match(/^\/(guides|templates|compare|industries|quote-templates|calculators)\/([a-z0-9-]+)$/i);
    if (m) return m[1].toLowerCase() + ":" + m[2].toLowerCase();
    if (clean === "/guides" || clean === "/templates" || clean === "/quote-templates" || clean === "/calculators" || clean === "/switch") {
      return clean.slice(1);
    }
    return "";
  }

  function addStep(list, step) {
    var clean = String(step || "").trim().toLowerCase().replace(/[^a-z0-9._:-]/g, "").slice(0, 90);
    if (!clean) return list;
    if (list.indexOf(clean) < 0) list.push(clean);
    return list.slice(0, 12);
  }

  function computeAttribution(pathname, searchParams) {
    var ft = {};
    try {
      ft = JSON.parse(localStorage.getItem("kq_first_touch") || "{}") || {};
    } catch (_) {
      ft = {};
    }
    if (!ft.landing_path) {
      ft.landing_path = String(pathname || "/").slice(0, 240);
    }
    if (!ft.referrer_host && document.referrer) {
      try {
        var rHost = new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, "");
        if (rHost && !isInternalHost(rHost)) ft.referrer_host = rHost.slice(0, 120);
      } catch (_) {}
    }

    var rawSrc = (searchParams.get("utm_source") || "").trim();
    var rawMed = (searchParams.get("utm_medium") || "").trim();
    var rawCamp = (searchParams.get("utm_campaign") || "").trim();
    var rawFrom = (searchParams.get("from") || "").trim();
    var rawInternal = isInternalUtm(rawSrc, rawMed);

    if (rawSrc && !rawInternal && !ft.utm_source) {
      ft.utm_source = rawSrc.slice(0, 80);
      ft.utm_medium = rawMed.slice(0, 80);
      ft.utm_campaign = rawCamp.slice(0, 120);
    }

    var steps = Array.isArray(ft.internal_steps) ? ft.internal_steps.slice() : [];
    var currentStep = "";
    if (rawInternal) {
      if (rawSrc.toLowerCase() === "site") {
        currentStep = (rawMed || rawFrom || "site").toLowerCase();
      } else if (rawSrc.toLowerCase() === "seo") {
        currentStep = rawCamp ? "seo:" + rawCamp.toLowerCase() : "seo";
      } else {
        currentStep = (rawCamp || rawMed || "internal").toLowerCase();
      }
      steps = addStep(steps, currentStep);
    }
    if (rawFrom.toLowerCase() === "generator" || pathname.indexOf("/free-quote-generator") === 0) {
      currentStep = currentStep || "generator";
      steps = addStep(steps, "generator");
    }
    var seoStep = seoStepFromPath(pathname);
    if (seoStep) {
      currentStep = currentStep || seoStep;
      steps = addStep(steps, seoStep);
    }
    ft.internal_steps = steps;
    if (currentStep) ft.internal_source = currentStep;

    try {
      localStorage.setItem("kq_first_touch", JSON.stringify(ft));
    } catch (_) {}
    try {
      sessionStorage.setItem("kq_signup_source", JSON.stringify({
        utm_source: ft.utm_source || "",
        utm_medium: ft.utm_medium || "",
        utm_campaign: ft.utm_campaign || "",
        referrer_host: ft.referrer_host || "",
        landing_path: ft.landing_path || "",
        internal_source: ft.internal_source || "",
        internal_steps: ft.internal_steps || [],
      }));
    } catch (_) {}
    return ft;
  }


  var vid = getVisitorId();
  var sid = getSessionId();
  var pvk = uid();
  var params = new URLSearchParams(location.search || "");
  try {
    var refParam = String(params.get("ref") || "").trim().toLowerCase();
    if (/^[a-z0-9]{6,16}$/.test(refParam)) {
      var have = "";
      try { have = localStorage.getItem("kq_ref") || ""; } catch (e) {}
      if (!have) {
        var cookieBits = String(document.cookie || "").split(";");
        for (var ci = 0; ci < cookieBits.length; ci++) {
          var bit = cookieBits[ci].trim();
          if (bit.indexOf("kq_ref=") === 0) have = decodeURIComponent(bit.slice(7));
        }
      }
      if (!have) {
        try { localStorage.setItem("kq_ref", refParam); } catch (e) {}
        try { document.cookie = "kq_ref=" + encodeURIComponent(refParam) + "; Path=/; Max-Age=7776000; SameSite=Lax"; } catch (e) {}
      }
    }
  } catch (e) {}

  var attribution = computeAttribution(p, params);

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

  window.kqTrack = function (eventName, label, meta) {
    if (!eventName) return;
    send(
      {
        type: "event",
        sid: sid,
        vid: vid,
        path: location.pathname || p,
        name: String(eventName).slice(0, 64),
        label: String(label || "").slice(0, 160),
        meta: meta && typeof meta === "object" ? meta : {},
      },
      true
    );
  };

  window.kqGetAttribution = function () {
    return attribution;
  };

  var tz = "";
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch (_) {}

  // Initial pageview (preserves first-touch external source; sends internal step separately)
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
      first_ref: attribution.referrer_host || "",
      first_utm_source: attribution.utm_source || "",
      first_utm_medium: attribution.utm_medium || "",
      first_utm_campaign: attribution.utm_campaign || "",
      utm_source: params.get("utm_source") || "",
      utm_medium: params.get("utm_medium") || "",
      utm_campaign: params.get("utm_campaign") || "",
      utm_content: params.get("utm_content") || "",
      utm_term: params.get("utm_term") || "",
      internal_source: attribution.internal_source || "",
      internal_steps: attribution.internal_steps || [],
      sw: window.screen ? window.screen.width : 0,
      sh: window.screen ? window.screen.height : 0,
      lang: navigator.language || "",
      tz: tz,
      wd: navigator.webdriver === true,
      ix: false,
    },
    false
  );

  // Active time + scroll depth tracking
  var interacted = false;
  function markInteracted() { interacted = true; }
  ["pointerdown", "keydown", "touchstart", "scroll"].forEach(function (name) {
    window.addEventListener(name, markInteracted, { passive: true, once: true });
  });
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
        wd: navigator.webdriver === true,
        ix: interacted || maxScroll > 0,
      },
      useBeacon
    );
  }

  // Early checkpoints so a visit shorter than the first interval still records
  // time on page if the closing beacon is dropped (common in mobile and in-app browsers).
  var checkpoints = [3000, 8000];
  for (var ci = 0; ci < checkpoints.length; ci++) {
    setTimeout(function () {
      if (document.visibilityState === "visible") flush("heartbeat", false);
    }, checkpoints[ci]);
  }
  var hbTimer = setInterval(function () {
    if (document.visibilityState === "visible") flush("heartbeat", false);
  }, 15000);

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

  document.addEventListener("freeze", function () {
    if (visibleSince) {
      activeMs += Date.now() - visibleSince;
      visibleSince = 0;
    }
    flush("leave", true);
  });

  document.addEventListener("resume", function () {
    if (!visibleSince && document.visibilityState === "visible") {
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
