/* ------------------------------------------------------------
   Ty Watson — single-page interactions
   · tab navigation (swap middle panel, no page change)
   · cursor-following help text on [data-help] elements
   · legal modal
   ------------------------------------------------------------ */
(function () {
  "use strict";

  var DEFAULT_TAB = "teaching";

  /* ---------------- Tabs ---------------- */
  function panels() {
    return Array.prototype.slice.call(document.querySelectorAll(".c-panel"));
  }

  function activate(name) {
    var found = false;
    panels().forEach(function (panel) {
      var match = panel.id === "panel-" + name;
      panel.hidden = !match;
      if (match) found = true;
    });

    if (!found) {
      name = DEFAULT_TAB;
      panels().forEach(function (panel) {
        panel.hidden = panel.id !== "panel-" + name;
      });
    }

    var activeLabel = "";
    document.querySelectorAll("button[data-tab]").forEach(function (btn) {
      var active = btn.getAttribute("data-tab") === name;
      btn.classList.toggle("is-active", active);
      if (active) activeLabel = btn.textContent;
    });

    // sync the mobile collapsed bar label and close the dropdown
    var current = document.querySelector(".c-tabs__current");
    if (current && activeLabel) current.textContent = activeLabel;
    closeTabs();

    // The seasonal series tab always opens on the detail view; size the slider
    // now that the panel is visible.
    if (name === "seasonal-series") {
      var vp = document.getElementById("series-viewport");
      if (vp) {
        vp.classList.remove("is-archive");
        requestAnimationFrame(seriesSetHeight);
      }
    }

    if (history.replaceState) history.replaceState(null, "", "#" + name);
  }

  /* ---------------- Series detail ⇄ archive slider ---------------- */
  function seriesSetHeight() {
    var vp = document.getElementById("series-viewport");
    if (!vp || vp.offsetParent === null) return; // skip when panel hidden
    var archive = vp.classList.contains("is-archive");
    var view = vp.querySelector(archive ? ".c-series-view--archive" : ".c-series-view--detail");
    if (view) vp.style.height = view.offsetHeight + "px";
  }

  function seriesShow(archive) {
    var vp = document.getElementById("series-viewport");
    if (!vp) return;
    vp.classList.toggle("is-archive", archive);
    seriesSetHeight();
  }

  function initSeries() {
    var vp = document.getElementById("series-viewport");
    if (!vp) return;
    vp.querySelectorAll("[data-series-open]").forEach(function (b) {
      b.addEventListener("click", function () { seriesShow(true); });
    });
    vp.querySelectorAll("[data-series-close]").forEach(function (b) {
      b.addEventListener("click", function () {
        seriesShow(false);
        // the Back at the foot of the archive is far down the page, so
        // return to the top of the series as well
        var top = vp.getBoundingClientRect().top;
        if (top < 0) vp.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
    window.addEventListener("resize", seriesSetHeight);

    // "Registration open" at the top glides down to the four season boxes
    // (handled here so the #seasons link doesn't trip the tab routing)
    vp.querySelectorAll("[data-seasons-jump]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.preventDefault();
        var target = document.getElementById("seasons");
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  /* ---------------- Testimonials row (sideways scroll) ---------------- */
  function initQuotes() {
    var track = document.querySelector(".c-quotes__track");
    if (!track) return;
    var frame = track.parentNode;
    var prev = document.querySelector("[data-quotes-prev]");
    var next = document.querySelector("[data-quotes-next]");

    // Fades and arrows only show on the side that has more to see.
    function update() {
      var max = track.scrollWidth - track.clientWidth - 2;
      var atStart = track.scrollLeft <= 2;
      var atEnd = track.scrollLeft >= max;
      frame.classList.toggle("can-prev", !atStart);
      frame.classList.toggle("can-next", !atEnd);
      if (prev) prev.disabled = atStart;
      if (next) next.disabled = atEnd;
    }

    function step(dir) {
      var q = track.querySelector(".c-quote");
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      track.scrollBy({ left: dir * (q ? q.offsetWidth + gap : track.clientWidth), behavior: "smooth" });
    }

    if (prev) prev.addEventListener("click", function () { step(-1); });
    if (next) next.addEventListener("click", function () { step(1); });
    track.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    // the seasonal tab may be hidden on load, so re-check when it's opened
    document.querySelectorAll('button[data-tab="seasonal-series"]').forEach(function (b) {
      b.addEventListener("click", function () { requestAnimationFrame(update); });
    });
    if (document.fonts) document.fonts.ready.then(update);
    update();
  }

  /* ---------------- Seasonal Series wall ---------------- */
  // The full page sits behind "is-locked" until it's published. Ty can see
  // it with /?series=full. While locked, the season tick boxes are taken out
  // so the form sends name, email and message only.
  function initSeriesLock() {
    var page = document.querySelector(".c-summer.is-locked");
    if (!page) return;
    if (/(^|&)series=full(&|$)/.test(location.search.slice(1))) {
      page.classList.remove("is-locked");
      return;
    }
    var seasons = page.querySelector(".c-reg-seasons");
    if (seasons) seasons.remove();
  }

  /* ---------------- Inline registration form ---------------- */
  function initRegForm() {
    var reg = document.getElementById("reg");
    var form = document.getElementById("reg-form");
    if (!reg) return;

    // Between seasons there's no form, only a pre-register email link, but an
    // outside ?register=1 link should still land on the seasonal tab.
    if (!form) {
      if (/(^|&)register=1(&|$)/.test(location.search.slice(1))) {
        var tab = reg.closest(".c-panel");
        if (tab) activate(tab.id.replace(/^panel-/, ""));
      }
      return;
    }

    // Open the form from anywhere on the site (Teaching tab, the season
    // boxes, the archive). data-reg-open="spring" pre-ticks that season,
    // "all" ticks all four, and an empty value leaves the ticks alone.
    function openReg(season) {
      var panel = reg.closest(".c-panel");
      if (panel && panel.hidden) activate(panel.id.replace(/^panel-/, ""));
      seriesShow(false);
      if (season) {
        form.querySelectorAll("input[data-season]").forEach(function (box) {
          if (season === "all" || box.getAttribute("data-season") === season) box.checked = true;
        });
      }
      reg.classList.add("is-open");
      seriesSetHeight();                   // grow the slider to fit the form
      form.scrollIntoView({ behavior: "smooth", block: "center" });
      var first = form.querySelector("input[name='name']");
      if (first) setTimeout(function () { first.focus(); }, 350);
    }

    document.querySelectorAll("[data-reg-open]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        e.preventDefault();
        openReg(el.getAttribute("data-reg-open"));
      });
    });

    // An outside link (the Substack button, a newsletter) can land straight on
    // the open form: tywatsonyoga.com/?register=1
    // The seasonal tab is derived from the panel the form sits in, so this
    // keeps working when the season is renamed.
    if (/(^|&)register=1(&|$)/.test(location.search.slice(1))) {
      var panel = reg.closest(".c-panel");
      if (panel) activate(panel.id.replace(/^panel-/, ""));
      reg.classList.add("is-open");

      // The display fonts land after first paint and reflow the page, which
      // throws away any scroll done before then. So re-measure and re-scroll
      // at each point the layout can still change. Jump rather than smooth
      // scroll: this is a landing, not a click. No autofocus either, since on
      // a phone the keyboard would shove the form straight back off screen.
      var settle = function () {
        seriesSetHeight();
        form.scrollIntoView({ block: "center" });
      };
      requestAnimationFrame(settle);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
      window.addEventListener("load", settle);
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var honey = form.querySelector("[name='_honey']");
      if (honey && honey.value) return;    // silently drop bots
      var seasonsErr = document.getElementById("reg-seasons-error");
      var boxes = form.querySelectorAll("input[data-season]");
      if (boxes.length && !form.querySelector("input[data-season]:checked")) {
        if (seasonsErr) seasonsErr.hidden = false;
        seriesSetHeight();
        return;
      }
      if (seasonsErr) seasonsErr.hidden = true;
      var btn = form.querySelector("button[type='submit']");
      var err = document.getElementById("reg-error");
      if (err) err.hidden = true;
      if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }

      fetch(form.getAttribute("action"), {
        method: "POST",
        headers: { "Accept": "application/json" },
        body: new FormData(form)
      })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data && (data.success === "true" || data.success === true)) {
            // say which seasons they chose, then bring the confirmation into view
            var picked = [];
            form.querySelectorAll("input[data-season]:checked").forEach(function (box) {
              picked.push(box.getAttribute("name"));
            });
            var seasonsLine = document.getElementById("reg-done-seasons");
            if (seasonsLine && picked.length) {
              seasonsLine.textContent = picked.join(" · ");
              seasonsLine.hidden = false;
            }
            reg.classList.add("is-done");
            seriesSetHeight();
            var done = document.getElementById("reg-done");
            if (done) {
              done.scrollIntoView({ behavior: "smooth", block: "center" });
              try { done.focus({ preventScroll: true }); } catch (e) {}
            }
          } else {
            throw new Error("not confirmed");
          }
        })
        .catch(function () {
          if (btn) { btn.disabled = false; btn.textContent = "Send"; }
          if (err) err.hidden = false;
        });
    });
  }

  /* ---------------- Mobile collapsed tab bar ---------------- */
  function closeTabs() {
    var nav = document.querySelector(".c-tabs");
    if (!nav) return;
    nav.classList.remove("is-open");
    var toggle = nav.querySelector(".c-tabs__toggle");
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  }

  function initTabBar() {
    var nav = document.querySelector(".c-tabs");
    if (!nav) return;
    nav.querySelectorAll("[data-toggle-tabs]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        e.preventDefault();
        var open = nav.classList.toggle("is-open");
        var toggle = nav.querySelector(".c-tabs__toggle");
        if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
    });

    // Selecting any item in the dropdown collapses it (covers the mailto link,
    // which has no data-tab so wouldn't close via activate()).
    nav.querySelectorAll(".c-tabs__list .tab").forEach(function (t) {
      t.addEventListener("click", function () { closeTabs(); });
    });
  }

  /* Touch capability — on touch devices we reveal help/previews on tap. */
  var IS_TOUCH = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);

  /* Position a fixed follower box near a point, kept on-screen.
     `above` places it above the point (used for taps so a finger
     doesn't cover it). */
  function positionFollower(box, clientX, clientY, above) {
    var w = box.offsetWidth;
    var h = box.offsetHeight;
    var x = clientX + 16;
    var y = above ? (clientY - h - 16) : (clientY + 18);
    if (x + w > window.innerWidth - 8) x = clientX - 16 - w;
    if (x < 8) x = 8;
    if (y < 8) y = clientY + 18;
    if (y + h > window.innerHeight - 8) y = clientY - h - 16;
    if (y < 8) y = 8;
    box.style.transform = "translate3d(" + x + "px," + y + "px,0)";
  }

  // whichever follower is currently open by tap (so a 2nd tap can close it)
  var tapOpenEl = null;

  /* Wire a follower box to a set of trigger elements.
     onShow(el) prepares the box (e.g. sets text/image) and returns nothing.
     Works with mouse hover AND touch tap (two-tap: 1st reveals, 2nd follows
     the link / closes). */
  function wireFollower(box, selector, onShow) {
    if (!box) return;

    function show(el, x, y, above) {
      onShow(el);
      box.classList.add("is-visible");
      positionFollower(box, x, y, above);
    }
    function hide() {
      box.classList.remove("is-visible");
    }

    document.querySelectorAll(selector).forEach(function (el) {
      // Desktop: hover
      el.addEventListener("mouseenter", function (e) {
        if (IS_TOUCH) return;
        show(el, e.clientX, e.clientY, false);
      });
      el.addEventListener("mousemove", function (e) {
        if (IS_TOUCH) return;
        positionFollower(box, e.clientX, e.clientY, false);
      });
      el.addEventListener("mouseleave", function () {
        if (IS_TOUCH) return;
        hide();
      });

      // Touch: tap to reveal; tap again to follow the link / dismiss
      el.addEventListener("click", function (e) {
        if (!IS_TOUCH) return;
        // Real links (e.g. mailto) navigate on a single tap — no reveal.
        var href = el.getAttribute("href");
        if (el.tagName === "A" && href && href.charAt(0) !== "#") {
          hideAllFollowers();
          return;
        }
        var alreadyOpen = box.classList.contains("is-visible") && tapOpenEl === el;
        if (alreadyOpen) {
          // second tap: dismiss and let the link behave normally
          hide();
          tapOpenEl = null;
          return;
        }
        // first tap: reveal, block navigation for now
        e.preventDefault();
        e.stopPropagation();
        // close any other open follower
        hideAllFollowers();
        tapOpenEl = el;
        show(el, e.clientX, e.clientY, true);
      });
    });

    // register for global dismissal
    followerBoxes.push(box);
  }

  var followerBoxes = [];
  function hideAllFollowers() {
    followerBoxes.forEach(function (b) { b.classList.remove("is-visible"); });
    tapOpenEl = null;
  }

  /* ---------------- Cursor-following help text ---------------- */
  function initCursorHelp() {
    var tip = document.getElementById("cursor-help");
    wireFollower(tip, "[data-help]", function (el) {
      tip.textContent = el.getAttribute("data-help");
    });
  }

  /* ---------------- Cursor-following image preview ---------------- */
  function initImagePreview() {
    var box = document.getElementById("img-preview");
    if (!box) return;
    var img = box.querySelector("img");
    wireFollower(box, "[data-preview]", function (el) {
      var src = el.getAttribute("data-preview");
      if (img.getAttribute("src") !== src) img.setAttribute("src", src);
    });
    // if the image can't load, don't show an empty/broken box
    img.addEventListener("error", function () {
      box.classList.add("is-broken");
    });
  }

  /* ---------------- Modals (generic) ---------------- */
  function closeAllModals() {
    document.querySelectorAll(".c-modal").forEach(function (m) { m.hidden = true; });
    document.body.style.overflow = "";
  }

  function initModals() {
    // openers
    document.querySelectorAll("[data-open-modal]").forEach(function (opener) {
      opener.addEventListener("click", function (e) {
        e.preventDefault();
        var target = document.getElementById(opener.getAttribute("data-open-modal"));
        if (!target) return;
        target.hidden = false;
        document.body.style.overflow = "hidden";
      });
    });

    // close buttons / overlays
    document.querySelectorAll(".c-modal [data-close]").forEach(function (el) {
      el.addEventListener("click", closeAllModals);
    });

    // Escape closes whatever is open
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeAllModals();
    });
  }

  /* ---------------- Work-in-progress lock ---------------- */
  function initLock() {
    var form = document.getElementById("lock-form");
    if (!form) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = (document.getElementById("lock-input").value || "").trim().toLowerCase();
      if (v === "wip") {
        try { localStorage.setItem("tw-unlocked", String(Date.now())); } catch (err) {}
        var input = document.getElementById("lock-input");
        if (input) input.blur();            // dismiss the mobile keyboard
        document.documentElement.classList.remove("is-locked");
        window.scrollTo(0, 0);              // start at the top, not scrolled down
      } else {
        var err = document.getElementById("lock-err");
        if (err) err.hidden = false;
      }
    });
  }

  /* ---------------- Boot ---------------- */
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-tab]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        e.preventDefault();
        activate(el.getAttribute("data-tab"));
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    var initial = (location.hash || "").replace("#", "");
    // old links used #autumn-series; send them to the renamed tab
    if (initial === "autumn-series") initial = "seasonal-series";
    activate(initial || DEFAULT_TAB);

    initLock();
    initTabBar();
    initSeries();
    initSeriesLock();
    initRegForm();
    initQuotes();
    initCursorHelp();
    initImagePreview();
    initModals();

    // ?terms opens the Terms & Conditions (used by the Common Room links)
    if (/[?&]terms\b/.test(location.search)) {
      var legal = document.getElementById("legal-modal");
      if (legal) { legal.hidden = false; document.body.style.overflow = "hidden"; }
    }

    // On touch, dismiss an open help/preview when tapping elsewhere
    // (including on the tip itself, which is click-through) or on scroll.
    if (IS_TOUCH) {
      document.addEventListener("click", function () { hideAllFollowers(); });
      window.addEventListener("scroll", hideAllFollowers, { passive: true });
      window.addEventListener("touchmove", hideAllFollowers, { passive: true });
    }
  });
})();
