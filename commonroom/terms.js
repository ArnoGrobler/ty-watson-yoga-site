/* Terms & Conditions in the Common Room.
   Clicking a [data-terms] link opens the main site's Terms & Conditions in a
   window over the current page; closing it leaves you where you were.
   The text is read from the main site's legal window (#legal-modal on /),
   so there is only ever one copy of the terms. If that can't be loaded,
   the link falls back to its href (the main site with the terms open). */
(function () {
  var modal = null, lastFocus = null;

  function close() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }

  function build(title, bodyHTML) {
    modal = document.createElement("div");
    modal.className = "al-modal";
    modal.innerHTML =
      '<div class="al-modal__overlay" data-close></div>' +
      '<div class="al-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="al-modal-title">' +
        '<button type="button" class="al-modal__close" data-close aria-label="Close">Close</button>' +
        '<h2 class="al-modal__title" id="al-modal-title"></h2>' +
        '<div class="al-modal__body"></div>' +
      '</div>';
    modal.querySelector(".al-modal__title").textContent = title;
    modal.querySelector(".al-modal__body").innerHTML = bodyHTML;
    // links inside the terms open in a new tab so the room stays put
    modal.querySelectorAll(".al-modal__body a[href]").forEach(function (a) {
      a.removeAttribute("data-open-modal");
      a.target = "_blank"; a.rel = "noopener";
    });
    modal.addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-close")) close();
    });
    document.body.appendChild(modal);
  }

  function open() {
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    modal.querySelector(".al-modal__dialog").scrollTop = 0;
    modal.querySelector(".al-modal__close").focus();
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modal && !modal.hidden) close();
  });

  document.addEventListener("click", function (e) {
    var link = e.target.closest && e.target.closest("[data-terms]");
    if (!link) return;
    e.preventDefault();
    lastFocus = link;
    if (modal) { open(); return; }
    fetch("/", { credentials: "same-origin" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, "text/html");
        var src = doc.getElementById("legal-modal");
        var body = src && src.querySelector(".c-modal__body");
        if (!body) throw new Error("terms not found");
        var t = src.querySelector(".c-modal__title");
        build(t ? t.textContent : "Terms & Conditions", body.innerHTML);
        open();
      })
      .catch(function () { window.open(link.href, "_blank", "noopener"); });
  });
})();
