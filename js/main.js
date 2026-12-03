// Happy Max Handyman — UI behaviors + config-driven rendering.
// Sticky-header shadow, mobile menu, scroll reveals, open-now pill,
// pricing render, sticky mobile dock, analytics loader, footer year.

(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const CONFIG = window.HAPPY_MAX_CONFIG || {};

  /* ---------------------------- analytics ---------------------------- */
  // Trackers load only when an ID is configured. HMTrack is safe to call
  // regardless — it forwards to gtag when present, otherwise no-ops.

  const A = CONFIG.analytics || {};

  // One gtag.js loader serves both GA4 (G-…) and Google Ads (AW-…) tags.
  const GTAG_ID = A.ga4Id || A.adsId;
  if (GTAG_ID) {
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GTAG_ID);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    if (A.ga4Id) window.gtag("config", A.ga4Id);
    if (A.adsId) window.gtag("config", A.adsId);
  }

  if (A.metaPixelId) {
    /* Meta pixel bootstrap */
    (function (f, b, e, v) {
      if (f.fbq) return;
      const n = (f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      });
      if (!f._fbq) f._fbq = n;
      n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
      const t = b.createElement(e); t.async = true; t.src = v;
      const s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", A.metaPixelId);
    window.fbq("track", "PageView");
  }

  window.HMTrack = function (name, params) {
    try {
      if (typeof window.gtag !== "function") return;
      window.gtag("event", name, params || {});
      // Google Ads conversions fire only when a label is configured
      // (created in Ads → Цели → Конверсии → «код события»).
      if (A.adsId && name === "generate_lead" && A.adsLeadLabel) {
        window.gtag("event", "conversion", { send_to: A.adsId + "/" + A.adsLeadLabel });
      }
      if (A.adsId && name === "call_click" && A.adsCallLabel) {
        window.gtag("event", "conversion", { send_to: A.adsId + "/" + A.adsCallLabel });
      }
    } catch (_) {}
  };

  // Delegate clicks on anything carrying data-track (tel/sms/mailto/CTAs).
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-track]");
    if (!el) return;
    window.HMTrack(el.dataset.track, {
      placement: el.dataset.placement || "",
      service: el.dataset.service || ""
    });
  });

  /* ---------------------------- footer year ---------------------------- */
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ------------------------- header scrolled ------------------------- */
  const header = $("#siteHeader");
  if (header) {
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* --------------------------- mobile menu --------------------------- */
  const toggle = $("#menuToggle");
  const menu = $("#mobileMenu");
  const setMenu = (open) => {
    if (!toggle || !menu) return;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.hidden = !open;
    document.body.style.overflow = open ? "hidden" : "";
  };
  if (toggle && menu) {
    toggle.addEventListener("click", () => {
      const opening = toggle.getAttribute("aria-expanded") !== "true";
      setMenu(opening);
      if (opening) {
        const first = menu.querySelector("a, button");
        if (first) first.focus();
      } else {
        toggle.focus();
      }
    });
    $$("a", menu).forEach((a) => a.addEventListener("click", () => setMenu(false)));
    document.addEventListener("keydown", (e) => {
      if (toggle.getAttribute("aria-expanded") !== "true") return;
      if (e.key === "Escape") {
        setMenu(false);
        toggle.focus();
        return;
      }
      // Keep Tab inside the open overlay — the page behind it is covered,
      // so tabbing onto it would strand keyboard and screen-reader users.
      if (e.key !== "Tab") return;
      const stops = [toggle].concat($$("a, button", menu))
        .filter((el) => el.offsetParent !== null || el === toggle);
      if (!stops.length) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
    const mq = window.matchMedia("(min-width: 980px)");
    const onMq = (e) => { if (e.matches) setMenu(false); };
    // Safari/iOS <=13: MediaQueryList has addListener but not addEventListener
    if (typeof mq.addEventListener === "function") mq.addEventListener("change", onMq);
    else if (typeof mq.addListener === "function") mq.addListener(onMq);
  }

  /* -------------------------- scroll reveal -------------------------- */
  const revealEls = $$(".reveal");
  if (revealEls.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.06 }
    );
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("in-view"));
  }

  /* -------------------- anchor offset under header -------------------- */
  const HEADER_H = 80;
  $$("section[id], article[id]").forEach((sec) => {
    sec.style.scrollMarginTop = HEADER_H + "px";
  });

  /* --------------------------- open-now pill --------------------------- */
  const pill = $("#openPill");
  const pillText = $("#openPillText");
  const hoursApi = window.HappyMaxHours;
  if (pill && pillText && hoursApi) {
    const openHour = hoursApi.fmtHour((CONFIG.hours || {}).open || 8);
    const renderPill = () => {
      const open = hoursApi.isOpenNow();
      pill.classList.toggle("is-closed", !open);
      pillText.textContent = open
        ? `Open now · Max typically replies within ${CONFIG.responseMinutes || 60} minutes`
        : `Closed now — request tonight and you're first in line at ${openHour}.`;
      pill.hidden = false;
    };
    renderPill();
    window.setInterval(renderPill, 5 * 60 * 1000);
  }

  /* ----------------------- guarantee months sync ----------------------- */
  const months = CONFIG.guaranteeMonths || 12;
  $$("[data-guarantee-months]").forEach((el) => { el.textContent = months; });
  const gHead = $("#guaranteeHeadline");
  if (gHead && months !== 12) {
    gHead.textContent = `Guaranteed for ${months} months. In writing.`;
  }
  const payLine = $("#payAfterLine");
  if (payLine && CONFIG.payAfterCompletion) payLine.hidden = false;

  /* ----------------------- legal / licensing ----------------------- */
  // Hawaii HRS §444-9.2 cuts both ways: advertising as a contractor
  // without a license is a misdemeanour, and a licensee who advertises
  // MUST publish the number. Both directions are driven from config so
  // the claim on the page can never drift from reality.

  const LICENSE = CONFIG.contractorLicense || null;
  if (LICENSE) {
    // Licensed now — surface the number everywhere the exemption note sits.
    $$("[data-job-limit]").forEach((el) => { el.textContent = ""; });
    $$("#scopeNote, .footer-legal").forEach((el) => {
      el.innerHTML = `Happy Max Handyman Service LLC · Hawaii contractor license <strong>${LICENSE}</strong>.`;
    });
  } else {
    const limit = CONFIG.handymanJobLimit || 1500;
    const cur = (CONFIG.pricing || {}).currency || "$";
    $$("[data-job-limit]").forEach((el) => {
      el.textContent = cur + limit.toLocaleString("en-US");
    });
  }

  // "Insured" is a factual claim about a policy that can lapse — one
  // flag in config removes every instance of it at once.
  if (CONFIG.insured === false) {
    $$("[data-insured-chip], [data-insured-line], [data-insured-badge], [data-insured-faq]")
      .forEach((el) => { el.hidden = true; });
    $$("[data-insured-label]").forEach((el) => {
      const strip = el.textContent.replace(/insured\s*/i, "").trim();
      el.textContent = strip || "Locally Owned";
    });
  }

  /* ------------------- JSON-LD drift guard (dev only) ------------------- */
  // Structured data stays static in index.html — that's what crawlers read
  // most reliably — but it repeats values that live in config.js. This
  // warns in the console the moment the two disagree, so a config edit
  // can't silently leave Google serving stale facts.
  (function checkStructuredData() {
    const block = document.querySelector('script[type="application/ld+json"]');
    if (!block) return;
    let data;
    try { data = JSON.parse(block.textContent); } catch (_) {
      console.warn("[HappyMax] business JSON-LD is not valid JSON — Google will ignore it.");
      return;
    }
    const tel = (CONFIG.contactPhone || "").replace(/\D/g, "");
    const ldTel = (data.telephone || "").replace(/\D/g, "");
    if (tel && ldTel && tel !== ldTel) {
      console.warn(`[HappyMax] JSON-LD telephone (${data.telephone}) ≠ config.contactPhone (${CONFIG.contactPhone}). Update index.html.`);
    }
    const spec = (data.openingHoursSpecification || [])[0] || {};
    const openH = parseInt(String(spec.opens || "").split(":")[0], 10);
    const closeH = parseInt(String(spec.closes || "").split(":")[0], 10);
    const H = CONFIG.hours || {};
    if (!isNaN(openH) && (openH !== H.open || closeH !== H.close)) {
      console.warn(`[HappyMax] JSON-LD hours (${spec.opens}–${spec.closes}) ≠ config.hours (${H.open}–${H.close}). Update index.html.`);
    }
    const faq = document.querySelectorAll('script[type="application/ld+json"]')[1];
    if (faq && CONFIG.guaranteeMonths &&
        faq.textContent.indexOf(CONFIG.guaranteeMonths + "-month") === -1) {
      console.warn(`[HappyMax] FAQ JSON-LD does not mention a ${CONFIG.guaranteeMonths}-month guarantee. Update index.html.`);
    }
  })();

  /* ----------------------- pricing (config-driven) ----------------------- */
  const P = CONFIG.pricing || {};
  const CUR = P.currency || "$";
  // number → "$120" ("+$30" for addon-* keys); string → as-is;
  // [low, high] → "typically $low–$high"; [low, null] → "from $low"
  const fmt = (v, key) => {
    if (v == null) return "";
    if (typeof v === "string") return v;
    if (typeof v === "number") {
      return (key && key.indexOf("addon-") === 0 ? "+" : "") + CUR + v;
    }
    if (!Array.isArray(v) || v[0] == null) return "";
    return v[1] != null ? `typically ${CUR}${v[0]}–${CUR}${v[1]}` : `from ${CUR}${v[0]}`;
  };
  const baseNum = (v) =>
    typeof v === "number" ? v : (Array.isArray(v) && typeof v[0] === "number" ? v[0] : null);

  // Price chips on the "what's included" cards. Add-ons read "+$30"
  // because they sit on top of the mounting price, not instead of it —
  // "from $30" on the concrete card would read as the whole job.
  // A string value ("Free selection & pick-up") is shown as-is, and an
  // optional data-price-note is appended: "+$150 · materials included".
  $$("[data-price-chip]").forEach((chip) => {
    const key = chip.dataset.priceChip;
    const v = P[key];
    const n = baseNum(v);
    let text = "";
    if (n != null) text = key.indexOf("addon-") === 0 ? `+${CUR}${n}` : `from ${CUR}${n}`;
    else if (typeof v === "string" && v) text = v;
    if (text) {
      if (chip.dataset.priceNote) text += ` · ${chip.dataset.priceNote}`;
      chip.textContent = text;
      chip.hidden = false;
    }
  });

  // typical-pricing section
  const PRICING_ROWS = [
    // Owner, 03.12.2026: one row — same $150 for any TV up to 65″.
    ["tv-56-65", "TV mounting — up to 65″"],
    ["tv-66-85", "TV mounting — 66″–85″"],
    ["tv-86plus", "TV mounting — 86″ and up"],
    ["addon-concrete", "Add-on: concrete or brick wall"],
    ["addon-wire-hiding", "Add-on: cables hidden — materials included"],
    ["addon-mount-pickup", "Mount: we choose it & bring it (you pay only for the mount)"],
    ["addon-soundbar", "Add-on: sound bar & accessories"]
  ];
  const pricingSection = $("#pricing");
  const pricingRows = $("#pricingRows");
  if (pricingSection && pricingRows) {
    const rows = PRICING_ROWS
      .map(([key, label]) => ({ label, value: fmt(P[key], key) }))
      .filter((r) => r.value);
    // Drive fee by ZIP (config.travel). Honolulu itself is included.
    const zones = (CONFIG.travel || {}).zones || [];
    if (zones.length) {
      rows.push({ label: "Drive: Honolulu, Pearl City, Aiea, Hawaii Kai", value: "included" });
      zones.forEach(([fee, places]) => {
        if (typeof fee === "number") rows.push({ label: `Drive: ${places}`, value: `+${CUR}${fee}` });
      });
    }
    if (rows.length) {
      pricingRows.innerHTML = rows
        .map((r) =>
          `<div class="pricing-row"><span class="p-label">${r.label}</span><span class="p-value">${r.value}</span></div>`)
        .join("");
      pricingSection.hidden = false;
      // pricing_view — once, when the strip scrolls into view
      if ("IntersectionObserver" in window) {
        const pio = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              window.HMTrack("pricing_view", {});
              pio.disconnect();
            }
          });
        }, { threshold: 0.3 });
        pio.observe(pricingSection);
      }
    }
  }

  // TV vignette screen line + FAQ price prefix
  const tvFrom = baseNum(P["tv-upto-55"]);
  const tvLine = $("#tvScreenLine");
  if (tvLine && tvFrom != null) {
    tvLine.textContent = `TV mounting from ${CUR}${tvFrom} · Same-day on Oahu`;
  }
  const faqPrefix = $("#faqPricePrefix");
  if (faqPrefix && tvFrom != null) {
    faqPrefix.textContent = `Most standard installs start at ${CUR}${tvFrom}. `;
    faqPrefix.hidden = false;
  }

  /* --------------------- Google profile links --------------------- */
  const G = CONFIG.google || {};
  const linkWrap = $("#googleLinks");
  const profileLink = $("#googleProfileLink");
  const reviewLink = $("#googleReviewLink");
  if (linkWrap && (G.profileUrl || G.reviewUrl)) {
    linkWrap.hidden = false;
    if (profileLink && G.profileUrl) { profileLink.href = G.profileUrl; profileLink.hidden = false; }
    if (reviewLink && G.reviewUrl) { reviewLink.href = G.reviewUrl; reviewLink.hidden = false; }
  }

  /* ------------------- real-rating chip (config-gated) ------------------- */
  const R = CONFIG.reviews || {};
  const trustRow = $("#trustRow");
  if (trustRow && R.rating != null && R.count != null) {
    const li = document.createElement("li");
    li.textContent = `Rated ★ ${R.rating} on Google (${R.count} reviews)`;
    trustRow.insertBefore(li, trustRow.children[2] || null);
  }

  /* ------------------------- sticky mobile dock ------------------------- */
  const dock = $("#stickyDock");
  const heroCtas = $(".hero-ctas");
  const contactSection = $("#contact");
  if (dock) {
    dock.hidden = false; // CSS keeps it translated off-screen until .dock-visible
    document.body.classList.add("has-dock");

    let pastHero = false;
    let overContact = false;
    const sync = () => {
      dock.classList.toggle("dock-visible", pastHero && !overContact);
    };

    if ("IntersectionObserver" in window && heroCtas) {
      const hio = new IntersectionObserver((entries) => {
        entries.forEach((entry) => { pastHero = !entry.isIntersecting; });
        sync();
      }, { threshold: 0 });
      hio.observe(heroCtas);
    } else {
      pastHero = true;
      sync();
    }

    if ("IntersectionObserver" in window && contactSection) {
      const cio = new IntersectionObserver((entries) => {
        entries.forEach((entry) => { overContact = entry.isIntersecting; });
        sync();
      }, { threshold: 0.12 });
      cio.observe(contactSection);
    }
  }
})();
