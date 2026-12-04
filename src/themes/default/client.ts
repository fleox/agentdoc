// Default theme client code (published as theme-assets/default.js).
// Plain ES2017, no framework, no build step: color mode, mobile menu,
// dropdowns, sidebar categories (+ persistence) and hiding, tabs (with
// groupId sync and query string), copy buttons, TOC highlight, search
// modal / page over search-index-<locale>.json, lazy mermaid.

/** Inline <head> script: applies the color mode, hidden sidebar and dismissed announcement before first paint. */
export const HEAD_SCRIPT = `(function(){try{var d=document.documentElement,ls=window.localStorage;var s=d.getAttribute('data-color-switch')==='off'?null:ls.getItem('theme');var m=s||d.getAttribute('data-default-mode')||'light';if(!s&&d.getAttribute('data-respect-prefers')==='true'&&window.matchMedia)m=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';d.setAttribute('data-theme',m);if(ls.getItem('agentdoc.sidebar.hidden')==='true')d.setAttribute('data-sidebar-hidden','true');var a=ls.getItem('agentdoc.announcement.dismiss');if(a){var st=document.createElement('style');st.textContent='.announcement-bar[data-announcement-id="'+a.replace(/[^\\w-]/g,'')+'"]{display:none}';document.head.appendChild(st)}}catch(e){}})();`;

// Mermaid is loaded from jsDelivr, pinned, with Subresource Integrity. The
// self-contained classic build (mermaid.min.js, sets globalThis.mermaid) is
// used on purpose: the ESM build imports dozens of chunks through import(),
// which SRI cannot cover. MERMAID_INTEGRITY = sha384 of that exact file
// (checked identical to dist/mermaid.min.js of the npm tarball); bump both
// together.
export const MERMAID_URL = "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js";
export const MERMAID_INTEGRITY = "sha384-rbtjAdnIQE/aQJGEgXrVUlMibdfTSa4PQju4HDhN3sR2PmaKFzhEafuePsl9H/9I";

export const CLIENT_JS = String.raw`(function () {
  "use strict";
  var d = document, root = d.documentElement;
  var store = {
    get: function (k, s) { try { return (s ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } },
    set: function (k, v, s) { try { (s ? sessionStorage : localStorage).setItem(k, v); } catch (e) {} }
  };
  function $all(sel, el) { return Array.prototype.slice.call((el || d).querySelectorAll(sel)); }
  function meta(name) { var m = d.querySelector('meta[name="' + name + '"]'); return m ? m.getAttribute("content") : null; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // Color mode
  $all(".color-mode-toggle").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      store.set("theme", next);
      renderMermaid(true);
    });
  });

  // Announcement bar
  $all(".announcement-bar-close").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var bar = btn.closest(".announcement-bar");
      if (!bar) return;
      store.set("agentdoc.announcement.dismiss", bar.getAttribute("data-announcement-id") || "");
      bar.style.display = "none";
    });
  });

  // Mobile menu
  function setMenu(open) {
    var slot = d.querySelector("[data-mobile-sidebar]"), menu = d.querySelector(".doc-sidebar .menu");
    if (open && slot && menu && !slot.firstChild) {
      slot.innerHTML = '<hr class="navbar-sidebar-separator">';
      var copy = menu.cloneNode(true);
      slot.appendChild(copy);
      $all("[data-category-toggle]", copy).forEach(bindCategoryToggle);
    }
    root.classList.toggle("navbar-sidebar-open", open);
    $all(".navbar-toggle").forEach(function (b) { b.setAttribute("aria-expanded", String(open)); });
  }
  $all(".navbar-toggle").forEach(function (b) { b.addEventListener("click", function () { setMenu(true); }); });
  $all(".navbar-sidebar-close, .navbar-sidebar-backdrop").forEach(function (b) { b.addEventListener("click", function () { setMenu(false); }); });
  d.addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });

  // Dropdowns (click / keyboard; hover handled by CSS)
  $all(".navbar-dropdown-toggle").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      var dd = btn.parentElement, open = !dd.classList.contains("is-open");
      $all(".navbar-dropdown.is-open").forEach(function (o) { o.classList.remove("is-open"); });
      dd.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", String(open));
    });
  });
  d.addEventListener("click", function () { $all(".navbar-dropdown.is-open").forEach(function (o) { o.classList.remove("is-open"); }); });

  // Hide navbar on scroll
  var navbar = d.querySelector(".navbar--hideable");
  if (navbar) {
    var lastY = window.scrollY;
    window.addEventListener("scroll", function () {
      var y = window.scrollY;
      navbar.classList.toggle("is-hidden", y > lastY && y > 120);
      lastY = y;
    }, { passive: true });
  }

  // Sidebar categories
  var collapsedState = {};
  try { collapsedState = JSON.parse(store.get("agentdoc.sidebar.categories", true) || "{}"); } catch (e) {}
  function setCollapsed(li, collapsed) {
    li.classList.toggle("is-collapsed", collapsed);
    $all(":scope > .menu-category-header [aria-expanded]", li).forEach(function (b) { b.setAttribute("aria-expanded", String(!collapsed)); });
  }
  $all(".menu-category.is-collapsible").forEach(function (li) {
    var key = li.getAttribute("data-category-key");
    if (key && key in collapsedState && !li.querySelector(".is-active")) setCollapsed(li, collapsedState[key]);
  });
  function bindCategoryToggle(btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      var li = btn.closest(".menu-category");
      if (!li || !li.classList.contains("is-collapsible")) return;
      var collapsed = !li.classList.contains("is-collapsed");
      setCollapsed(li, collapsed);
      var key = li.getAttribute("data-category-key");
      if (key) { collapsedState[key] = collapsed; store.set("agentdoc.sidebar.categories", JSON.stringify(collapsedState), true); }
    });
  }
  $all("[data-category-toggle]").forEach(bindCategoryToggle);
  var activeLink = d.querySelector(".doc-sidebar .menu-link.is-active");
  if (activeLink && activeLink.scrollIntoView) {
    var box = d.querySelector(".doc-sidebar-inner");
    if (box && activeLink.offsetTop > box.clientHeight - 80) box.scrollTop = activeLink.offsetTop - box.clientHeight / 3;
  }

  // Hideable sidebar
  $all(".sidebar-collapse-button").forEach(function (b) { b.addEventListener("click", function () { root.setAttribute("data-sidebar-hidden", "true"); store.set("agentdoc.sidebar.hidden", "true"); }); });
  $all(".sidebar-expand-button").forEach(function (b) { b.addEventListener("click", function () { root.removeAttribute("data-sidebar-hidden"); store.set("agentdoc.sidebar.hidden", "false"); }); });

  // Tabs
  function selectTab(container, value, fromGroup) {
    var found = false;
    $all(":scope > .tabs > .tabs-item", container).forEach(function (t) {
      var on = t.getAttribute("data-value") === value;
      if (on) found = true;
      t.classList.toggle("tabs-item--active", on);
      t.setAttribute("aria-selected", String(on));
      t.setAttribute("tabindex", on ? "0" : "-1");
    });
    if (!found) return false;
    $all(":scope > .tab-panels > .tab-panel", container).forEach(function (p) {
      if (p.getAttribute("data-value") === value) p.removeAttribute("hidden"); else p.setAttribute("hidden", "");
    });
    var group = container.getAttribute("data-group-id");
    if (group && !fromGroup) {
      store.set("agentdoc.tab." + group, value);
      $all('.tabs-container[data-group-id="' + group.replace(/"/g, "") + '"]').forEach(function (c) { if (c !== container) selectTab(c, value, true); });
    }
    return true;
  }
  var params = new URLSearchParams(location.search);
  $all(".tabs-container").forEach(function (c) {
    var q = c.getAttribute("data-query-key"), g = c.getAttribute("data-group-id");
    var v = (q && params.get(q)) || (g && store.get("agentdoc.tab." + g));
    if (v) selectTab(c, v, true);
    $all(":scope > .tabs > .tabs-item", c).forEach(function (t, i, list) {
      t.addEventListener("click", function () {
        var value = t.getAttribute("data-value");
        selectTab(c, value, false);
        if (q && history.replaceState) { var u = new URL(location.href); u.searchParams.set(q, value); history.replaceState(null, "", u.toString()); }
      });
      t.addEventListener("keydown", function (e) {
        var j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : -2;
        if (j === -2) return;
        var n = list[(j + list.length) % list.length];
        n.focus(); n.click();
      });
    });
  });

  // Copy buttons
  $all(".copy-button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var code = btn.parentElement.querySelector("pre code");
      if (!code || !navigator.clipboard) return;
      var text = $all(".line", code).map(function (l) { return l.textContent; }).join("\n") || code.textContent;
      navigator.clipboard.writeText(text).then(function () {
        btn.classList.add("is-copied");
        var label = btn.getAttribute("aria-label");
        btn.setAttribute("aria-label", btn.getAttribute("data-copied") || "Copied");
        setTimeout(function () { btn.classList.remove("is-copied"); btn.setAttribute("aria-label", label); }, 1500);
      });
    });
  });

  // TOC highlight
  var tocLinks = $all(".doc-toc-col .toc-link, .blog-main .toc-link");
  if (tocLinks.length && "IntersectionObserver" in window) {
    var byId = {};
    tocLinks.forEach(function (a) { byId[decodeURIComponent(a.getAttribute("href").slice(1))] = a; });
    var visible = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { visible[en.target.id] = en.isIntersecting; });
      var first = null;
      $all(".markdown .anchor").some(function (h) { if (visible[h.id] && byId[h.id]) { first = h.id; return true; } return false; });
      if (first) tocLinks.forEach(function (a) { a.classList.toggle("is-active", a === byId[first]); });
    }, { rootMargin: "-60px 0px -60% 0px" });
    $all(".markdown .anchor").forEach(function (h) { if (byId[h.id]) io.observe(h); });
  }

  // Mermaid (only on pages with diagrams), from a pinned CDN build checked
  // with Subresource Integrity (a tampered file is refused by the browser).
  var MERMAID_SRC = "${MERMAID_URL}";
  var MERMAID_SRI = "${MERMAID_INTEGRITY}";
  function loadMermaid() {
    return new Promise(function (resolve, reject) {
      if (window.mermaid) return resolve(window.mermaid);
      var s = d.createElement("script");
      s.src = MERMAID_SRC;
      s.integrity = MERMAID_SRI;
      s.crossOrigin = "anonymous";
      s.referrerPolicy = "no-referrer";
      s.onload = function () { window.mermaid ? resolve(window.mermaid) : reject(new Error("mermaid")); };
      s.onerror = reject;
      d.head.appendChild(s);
    });
  }
  var mermaidLoading = null;
  function renderMermaid(rerender) {
    var nodes = $all("pre.mermaid");
    if (!nodes.length) return;
    if (rerender) nodes.forEach(function (n) { if (n.getAttribute("data-source")) { n.textContent = n.getAttribute("data-source"); n.removeAttribute("data-processed"); } });
    else nodes.forEach(function (n) { n.setAttribute("data-source", n.textContent); });
    mermaidLoading = mermaidLoading || loadMermaid();
    mermaidLoading.then(function (mermaid) {
      mermaid.initialize({ startOnLoad: false, theme: root.getAttribute("data-theme") === "dark" ? "dark" : "default", securityLevel: "strict" });
      return mermaid.run({ nodes: nodes });
    }).catch(function () {});
  }
  if (d.body.getAttribute("data-mermaid") === "true") renderMermaid(false);

  // Search
  var indexUrl = meta("agentdoc:search-index"), pageUrl = meta("agentdoc:search-page");
  var indexPromise = null;
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function terms(q) { return norm(q).split(/[^a-z0-9À-￿]+/).filter(function (t) { return t.length > 0; }); }
  function loadIndex() {
    indexPromise = indexPromise || fetch(indexUrl).then(function (r) { return r.json(); }).then(function (data) {
      return (data.docs || []).map(function (doc) {
        return { doc: doc, t: norm(doc.t), h: (doc.h || []).map(function (h) { return [norm(h[0]), h]; }), x: norm(doc.x) };
      });
    });
    return indexPromise;
  }
  function search(entries, q, limit) {
    var ts = terms(q);
    if (!ts.length) return [];
    function run(all) {
      var out = [];
      entries.forEach(function (e) {
        var score = 0, heading = null, matched = 0;
        ts.forEach(function (t) {
          var s = 0;
          var ti = e.t.indexOf(t);
          if (ti >= 0) s += ti === 0 || /\W/.test(e.t.charAt(ti - 1)) ? 12 : 8;
          for (var i = 0; i < e.h.length; i++) if (e.h[i][0].indexOf(t) >= 0) { s += 4; if (!heading) heading = e.h[i][1]; break; }
          var xi = e.x.indexOf(t);
          if (xi >= 0) { s += 1; var c = 0, p = xi; while (p >= 0 && c < 5) { c++; p = e.x.indexOf(t, p + t.length); } s += c * 0.3; }
          if (s > 0) matched++;
          score += s;
        });
        if (all ? matched === ts.length : matched > 0) out.push({ e: e, score: score + matched * 2, heading: heading });
      });
      return out;
    }
    var res = run(true);
    if (!res.length) res = run(false);
    res.sort(function (a, b) { return b.score - a.score; });
    return res.slice(0, limit || 20);
  }
  function excerpt(text, q) {
    var ts = terms(q), n = norm(text), at = -1;
    for (var i = 0; i < ts.length && at < 0; i++) at = n.indexOf(ts[i]);
    var start = Math.max(0, at - 60), out = (start > 0 ? "…" : "") + text.slice(start, start + 180) + (start + 180 < text.length ? "…" : "");
    var html = esc(out);
    ts.forEach(function (t) { if (t.length > 1) html = html.replace(new RegExp("(" + t.replace(/[.*+?^$\{}()|[\]\\]/g, "\\$&") + ")", "gi"), "<mark>$1</mark>"); });
    return html;
  }
  function resultsHtml(results, q) {
    return '<ul class="search-results">' + results.map(function (r, i) {
      var doc = r.e.doc, url = doc.u + (r.heading ? "#" + r.heading[1] : "");
      return '<li class="search-result' + (i === 0 ? " is-selected" : "") + '"><a href="' + esc(url) + '">' +
        (doc.b ? '<div class="search-result-path">' + esc(doc.b) + "</div>" : "") +
        '<div class="search-result-title">' + esc(doc.t) + (r.heading ? " › " + esc(r.heading[0]) : "") + "</div>" +
        '<div class="search-result-excerpt">' + excerpt(doc.x || "", q) + "</div></a></li>";
    }).join("") + "</ul>";
  }

  var modal = null;
  function openModal() {
    if (!indexUrl) return;
    if (!modal) {
      modal = d.createElement("div");
      modal.className = "search-modal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      var label = (d.querySelector(".search-button") || {}).getAttribute ? d.querySelector(".search-button").getAttribute("aria-label") : "Search";
      modal.innerHTML = '<div class="search-modal-box"><div class="search-modal-head"><span class="search-page-icon">' +
        '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M14.386 14.386l4.088 4.088-4.088-4.088A7.533 7.533 0 1 1 3.733 3.733a7.533 7.533 0 0 1 10.653 10.653z" stroke="currentColor" fill="none" stroke-width="1.6"/></svg></span>' +
        '<input class="search-modal-input" type="search" autocomplete="off" aria-label="' + esc(label) + '" placeholder="' + esc(label) + '"></div><div class="search-modal-body"></div></div>';
      d.body.appendChild(modal);
      var input = modal.querySelector("input"), body = modal.querySelector(".search-modal-body");
      modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });
      input.addEventListener("input", function () {
        var q = input.value;
        loadIndex().then(function (entries) {
          if (input.value !== q) return;
          var res = search(entries, q, 12);
          body.innerHTML = q.trim() ? (res.length ? resultsHtml(res, q) : '<div class="search-modal-empty">—</div>') : "";
        });
      });
      input.addEventListener("keydown", function (e) {
        var items = $all(".search-result", body), cur = items.findIndex(function (li) { return li.classList.contains("is-selected"); });
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!items.length) return;
          var n = e.key === "ArrowDown" ? Math.min(items.length - 1, cur + 1) : Math.max(0, cur - 1);
          items.forEach(function (li, i) { li.classList.toggle("is-selected", i === n); });
          items[n].scrollIntoView({ block: "nearest" });
        } else if (e.key === "Enter") {
          var sel = items[cur >= 0 ? cur : 0];
          if (sel) { e.preventDefault(); location.href = sel.querySelector("a").href; }
          else if (pageUrl) location.href = pageUrl + "?q=" + encodeURIComponent(input.value);
        } else if (e.key === "Escape") closeModal();
      });
    }
    modal.hidden = false;
    loadIndex();
    setTimeout(function () { modal.querySelector("input").focus(); }, 0);
  }
  function closeModal() { if (modal) modal.hidden = true; }
  $all("[data-search-open]").forEach(function (b) { b.addEventListener("click", function (e) { if (indexUrl && window.fetch) { e.preventDefault(); openModal(); } }); });
  d.addEventListener("keydown", function (e) {
    if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "") && !(e.target || {}).isContentEditable)) {
      if (!indexUrl) return;
      e.preventDefault();
      openModal();
    }
  });

  var pageInput = d.querySelector(".search-page-input"), pageResults = d.querySelector(".search-page-results");
  if (pageInput && pageResults && indexUrl) {
    var update = function () {
      var q = pageInput.value;
      if (!q.trim()) { pageResults.innerHTML = ""; return; }
      loadIndex().then(function (entries) {
        var res = search(entries, q, 50);
        var found = (pageResults.getAttribute("data-found") || "{count}").split("|");
        var label = (res.length === 1 ? found[0] : found[found.length - 1]).replace("{count}", res.length);
        pageResults.innerHTML = res.length ? '<p class="search-count">' + esc(label) + "</p>" + resultsHtml(res, q) : "<p>" + esc(pageResults.getAttribute("data-no-results") || "") + "</p>";
      });
    };
    pageInput.value = params.get("q") || "";
    pageInput.addEventListener("input", function () {
      update();
      if (history.replaceState) { var u = new URL(location.href); u.searchParams.set("q", pageInput.value); history.replaceState(null, "", u.toString()); }
    });
    pageInput.form && pageInput.form.addEventListener("submit", function (e) { e.preventDefault(); });
    update();
  }
})();
`;
