(function () {
  "use strict";

  var currentRange = "7d";
  var autoTimer = null;

  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtInt(n) {
    return Number(n || 0).toLocaleString("en-US");
  }

  function fmtMoney(cents) {
    var val = Number(cents || 0) / 100;
    return "$" + val.toLocaleString("en-US", { minimumFractionDigits: val % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
  }

  function fmtDuration(sec) {
    var s = Math.max(0, Math.round(Number(sec || 0)));
    if (s < 60) return s + "s";
    var m = Math.floor(s / 60);
    var r = s % 60;
    if (m < 60) return m + "m " + (r < 10 ? "0" : "") + r + "s";
    var h = Math.floor(m / 60);
    return h + "h " + (m % 60) + "m";
  }

  function fmtTime(iso) {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Los_Angeles",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(iso));
    } catch (_) {
      return iso;
    }
  }

  function fmtBucketLabel(iso, unit) {
    try {
      var d = new Date(iso);
      if (unit === "hour") {
        return new Intl.DateTimeFormat("en-US", {
          timeZone: "America/Los_Angeles",
          hour: "numeric",
        }).format(d);
      }
      return new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Los_Angeles",
        month: "short",
        day: "numeric",
      }).format(d);
    } catch (_) {
      return "";
    }
  }

  function renderBars(el, items, opts) {
    opts = opts || {};
    if (!items || !items.length) {
      el.innerHTML = '<div class="empty-state">No data in this range yet.</div>';
      return;
    }
    var max = Math.max.apply(null, items.map(function (i) { return Number(i.value || 0); })) || 1;
    var fillClass = opts.fillClass || "";
    el.innerHTML =
      '<div class="bar-list">' +
      items
        .map(function (item) {
          var pct = Math.max(0, Math.min(100, Math.round((Number(item.value || 0) / max) * 100)));
          return (
            '<div class="bar-row">' +
            '<div class="bar-top">' +
            '<span class="bar-name">' + esc(item.name) + "</span>" +
            '<span class="bar-val">' + esc(item.display != null ? item.display : fmtInt(item.value)) + "</span>" +
            "</div>" +
            '<div class="bar-track"><div class="bar-fill ' + fillClass + '" style="width:' + pct + '%"></div></div>' +
            "</div>"
          );
        })
        .join("") +
      "</div>";
  }

  function renderTrendChart(el, trend, unit) {
    if (!trend || !trend.length) {
      el.innerHTML = '<div class="empty-state">No traffic data recorded in this range yet.</div>';
      return;
    }
    var W = 900;
    var H = 220;
    var padL = 42;
    var padR = 18;
    var padT = 16;
    var padB = 30;
    var innerW = W - padL - padR;
    var innerH = H - padT - padB;

    var maxY = 1;
    trend.forEach(function (pt) {
      if (pt.views > maxY) maxY = pt.views;
      if (pt.visitors > maxY) maxY = pt.visitors;
      if (pt.signups > maxY) maxY = pt.signups;
    });
    // Nice ceiling
    var ceilY = maxY <= 5 ? 5 : Math.ceil(maxY / 5) * 5;

    function xFor(idx) {
      if (trend.length === 1) return padL + innerW / 2;
      return padL + (idx / (trend.length - 1)) * innerW;
    }
    function yFor(val) {
      return padT + innerH - (Number(val || 0) / ceilY) * innerH;
    }

    function linePath(key) {
      return trend
        .map(function (pt, i) {
          return (i === 0 ? "M" : "L") + xFor(i).toFixed(1) + "," + yFor(pt[key]).toFixed(1);
        })
        .join(" ");
    }

    var gridLines = [0, 0.25, 0.5, 0.75, 1]
      .map(function (frac) {
        var val = Math.round(ceilY * frac);
        var y = yFor(val);
        return (
          '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="rgba(20,17,14,0.1)" stroke-dasharray="3,3" />' +
          '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#5A534A" font-family="JetBrains Mono, monospace">' + val + "</text>"
        );
      })
      .join("");

    var step = Math.max(1, Math.ceil(trend.length / 8));
    var xLabels = trend
      .map(function (pt, i) {
        if (i % step !== 0 && i !== trend.length - 1) return "";
        return (
          '<text x="' + xFor(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#5A534A" font-family="JetBrains Mono, monospace">' +
          esc(fmtBucketLabel(pt.bucket, unit)) +
          "</text>"
        );
      })
      .join("");

    var dotsViews = trend
      .map(function (pt, i) {
        return (
          '<circle cx="' + xFor(i).toFixed(1) + '" cy="' + yFor(pt.views).toFixed(1) + '" r="3" fill="#1F3A2E">' +
          "<title>" + esc(fmtBucketLabel(pt.bucket, unit)) + ": " + pt.views + " views, " + pt.visitors + " visitors, " + pt.signups + " signups</title></circle>"
        );
      })
      .join("");

    var areaPath =
      linePath("views") +
      " L" + xFor(trend.length - 1).toFixed(1) + "," + (padT + innerH).toFixed(1) +
      " L" + xFor(0).toFixed(1) + "," + (padT + innerH).toFixed(1) + " Z";

    el.innerHTML =
      '<svg class="chart-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" role="img" aria-label="Traffic trend chart">' +
      gridLines +
      '<path d="' + areaPath + '" fill="rgba(31,58,46,0.08)" />' +
      '<path d="' + linePath("views") + '" fill="none" stroke="#1F3A2E" stroke-width="2.2" />' +
      '<path d="' + linePath("visitors") + '" fill="none" stroke="#4F8A6B" stroke-width="2" />' +
      '<path d="' + linePath("signups") + '" fill="none" stroke="#B7791F" stroke-width="2" stroke-dasharray="4,3" />' +
      dotsViews +
      xLabels +
      "</svg>";
  }

  function renderDashboard(data) {
    var k = data.kpis;
    var e = data.engagement;
    var rev = data.revenue;
    var st = rev.stripe || {};
    var pr = data.product;

    $("live-count").textContent = fmtInt(k.liveVisitors);
    $("generated-at").textContent = "Updated " + fmtTime(data.generatedAt) + " PT";
    $("status-text").textContent = "Showing " + data.range.toUpperCase() + " data · All tables & live Stripe";
    $("export-csv-btn").setAttribute("href", "/api/owner/export.csv?range=" + encodeURIComponent(data.range));

    // 1. Top KPIs
    var kpis = [
      { label: "Live Visitors (5m)", value: fmtInt(k.liveVisitors), meta: "Active right now" },
      { label: "Total Views", value: fmtInt(k.totalViews), meta: fmtInt(e.totalSessions) + " sessions" },
      { label: "Unique Visitors", value: fmtInt(k.uniqueVisitors), meta: e.pagesPerSession + " pages / session" },
      { label: "Avg Time on Site", value: fmtDuration(k.avgTimeOnSiteSeconds), meta: "Avg scroll " + e.avgScrollPct + "%" },
      { label: "Total Signups", value: fmtInt(k.totalSignups), meta: "+" + fmtInt(k.signupsInRange) + " in range" },
      { label: "Active Paid Subscribers", value: fmtInt(k.activePaidSubscribers), meta: rev.dbMonthlyUsers + " mo · " + rev.dbYearlyUsers + " yr" },
      { label: "MRR / ARR", value: fmtMoney(k.mrrCents), meta: "ARR " + fmtMoney(k.arrCents) },
      { label: "Free Quotes Used", value: fmtInt(k.freeEstimatesThisMonth) + " mo", meta: fmtInt(k.freeEstimatesTotal) + " all time" },
    ];
    $("kpi-grid").innerHTML = kpis
      .map(function (c) {
        return (
          '<div class="kpi-card">' +
          '<div class="kpi-label">' + esc(c.label) + "</div>" +
          '<div class="kpi-value">' + esc(c.value) + "</div>" +
          '<div class="kpi-meta">' + esc(c.meta) + "</div>" +
          "</div>"
        );
      })
      .join("");

    var bots = data.likelyBots || {};
    var refs = data.referrals || {};
    if ($("quality-kpis")) {
      $("quality-kpis").innerHTML = [
        { label: "Likely bot sessions", value: fmtInt(bots.sessions || 0), meta: fmtInt(bots.visitors || 0) + " visitors, shown separately" },
        { label: "Webdriver sessions", value: fmtInt(bots.webdriverSessions || 0), meta: "navigator.webdriver" },
        { label: "800×600 desktop, no interaction", value: fmtInt(bots.defaultScreenSessions || 0), meta: "Short single-page sessions only" },
        { label: "Referral signups", value: fmtInt(refs.signups || 0), meta: "Excludes internal and test accounts" },
      ].map(function (c) {
        return '<div class="mini-kpi"><div class="kpi-label">' + esc(c.label) + '</div><div class="kpi-value">' + esc(c.value) + '</div><div class="kpi-meta">' + esc(c.meta) + "</div></div>";
      }).join("");
    }

    // 2. Trend chart
    $("trend-sub").textContent =
      (data.bucketUnit === "hour" ? "Hourly" : "Daily") + " pageviews, unique visitors, and signups";
    renderTrendChart($("trend-chart"), data.trend, data.bucketUnit);

    // 3. Funnel
    var maxFunnel = Math.max.apply(null, data.funnel.map(function (s) { return s.count; })) || 1;
    $("funnel-list").innerHTML = data.funnel
      .map(function (step, idx) {
        var pct = Math.max(0, Math.min(100, Math.round((step.count / maxFunnel) * 100)));
        var rateText = idx === 0 ? "" : " · " + step.rate + "% from prev";
        return (
          '<div class="bar-row">' +
          '<div class="bar-top">' +
          '<span class="bar-name">' + (idx + 1) + ". " + esc(step.label) + "</span>" +
          '<span class="bar-val">' + fmtInt(step.count) + rateText + "</span>" +
          "</div>" +
          '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
          "</div>"
        );
      })
      .join("");

    // 3b. Funnel by Original Source
    var fbsEl = $("funnel-by-source-table");
    if (fbsEl) {
      if (data.funnelBySource && data.funnelBySource.length) {
        fbsEl.innerHTML =
          "<table><thead><tr><th>Original Source</th><th class='num'>Gen Visits</th><th class='num'>Drafts</th><th class='num'>Gen Send</th><th class='num'>Signup Views</th><th class='num'>Signups</th><th class='num'>1st Est Sent</th><th class='num'>Upgrade Clicks</th><th class='num'>Paid</th></tr></thead><tbody>" +
          data.funnelBySource
            .map(function (row) {
              return (
                "<tr><td><strong>" + esc(row.source) + "</strong></td>" +
                '<td class="num">' + fmtInt(row.generatorVisits) + "</td>" +
                '<td class="num">' + fmtInt(row.generatorDraftsStarted) + "</td>" +
                '<td class="num">' + fmtInt(row.generatorSendClicks) + "</td>" +
                '<td class="num">' + fmtInt(row.signupPageViews) + "</td>" +
                '<td class="num">' + fmtInt(row.signups) + "</td>" +
                '<td class="num">' + fmtInt(row.firstEstimateSent) + "</td>" +
                '<td class="num">' + fmtInt(row.upgradeClicks) + "</td>" +
                '<td class="num">' + fmtInt(row.paid) + "</td></tr>"
              );
            })
            .join("") +
          "</tbody></table>";
      } else {
        fbsEl.innerHTML = '<div class="empty-state">No funnel activity recorded in this range yet.</div>';
      }
    }

    // Engagement panel
    var totalNR = e.newSessions + e.returningSessions;
    var newPct = totalNR > 0 ? Math.round((e.newSessions / totalNR) * 100) : 0;
    var retPct = totalNR > 0 ? 100 - newPct : 0;
    $("engagement-panel").innerHTML =
      '<div class="mini-kpi-grid">' +
      '<div class="mini-kpi"><div class="kpi-label">Bounce Rate</div><div class="kpi-value">' + e.bounceRate + "%</div></div>" +
      '<div class="mini-kpi"><div class="kpi-label">Pages / Session</div><div class="kpi-value">' + e.pagesPerSession + "</div></div>" +
      '<div class="mini-kpi"><div class="kpi-label">Avg Page Time</div><div class="kpi-value">' + fmtDuration(e.avgPageDurationSeconds) + "</div></div>" +
      '<div class="mini-kpi"><div class="kpi-label">Avg Scroll</div><div class="kpi-value">' + e.avgScrollPct + "%</div></div>" +
      "</div>" +
      '<div class="mt-16">' +
      '<h3 class="sub-title">New vs Returning Sessions</h3>' +
      '<div class="bar-list">' +
      '<div class="bar-row"><div class="bar-top"><span class="bar-name">New Visitors</span><span class="bar-val">' + fmtInt(e.newSessions) + " (" + newPct + '%)</span></div><div class="bar-track"><div class="bar-fill" style="width:' + newPct + '%"></div></div></div>' +
      '<div class="bar-row"><div class="bar-top"><span class="bar-name">Returning Visitors</span><span class="bar-val">' + fmtInt(e.returningSessions) + " (" + retPct + '%)</span></div><div class="bar-track"><div class="bar-fill bar-fill-alt" style="width:' + retPct + '%"></div></div></div>' +
      "</div></div>";

    // 4. Subscribers & Revenue
    $("stripe-status-sub").textContent = st.configured
      ? st.error
        ? "Live Stripe warning: " + st.error + " (showing DB counts)"
        : "Live Stripe connected (60s cache) + Postgres user plans"
      : "Showing Postgres user plans (Stripe key not configured)";

    $("revenue-kpis").innerHTML = [
      { label: "Monthly ($19) / Yearly ($149)", value: rev.dbMonthlyUsers + " / " + rev.dbYearlyUsers, meta: "Stripe active: " + fmtInt(st.activeSubscriptions) },
      { label: "MRR / ARR", value: fmtMoney(rev.mrrCents), meta: "ARR " + fmtMoney(rev.arrCents) },
      { label: "Checkouts (Done / Started)", value: fmtInt(st.checkoutsCompleted) + " / " + fmtInt(st.checkoutsStarted), meta: "Abandonment " + (st.abandonmentPct || 0) + "%" },
      { label: "Total Stripe Revenue", value: fmtMoney(st.totalRevenueCents), meta: fmtInt(rev.dbFreeUsers) + " free accounts" },
    ]
      .map(function (c) {
        return '<div class="mini-kpi"><div class="kpi-label">' + esc(c.label) + '</div><div class="kpi-value">' + esc(c.value) + '</div><div class="kpi-meta">' + esc(c.meta) + "</div></div>";
      })
      .join("");

    if (st.recentCheckouts && st.recentCheckouts.length) {
      $("stripe-checkouts-table").innerHTML =
        "<table><thead><tr><th>Email</th><th>Status</th><th class='num'>Amount</th><th>Created</th></tr></thead><tbody>" +
        st.recentCheckouts
          .map(function (c) {
            return (
              "<tr><td>" + esc(c.customerEmail || c.id.slice(0, 14)) + "</td>" +
              '<td><span class="pill ' + (c.status === "complete" ? "pill-paid" : "") + '">' + esc(c.status) + "</span></td>" +
              '<td class="num">' + fmtMoney(c.amountTotalCents) + "</td>" +
              "<td>" + esc(fmtTime(c.createdAt)) + "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table>";
    } else {
      $("stripe-checkouts-table").innerHTML = '<div class="empty-state">No Stripe checkouts yet.</div>';
    }

    if (st.recentSubscriptions && st.recentSubscriptions.length) {
      $("stripe-subs-table").innerHTML =
        "<table><thead><tr><th>Plan</th><th>Status</th><th class='num'>Amount</th><th>Renews</th></tr></thead><tbody>" +
        st.recentSubscriptions
          .map(function (s) {
            return (
              '<tr><td><span class="pill pill-paid">' + esc(s.plan) + "</span></td>" +
              "<td>" + esc(s.status) + "</td>" +
              '<td class="num">' + fmtMoney(s.amountCents) + "</td>" +
              "<td>" + esc(fmtTime(s.currentPeriodEnd)) + "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table>";
    } else {
      $("stripe-subs-table").innerHTML = '<div class="empty-state">No active Stripe subscriptions yet.</div>';
    }

    // 5. Free Quote Uses & Product Usage
    $("product-kpis").innerHTML = [
      { label: "Total Estimates", value: fmtInt(pr.totalEstimates), meta: "+" + fmtInt(pr.estimatesInRange) + " in range" },
      { label: "Quoted / Approved $", value: fmtMoney(pr.totalQuotedCents), meta: "Approved " + fmtMoney(pr.totalApprovedCents) },
      { label: "Invoices (Paid / Unpaid)", value: fmtInt(pr.invoices.paid) + " / " + fmtInt(pr.invoices.unpaid), meta: "Unpaid " + fmtMoney(pr.invoices.unpaidCents) + " · Paid " + fmtMoney(pr.invoices.paidCents) },
      { label: "Reminders & Saved Prices", value: fmtInt(pr.invoices.remindersSent) + " rem", meta: fmtInt(pr.savedPricesCount) + " saved prices · " + fmtInt(pr.demoRequestsCount) + " inquiries" },
    ]
      .map(function (c) {
        return '<div class="mini-kpi"><div class="kpi-label">' + esc(c.label) + '</div><div class="kpi-value">' + esc(c.value) + '</div><div class="kpi-meta">' + esc(c.meta) + "</div></div>";
      })
      .join("");

    var fb = pr.freeTierBuckets;
    renderBars($("free-buckets"), [
      { name: "0 / 5 used", value: fb.zero },
      { name: "1–2 / 5 used", value: fb.oneToTwo },
      { name: "3–4 / 5 used", value: fb.threeToFour },
      { name: "5 / 5 (Limit Hit)", value: fb.limitHit },
    ], { fillClass: "bar-fill-amber" });

    renderBars(
      $("estimates-status"),
      pr.estimatesByStatus.map(function (r) {
        return { name: r.status, value: r.count, display: fmtInt(r.count) + " (" + fmtMoney(r.totalCents) + ")" };
      })
    );

    renderBars(
      $("send-channels"),
      pr.sendChannels.map(function (r) {
        return { name: r.channel, value: r.count };
      }),
      { fillClass: "bar-fill-alt" }
    );

    // 6. Traffic Sources & Acquisition
    renderBars(
      $("channels-bars"),
      data.acquisition.channels.map(function (c) {
        return { name: c.channel, value: c.sessions, display: fmtInt(c.sessions) + " sess · " + fmtInt(c.visitors) + " vis" };
      })
    );

    if (data.acquisition.topReferrers.length) {
      $("referrers-table").innerHTML =
        "<table><thead><tr><th>Domain</th><th class='num'>Sessions</th><th class='num'>Visitors</th></tr></thead><tbody>" +
        data.acquisition.topReferrers
          .map(function (r) {
            return '<tr><td class="path-cell">' + esc(r.domain) + '</td><td class="num">' + fmtInt(r.sessions) + '</td><td class="num">' + fmtInt(r.visitors) + "</td></tr>";
          })
          .join("") +
        "</tbody></table>";
    } else {
      $("referrers-table").innerHTML = '<div class="empty-state">No external referrer domains yet.</div>';
    }

    if (data.acquisition.utms.length) {
      $("utm-table").innerHTML =
        "<table><thead><tr><th>utm_source</th><th>utm_medium</th><th>utm_campaign</th><th class='num'>Sessions</th><th class='num'>Visitors</th></tr></thead><tbody>" +
        data.acquisition.utms
          .map(function (u) {
            return (
              "<tr><td>" + esc(u.source) + "</td><td>" + esc(u.medium) + "</td><td>" + esc(u.campaign) +
              '</td><td class="num">' + fmtInt(u.sessions) + '</td><td class="num">' + fmtInt(u.visitors) + "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table>";
    } else {
      $("utm-table").innerHTML = '<div class="empty-state">No UTM parameters recorded in this range yet.</div>';
    }

    // 7. Pages Visited
    if (data.pages.top.length) {
      $("top-pages-table").innerHTML =
        "<table><thead><tr><th>Page</th><th class='num'>Views</th><th class='num'>Unique</th><th class='num'>Avg Time</th><th class='num'>Scroll</th><th class='num'>Entries</th><th class='num'>Exits</th></tr></thead><tbody>" +
        data.pages.top
          .map(function (p) {
            return (
              '<tr><td class="path-cell">' + esc(p.path) + "</td>" +
              '<td class="num">' + fmtInt(p.views) + "</td>" +
              '<td class="num">' + fmtInt(p.visitors) + "</td>" +
              '<td class="num">' + fmtDuration(p.avgDuration) + "</td>" +
              '<td class="num">' + p.avgScroll + "%</td>" +
              '<td class="num">' + fmtInt(p.entries) + "</td>" +
              '<td class="num">' + fmtInt(p.exits) + "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table>";
    } else {
      $("top-pages-table").innerHTML = '<div class="empty-state">No pageviews recorded in this range yet.</div>';
    }

    $("landing-pages-table").innerHTML = data.pages.landing.length
      ? "<table><thead><tr><th>Entry Path</th><th class='num'>Entries</th></tr></thead><tbody>" +
        data.pages.landing.map(function (r) { return '<tr><td class="path-cell">' + esc(r.path) + '</td><td class="num">' + fmtInt(r.entries) + "</td></tr>"; }).join("") +
        "</tbody></table>"
      : '<div class="empty-state">No landing pages yet.</div>';

    $("exit-pages-table").innerHTML = data.pages.exit.length
      ? "<table><thead><tr><th>Exit Path</th><th class='num'>Exits</th></tr></thead><tbody>" +
        data.pages.exit.map(function (r) { return '<tr><td class="path-cell">' + esc(r.path) + '</td><td class="num">' + fmtInt(r.exits) + "</td></tr>"; }).join("") +
        "</tbody></table>"
      : '<div class="empty-state">No exit pages yet.</div>';

    // 8. Users Table
    if (data.users.length) {
      $("users-table").innerHTML =
        "<table><thead><tr><th>Business</th><th>Email</th><th>Plan</th><th class='num'>Est (Mo / Total)</th><th class='num'>Invoices</th><th>Original Source</th><th>Last Active</th><th>Signed Up</th></tr></thead><tbody>" +
        data.users
          .map(function (u) {
            var paid = u.plan === "monthly" || u.plan === "yearly";
            var src = u.utmSource
              ? u.utmSource + (u.utmMedium ? " / " + u.utmMedium : "")
              : u.referrerHost || "Direct";
            if (u.internalSource) src += " (" + u.internalSource + ")";
            var badges =
              (u.isInternal ? ' <span class="pill">Internal</span>' : "") +
              (u.isTest ? ' <span class="pill">Test</span>' : "");
            return (
              "<tr><td><strong>" + esc(u.businessName) + "</strong></td>" +
              '<td class="mono">' + esc(u.email) + badges + "</td>" +
              '<td><span class="pill ' + (paid ? "pill-paid" : "") + '">' + esc(u.plan) + "</span></td>" +
              '<td class="num">' + fmtInt(u.estimatesThisMonth) + " / " + fmtInt(u.estimatesTotal) + "</td>" +
              '<td class="num">' + fmtInt(u.invoicesTotal) + "</td>" +
              "<td>" + esc(src) + "</td>" +
              "<td>" + esc(fmtTime(u.lastActive)) + "</td>" +
              "<td>" + esc(fmtTime(u.createdAt)) + "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table>";
    } else {
      $("users-table").innerHTML = '<div class="empty-state">No registered users yet.</div>';
    }

    // 9. Audience Tech & Geo
    var mapAud = function (arr) { return (arr || []).map(function (x) { return { name: x.name, value: x.count }; }); };
    renderBars($("aud-devices"), mapAud(data.audience.devices));
    renderBars($("aud-browsers"), mapAud(data.audience.browsers), { fillClass: "bar-fill-alt" });
    renderBars($("aud-os"), mapAud(data.audience.os));
    renderBars($("aud-screens"), mapAud(data.audience.screens), { fillClass: "bar-fill-alt" });
    renderBars($("aud-countries"), mapAud(data.audience.countries));
    renderBars($("aud-timezones"), mapAud(data.audience.timezones), { fillClass: "bar-fill-alt" });

    // 10. Live Activity Stream
    if (data.activity.length) {
      $("activity-table").innerHTML =
        "<table><thead><tr><th>Time (PT)</th><th>Type</th><th>Path</th><th>Source / Event</th><th>Detail</th></tr></thead><tbody>" +
        data.activity
          .map(function (a) {
            var isEv = a.kind === "event";
            var detail = isEv
              ? esc(a.label || "—")
              : fmtDuration(a.durationSeconds) + " · " + a.maxScrollPct + "% scroll";
            return (
              '<td class="mono">' + esc(fmtTime(a.createdAt)) + "</td>" +
              '<td><span class="pill ' + (isEv ? "pill-event" : "pill-pv") + '">' + esc(a.kind) + "</span></td>" +
              '<td class="path-cell">' + esc(a.path) + "</td>" +
              "<td>" + esc(a.source) + "</td>" +
              "<td>" + detail + "</td>"
            );
          })
          .map(function (row) { return "<tr>" + row + "</tr>"; })
          .join("") +
        "</tbody></table>";
    } else {
      $("activity-table").innerHTML = '<div class="empty-state">No recent activity yet.</div>';
    }
  }

  function loadData() {
    var errBanner = $("error-banner");
    errBanner.hidden = true;
    $("status-text").textContent = "Refreshing…";
    fetch("/api/owner/overview?range=" + encodeURIComponent(currentRange), {
      credentials: "same-origin",
      headers: { accept: "application/json" },
    })
      .then(function (res) {
        if (res.status === 401) {
          location.href = "/owner/login";
          return null;
        }
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (data) renderDashboard(data);
      })
      .catch(function (err) {
        errBanner.textContent = "Failed to load analytics: " + (err && err.message ? err.message : "unknown error");
        errBanner.hidden = false;
        $("status-text").textContent = "Load failed";
      });
  }

  document.querySelectorAll(".range-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".range-btn").forEach(function (b) { b.classList.remove("is-active"); });
      btn.classList.add("is-active");
      currentRange = btn.getAttribute("data-range") || "7d";
      loadData();
    });
  });

  $("refresh-btn").addEventListener("click", loadData);

  $("auto-refresh-toggle").addEventListener("change", function (e) {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    if (e.target.checked) {
      autoTimer = setInterval(loadData, 30000);
    }
  });

  loadData();
})();
