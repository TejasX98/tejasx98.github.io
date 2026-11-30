/* Portfolio engine — reads content/*.yml and builds the pages.
   You normally never need to edit this file.
   Design: Realtime Colors palette (5 roles) · Haikei-style backgrounds · Motion-Primitives-style motion. */
(function () {
  "use strict";

  const app = document.getElementById("app");
  const page = document.body.dataset.page;
  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- helpers ---------- */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const list = (x) => (Array.isArray(x) ? x : []);
  const visible = (arr) => list(arr).filter((x) => x && !x.hidden);
  const isExternal = (u) => /^https?:\/\//i.test(u || "");
  // only allow web links, email links and files inside this site
  const safeUrl = (u) => {
    u = String(u ?? "").trim();
    if (/^(https?:|mailto:)/i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith("//")) return "#";
    return u;
  };
  const href = (u) => esc(safeUrl(u));
  const linkAttrs = (u) => (isExternal(u) || /\.pdf$/i.test(u || "") ? ' target="_blank" rel="noopener"' : "");
  marked.use({ renderer: { html: () => "" }, walkTokens: (t) => { if (t.type === "link" || t.type === "image") t.href = safeUrl(t.href); } });
  const md = (s) => (s ? marked.parse(String(s)) : "");
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  };

  async function loadYaml(path, required) {
    let res;
    try {
      res = await fetch(path, { cache: "no-cache" });
    } catch (e) {
      throw new Error(
        location.protocol === "file:"
          ? "This site can't be opened by double-clicking index.html. Use GitHub Pages, or run a local preview (see README)."
          : "Couldn't load " + path
      );
    }
    if (!res.ok) {
      if (!required) return [];
      throw new Error("Couldn't find " + path);
    }
    const text = await res.text();
    try {
      return jsyaml.load(text) || (required ? {} : []);
    } catch (e) {
      const line = e.mark ? " (around line " + (e.mark.line + 1) + ")" : "";
      throw new Error("There's a formatting mistake in " + path + line + ". Check indentation and colons.\n\n" + (e.reason || e.message));
    }
  }

  function showError(err) {
    app.innerHTML = '<div class="error"><h2>Something needs fixing</h2><pre>' + esc(err.message) + "</pre></div>";
    console.error(err);
  }

  const initials = (n) => String(n || "").split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join("");

  /* =====================================================================
     COLOUR — Realtime Colors roles: text, background, primary, secondary, accent.
     Defaults live in style.css. A palette copied from realtimecolors.com can be
     pasted into site.yml under `colors: light: … dark: …` and overrides them.
     ===================================================================== */
  const ROLES = ["text", "background", "primary", "secondary", "accent"];
  const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
  let palette = { light: {}, dark: {} };

  function effectiveTheme() {
    const chosen = root.dataset.theme;
    if (chosen === "light" || chosen === "dark") return chosen;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyPalette() {
    const set = palette[effectiveTheme()] || {};
    ROLES.forEach((r) => {
      if (HEX.test(String(set[r] || ""))) root.style.setProperty("--" + r, set[r]);
      else root.style.removeProperty("--" + r);
    });
  }

  function initTheme(site) {
    const c = site.colors || {};
    ["light", "dark"].forEach((m) => { palette[m] = c[m] || {}; });
    // legacy `accent:` key from earlier versions = the light primary colour
    if (site.accent && !palette.light.primary && HEX.test(site.accent)) palette.light.primary = site.accent;
    const saved = store.get("theme");
    if (saved === "light" || saved === "dark") root.dataset.theme = saved;
    applyPalette();
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyPalette);
  }

  function themeButton() {
    const btn = document.createElement("button");
    btn.className = "theme-btn";
    btn.type = "button";
    const draw = () => {
      const dark = effectiveTheme() === "dark";
      btn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
      btn.title = btn.getAttribute("aria-label");
      btn.innerHTML = dark
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>';
    };
    btn.addEventListener("click", () => {
      const next = effectiveTheme() === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      store.set("theme", next);
      applyPalette();
      draw();
    });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
    draw();
    return btn;
  }

  /* =====================================================================
     HAIKEI-STYLE SHAPES — drawn in code so their colours follow the theme.
     layered-waves (hero edge), layered-peaks (divider), blob (photo mask).
     To use real Haikei exports instead, see README → "Backgrounds".
     ===================================================================== */
  const WAVES = ["M0 117.2C40 122.1 160 142.4 240 146.7C320 150.9 400 151.6 480 142.8C560 133.9 640 102.9 720 93.7C800 84.6 880 84.1 960 88.0C1040 91.8 1120 107.2 1200 116.7C1280 126.2 1400 140.1 1440 144.8L1440 320L0 320Z", "M0 194.8C40 193.8 160 194.1 240 188.9C320 183.7 400 172.3 480 163.5C560 154.7 640 137.7 720 136.2C800 134.7 880 145.2 960 154.6C1040 164.1 1120 185.0 1200 192.9C1280 200.8 1400 200.5 1440 202.0L1440 320L0 320Z", "M0 241.4C40 238.1 160 228.0 240 221.8C320 215.5 400 205.2 480 204.1C560 202.9 640 209.6 720 215.1C800 220.6 880 232.0 960 237.1C1040 242.2 1120 246.3 1200 245.9C1280 245.5 1400 236.5 1440 234.6L1440 320L0 320Z", "M0 276.9C40 275.4 160 271.5 240 268.0C320 264.5 400 254.9 480 255.8C560 256.8 640 268.0 720 273.5C800 278.9 880 287.3 960 288.7C1040 290.0 1120 285.1 1200 281.6C1280 278.1 1400 270.1 1440 267.8L1440 320L0 320Z"];
  const PEAKS = ["M0 0L0 37L0 37L120 71L240 44L360 66L480 43L600 59L720 35L840 63L960 45L1080 67L1200 39L1320 71L1440 41L1440 0Z", "M0 0L0 75L0 75L120 111L240 81L360 99L480 79L600 106L720 84L840 110L960 75L1080 116L1200 72L1320 103L1440 82L1440 0Z", "M0 0L0 108L0 108L120 141L240 107L360 145L480 118L600 143L720 120L840 137L960 117L1080 143L1200 115L1320 140L1440 119L1440 0Z"];
  const BLOB = "M0.804 0.804C0.725 0.879 0.597 0.953 0.500 0.948C0.403 0.943 0.299 0.851 0.224 0.776C0.148 0.702 0.055 0.599 0.048 0.500C0.042 0.401 0.109 0.264 0.184 0.184C0.260 0.104 0.393 0.023 0.500 0.021C0.607 0.019 0.748 0.093 0.827 0.173C0.907 0.252 0.979 0.395 0.975 0.500C0.971 0.605 0.883 0.729 0.804 0.804Z";

  const wavesSvg = (cls) =>
    '<svg class="' + cls + '" viewBox="0 0 1440 320" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
    WAVES.map((d, i) => '<path class="w' + (i + 1) + '" d="' + d + '"/>').join("") + "</svg>";
  const peaksSvg = (cls) =>
    '<svg class="' + cls + '" viewBox="0 0 1440 160" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
    PEAKS.map((d, i) => '<path class="p' + (i + 1) + '" d="' + d + '"/>').reverse().join("") + "</svg>"; // longest layer at the back
  const blobDefs =
    '<svg width="0" height="0" class="defs" aria-hidden="true" focusable="false"><defs>' +
    '<clipPath id="blob-mask" clipPathUnits="objectBoundingBox"><path d="' + BLOB + '"/></clipPath></defs></svg>';

  /* =====================================================================
     MOTION — vanilla ports of motion-primitives patterns (no React needed):
     TextEffect (per-word blur reveal), AnimatedGroup (stagger), InView,
     AnimatedNumber (count-up), Spotlight, AnimatedBackground (sliding
     highlight), ScrollProgress. All of it is skipped for reduced motion.
     ===================================================================== */
  const still = () => reduceMotion.matches;

  // TextEffect per="word" preset="blur"
  function textEffect(el, delay) {
    if (!el) return;
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute("aria-label", el.textContent.trim());
    el.innerHTML = words.map((w) => '<span class="te-word" aria-hidden="true">' + esc(w) + "</span>").join(" ");
    el.querySelectorAll(".te-word").forEach((s, i) => s.style.setProperty("--d", (delay + i * 0.08).toFixed(2) + "s"));
    el.classList.add("te");
  }

  // AnimatedGroup preset="blur-slide": stagger direct children
  function animatedGroup(el, delay, step) {
    if (!el) return;
    Array.from(el.children).forEach((c, i) => c.style.setProperty("--d", (delay + i * (step || 0.08)).toFixed(2) + "s"));
    el.classList.add("ag");
  }

  // InView (once): add .in when the element scrolls into view
  const seen = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
      }), { rootMargin: "0px 0px -80px 0px" })
    : null;
  const inView = (el) => { if (!el) return; if (seen && !still()) seen.observe(el); else el.classList.add("in"); };

  // AnimatedNumber with the "CountUp" recipe. Only the last number moves; for "140 → 300+"
  // it climbs from 140 to 300, like a reading improving. Other text stays as written.
  function countUp(el, delay) {
    const target = el.textContent;
    const parts = target.split(/(\d+(?:\.\d+)?)/);
    if (parts.length < 2 || still()) return;
    const idx = parts.length - 2;                                   // last number
    const to = parseFloat(parts[idx]);
    const from = parts.length > 3 ? parseFloat(parts[1]) : 0;       // start at the first number when there are two
    const dec = parts[idx].includes(".") ? parts[idx].split(".")[1].length : 0;
    const render = (k) => parts.map((p, i) => (i === idx ? (from + (to - from) * k).toFixed(dec) : p)).join("");
    el.textContent = render(0);
    setTimeout(() => {
      const t0 = performance.now(), dur = 1400;
      const tick = (t) => {
        const x = Math.min(1, (t - t0) / dur);
        const k = 1 - Math.pow(1 - x, 3);           // ease-out, no bounce
        el.textContent = x < 1 ? render(k) : target;
        if (x < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, delay);
  }

  // Spotlight: soft light that follows the cursor over a card
  function spotlight(el) {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--sx", (e.clientX - r.left) + "px");
      el.style.setProperty("--sy", (e.clientY - r.top) + "px");
    });
  }

  // ScrollProgress: thin bar at the top of the window
  function scrollProgress() {
    const bar = document.createElement("div");
    bar.className = "scroll-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.prepend(bar);
    let ticking = false;
    const update = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.setProperty("--p", max > 0 ? (scrollY / max).toFixed(4) : 0);
      ticking = false;
    };
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener("resize", update);
    update();
  }

  /* ---------- icons & links ---------- */
  const ICONS = {
    linkedin: '<path fill="currentColor" d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3zM9 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05C20.6 8.65 21 11.2 21 14.5V21h-4v-5.8c0-1.4-.03-3.2-1.95-3.2-1.95 0-2.25 1.52-2.25 3.1V21H9z"/>',
    github: '<path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.3 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/>',
    scholar: '<path fill="currentColor" d="M12 3 1 9l11 6 9-4.9V17h2V9L12 3Zm-6 9.2V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-3.8l-6 3.3-6-3.3Z"/>',
    orcid: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="currentColor" d="M8 10h1.6v6H8zM8.8 7a1 1 0 1 1 0 2 1 1 0 0 1 0-2ZM11 10h2.4c2 0 3.2 1.3 3.2 3s-1.2 3-3.2 3H11zm1.6 1.4v3.2h.8c1 0 1.6-.6 1.6-1.6s-.6-1.6-1.6-1.6z"/>',
    email: '<path d="M3 6h18v12H3z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m3 7 9 6 9-6" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
  };
  const icon = (k) => '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' + (ICONS[k] || ICONS.link) + "</svg>";
  const LABELS = { email: "Email", linkedin: "LinkedIn", github: "GitHub", scholar: "Google Scholar", orcid: "ORCID" };

  function contactLinks(contact) {
    return Object.entries(contact || {}).filter(([, v]) => v).map(([k, v]) => {
      const link = k === "email" ? "mailto:" + v : v;
      return '<a class="icon-link" href="' + href(link) + '"' + linkAttrs(link) + ">" + icon(k) + "<span>" + esc(LABELS[k] || k) + "</span></a>";
    }).join("");
  }

  function chrome(site) {
    document.getElementById("brand").innerHTML =
      '<span class="brand-mark" aria-hidden="true">' + esc(initials(site.name).slice(0, 2)) + "</span><span>" + esc(site.name) + "</span>";
    document.querySelector(".topbar-inner").append(themeButton());
    const year = new Date().getFullYear();
    document.getElementById("footer").innerHTML =
      "<p>© " + year + " " + esc(site.name) + (site.updated ? ". Updated " + esc(site.updated) + "." : "") + "</p>" +
      '<div class="socials">' + contactLinks(site.contact) + '<a class="icon-link" href="' + (page === "project" ? "./" : "") + '#contact">' + icon("email") + "<span>Contact</span></a></div>";
  }

  const head = (title, note) =>
    '<header class="sec-head"><h2>' + esc(title) + "</h2>" + (note ? '<p class="sec-note">' + esc(note) + "</p>" : "") + "</header>";

  // normally-open contact symbol  ─┤ ├─  for the ladder timeline; it closes when the rung scrolls into view
  const CONTACT =
    '<svg class="contact-sym" viewBox="0 0 64 28" aria-hidden="true"><g fill="none" stroke-width="2.5">' +
    '<line class="wire" x1="0" y1="14" x2="24" y2="14"/><line x1="24" y1="4" x2="24" y2="24"/>' +
    '<line x1="40" y1="4" x2="40" y2="24"/><line class="wire" x1="40" y1="14" x2="64" y2="14"/>' +
    '<line class="bridge" x1="25" y1="14" x2="39" y2="14"/></g></svg>';

  /* ---------- HOME ---------- */
  const SECTION_TITLES = { about: "About", projects: "Projects", publications: "Publications", experience: "Experience", education: "Education", contact: "Contact" };

  function renderHome(site, projects, pubs) {
    document.title = site.name + " — " + (site.headline || "Portfolio");
    const sections = list(site.sections).length ? site.sections : Object.keys(SECTION_TITLES);

    document.getElementById("nav").innerHTML =
      sections.filter((s) => SECTION_TITLES[s]).map((s) => '<a href="#' + s + '">' + SECTION_TITLES[s] + "</a>").join("") +
      (site.cv ? '<a class="btn btn-small" href="' + href(site.cv) + '" target="_blank" rel="noopener">CV</a>' : "");

    const facts = list(site.titleblock).length ? site.titleblock : [
      { label: "Discipline", value: site.discipline || "Instrumentation & Controls" },
      { label: "Based in", value: site.location }
    ];
    const hasContact = sections.includes("contact");

    let html =
      '<section class="hero">' +
        '<div class="aurora" aria-hidden="true"></div>' +
        '<div class="wrap hero-grid">' +
          '<div class="hero-text">' +
            (site.status ? '<p class="lamp">' + esc(site.status) + "</p>" : "") +
            '<h1 id="hero-name">' + esc(site.name) + "</h1>" +
            '<p class="role-line">' + esc(site.headline) + "</p>" +
            '<p class="tagline">' + esc(site.tagline) + "</p>" +
            '<div class="hero-actions" id="hero-actions">' +
              (site.cv ? '<a class="btn" href="' + href(site.cv) + '" target="_blank" rel="noopener">Download CV</a>' : "") +
              '<a class="btn' + (site.cv ? " btn-ghost" : "") + '" href="#projects">See projects</a>' +
              (hasContact ? '<a class="btn btn-ghost" href="#contact">Contact me</a>' : "") +
              '<span class="socials">' + contactLinks(site.contact) + "</span>" +
            "</div>" +
          "</div>" +
          (site.photo ? '<figure class="portrait"><span class="portrait-ring" aria-hidden="true"></span><img src="' + href(site.photo) + '" alt="' + esc(site.name) + '"></figure>' : "") +
          '<dl class="facts">' + facts.map((r) => "<div><dt>" + esc(r.label) + "</dt><dd>" + esc(r.value) + "</dd></div>").join("") + "</dl>" +
        "</div>" +
        wavesSvg("hero-waves") +
      "</section>" + highlights(site.highlights) + blobDefs;

    for (const s of sections) {
      if (s === "about") html += sectionAbout(site);
      if (s === "projects") html += sectionProjects(projects);
      if (s === "publications") html += sectionPubs(pubs);
      if (s === "experience") html += sectionExperience(site.experience);
      if (s === "education") html += sectionEducation(site.education);
      if (s === "contact") html += sectionContact(site);
    }
    app.innerHTML = html;

    // one orchestrated load sequence: name → role/tagline → actions → numbers
    textEffect(document.getElementById("hero-name"), 0.1);
    animatedGroup(document.querySelector(".hero-text"), 0, 0.12);
    animatedGroup(document.getElementById("hero-actions"), 0.75, 0.07);
    document.querySelectorAll(".ro-value .num").forEach((el, i) => countUp(el, 1000 + i * 120));
    const grid = document.querySelector(".grid");
    if (grid) {
      Array.from(grid.children).forEach((c, i) => c.style.setProperty("--d", (Math.min(i, 8) * 0.06).toFixed(2) + "s"));
      grid.classList.add("stagger");
      inView(grid);
    }
    document.querySelectorAll(".rung").forEach(inView);
    document.querySelectorAll(".card").forEach(spotlight);
    wireFilters();
    wireContact(site);
  }

  function highlights(items) {
    items = visible(items);
    if (!items.length) return "";
    return '<section class="readouts" aria-label="Highlights"><div class="wrap readout-row">' + items.map((h) =>
      '<div class="readout"><p class="ro-value"><span class="num">' + esc(h.value) + "</span>" + (h.unit ? ' <span class="ro-unit">' + esc(h.unit) + "</span>" : "") +
      '</p><p class="ro-label">' + esc(h.label) + "</p></div>").join("") + "</div></section>";
  }

  function sectionAbout(site) {
    const skills = list(site.skills).map((g) =>
      '<div class="skill-group"><h3>' + esc(g.group) + '</h3><ul class="chips">' +
      list(g.items).map((i) => "<li>" + esc(i) + "</li>").join("") + "</ul></div>").join("");
    return '<section id="about" class="section">' + head("About") + '<div class="about-grid">' +
      '<div class="prose">' + md(site.about) + "</div>" +
      (skills ? '<div class="skills">' + skills + "</div>" : "") + "</div></section>";
  }

  function projectCard(p, i) {
    const cover = p.cover
      ? '<img src="' + href(p.cover) + '" alt="" loading="lazy">'
      : '<div class="cover-fallback" aria-hidden="true">' + esc((p.title || "?").slice(0, 1)) + "</div>";
    return '<a class="card" href="project.html?id=' + encodeURIComponent(p.id) + '" data-cat="' + esc(p.category || "") + '">' +
      '<div class="card-cover">' + cover + (p.featured ? '<span class="pill">Featured</span>' : "") + "</div>" +
      '<div class="card-body">' +
        '<p class="meta">' + esc([p.category, p.date].filter(Boolean).join(", ")) + "</p>" +
        "<h3>" + esc(p.title) + "</h3>" +
        "<p>" + esc(p.summary) + "</p>" +
        '<ul class="tags">' + list(p.tags).slice(0, 5).map((t) => "<li>" + esc(t) + "</li>").join("") + "</ul>" +
      "</div></a>";
  }

  function sectionProjects(projects) {
    const items = visible(projects).map((p, i) => ({ p, i }))
      .sort((a, b) => (b.p.featured ? 1 : 0) - (a.p.featured ? 1 : 0) || a.i - b.i).map((x) => x.p);
    if (!items.length) return "";
    const cats = [...new Set(items.map((p) => p.category).filter(Boolean))];
    const filters = cats.length > 1
      ? '<div class="filters" role="group" aria-label="Filter projects"><span class="filter-glide" aria-hidden="true"></span>' +
        '<button type="button" class="on" aria-pressed="true" data-f="*">All</button>' +
        cats.map((c) => '<button type="button" aria-pressed="false" data-f="' + esc(c) + '">' + esc(c) + "</button>").join("") + "</div>"
      : "";
    return '<section id="projects" class="section">' + head("Projects", items.length + " projects from work, university and the robotics lab.") + filters +
      '<div class="grid">' + items.map(projectCard).join("") + "</div></section>";
  }

  // AnimatedBackground pattern: one highlight glides to the chosen filter
  function wireFilters() {
    const box = document.querySelector(".filters");
    if (!box) return;
    const glide = box.querySelector(".filter-glide");
    const moveTo = (b) => {
      glide.style.setProperty("--x", b.offsetLeft + "px");
      glide.style.setProperty("--w", b.offsetWidth + "px");
      glide.style.setProperty("--y", b.offsetTop + "px");
      glide.style.setProperty("--h", b.offsetHeight + "px");
    };
    const buttons = box.querySelectorAll("button");
    buttons.forEach((b) => b.addEventListener("click", () => {
      buttons.forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
      moveTo(b);
      const f = b.dataset.f;
      document.querySelectorAll(".grid .card").forEach((c) => { c.hidden = !(f === "*" || c.dataset.cat === f); });
    }));
    const settle = () => moveTo(box.querySelector("button.on"));
    settle();
    addEventListener("resize", settle);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
  }

  function sectionPubs(pubs) {
    const items = visible(pubs);
    if (!items.length) return "";
    return '<section id="publications" class="section">' + head("Publications") + '<ol class="pubs">' +
      items.map((p) => {
        const link = p.url || p.file;
        const title = link ? '<a href="' + href(link) + '"' + linkAttrs(link) + ">" + esc(p.title) + "</a>" : esc(p.title);
        const extra = p.url && p.file ? ' <a class="pdf-link" href="' + href(p.file) + '" target="_blank" rel="noopener">PDF</a>' : "";
        return '<li><span class="pub-year">' + esc(p.year) + "</span><div>" +
          '<p class="pub-title">' + title + "</p>" +
          '<p class="pub-meta">' + esc(p.authors) + (p.venue ? ". <em>" + esc(p.venue) + "</em>" : "") + (p.type ? ". " + esc(p.type) : "") + extra + "</p></div></li>";
      }).join("") + "</ol></section>";
  }

  function ladder(items, body) {
    return '<div class="ladder">' + items.map((e) =>
      '<div class="rung"><p class="rung-period">' + esc(e.period) + "</p>" + CONTACT +
      '<div class="rung-body">' + body(e) + "</div></div>").join("") + "</div>";
  }

  function sectionExperience(exp) {
    const items = visible(exp);
    if (!items.length) return "";
    return '<section id="experience" class="section">' + head("Experience", "Drawn as a ladder-logic rung for each role.") +
      ladder(items, (e) => "<h3>" + esc(e.role) + '</h3><p class="rung-org">' + esc(e.org) + "</p>" +
        (list(e.points).length ? "<ul>" + e.points.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>" : "")) +
      "</section>";
  }

  function sectionEducation(edu) {
    const items = visible(edu);
    if (!items.length) return "";
    return '<section id="education" class="section">' + head("Education") +
      ladder(items, (e) => "<h3>" + esc(e.degree) + '</h3><p class="rung-org">' + esc(e.org) + "</p>" +
        (e.note ? "<p>" + esc(e.note) + "</p>" : "")) +
      "</section>";
  }

  // Contact form — sent by Web3Forms to your inbox, so no email address appears on the site.
  const FORM_ENDPOINT = "https://api.web3forms.com/submit";
  const formKey = (site) => {
    const k = String((site.contact_form || {}).access_key || "").trim();
    return /^[0-9a-f-]{20,}$/i.test(k) ? k : "";
  };

  function sectionContact(site) {
    const cf = site.contact_form || {};
    const key = formKey(site);
    const intro = cf.intro || "Send me a message and I'll reply by email.";
    const form = key
      ? '<form class="cform" id="cform" novalidate>' +
          '<div class="cf-row">' +
            '<label class="cf-field"><span>Name</span><input name="name" autocomplete="name" required maxlength="100"></label>' +
            '<label class="cf-field"><span>Email</span><input name="email" type="email" autocomplete="email" required maxlength="200"></label>' +
          "</div>" +
          '<label class="cf-field"><span>Subject <i>(optional)</i></span><input name="topic" maxlength="150" placeholder="e.g. Controls Engineer role at …"></label>' +
          '<label class="cf-field"><span>Message</span><textarea name="message" rows="6" required minlength="10" maxlength="5000"></textarea></label>' +
          // honeypot: humans never see or fill this
          '<label class="cf-hp" aria-hidden="true">Leave empty<input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off"></label>' +
          '<div class="cf-actions"><button class="btn" type="submit">Send message</button>' +
          '<p class="cf-status" role="status" aria-live="polite"></p></div>' +
        "</form>"
      : '<p class="cf-off">The contact form isn\'t switched on yet. Please message me on LinkedIn.</p>';
    return '<section id="contact" class="contact-band">' + peaksSvg("contact-peaks") +
      '<div class="wrap contact-grid"><div>' + head("Contact") + '<p class="contact-intro">' + esc(intro) + "</p>" +
      '<div class="socials">' + contactLinks(site.contact) + "</div></div>" + form + "</div></section>";
  }

  function wireContact(site) {
    const form = document.getElementById("cform");
    if (!form) return;
    const started = Date.now();
    const status = form.querySelector(".cf-status");
    const btn = form.querySelector("button[type=submit]");
    const say = (msg, kind) => { status.textContent = msg; status.className = "cf-status" + (kind ? " " + kind : ""); };
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = form.elements;
      const name = f.name.value.trim(), email = f.email.value.trim(), msg = f.message.value.trim();
      if (!name || !email || !msg) return say("Please fill in your name, email and message.", "err");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say("Please check your email address.", "err");
      if (msg.length < 10) return say("Your message looks a little short.", "err");
      if (f.botcheck.checked || Date.now() - started < 3000) return say("Thanks, message sent.", "ok"); // quietly drop bots
      btn.disabled = true; say("Sending…");
      try {
        const res = await fetch(FORM_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            access_key: formKey(site),
            subject: "Portfolio message: " + (f.topic.value.trim() || "from " + name),
            from_name: "Portfolio contact form",
            name: name, email: email, message: msg, botcheck: false
          })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) { form.reset(); say("Thanks, " + name.split(" ")[0] + ". Your message has been sent and I'll reply by email.", "ok"); }
        else if (res.status === 429) say("Too many messages just now. Please try again in a few minutes.", "err");
        else say("That didn't send. Please try again, or message me on LinkedIn.", "err");
      } catch (err) {
        say("Couldn't connect. Check your internet connection and try again, or message me on LinkedIn.", "err");
      }
      btn.disabled = false;
    });
  }

  /* ---------- PROJECT PAGE ---------- */
  function mediaItem(m) {
    const cap = m.caption ? "<figcaption>" + esc(m.caption) + "</figcaption>" : "";
    switch (m.type) {
      case "image":
        return '<figure class="m-image"><button class="zoom" type="button" data-src="' + href(m.src) + '" data-cap="' + esc(m.caption) + '" aria-label="Enlarge: ' + esc(m.caption || "image") + '"><img src="' + href(m.src) + '" alt="' + esc(m.caption) + '" loading="lazy"></button>' + cap + "</figure>";
      case "video":
        return '<figure class="m-wide"><video controls preload="metadata" src="' + href(m.src) + '"' + (m.poster ? ' poster="' + href(m.poster) + '"' : "") + "></video>" + cap + "</figure>";
      case "youtube":
        return '<figure class="m-wide"><div class="ratio"><iframe src="https://www.youtube-nocookie.com/embed/' + esc(String(m.id || "").replace(/[^\w-]/g, "")) + '" title="' + esc(m.caption || "Video") + '" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>' + cap + "</figure>";
      case "pdf":
        return '<figure class="m-wide"><div class="pdf"><iframe src="' + href(m.src) + '" title="' + esc(m.caption || "PDF") + '" loading="lazy"></iframe></div>' +
          "<figcaption>" + esc(m.caption || "Document") + '. <a href="' + href(m.src) + '" target="_blank" rel="noopener">Open the PDF</a></figcaption></figure>';
      default:
        return "";
    }
  }

  function renderProject(site, projects) {
    const id = new URLSearchParams(location.search).get("id");
    const all = visible(projects);
    const idx = all.findIndex((x) => String(x.id) === id);
    const p = all[idx];
    if (!p) {
      app.innerHTML = '<div class="wrap"><div class="error"><h2>Project not found</h2><p><a href="./#projects">Back to all projects</a></p></div></div>';
      return;
    }
    document.title = p.title + " — " + site.name;
    const prev = all[idx - 1], next = all[idx + 1];

    app.innerHTML =
      '<header class="project-hero">' +
        '<div class="aurora" aria-hidden="true"></div>' +
        '<div class="wrap project-head">' +
          '<p class="meta">' + esc([p.category, p.date].filter(Boolean).join(", ")) + "</p>" +
          '<h1 id="project-title">' + esc(p.title) + "</h1>" +
          '<p class="lead">' + esc(p.summary) + "</p>" +
          '<dl class="project-facts">' +
            (p.role ? "<div><dt>My role</dt><dd>" + esc(p.role) + "</dd></div>" : "") +
            (p.team ? "<div><dt>Team</dt><dd>" + esc(p.team) + "</dd></div>" : "") +
          "</dl>" +
          '<ul class="tags">' + list(p.tags).map((t) => "<li>" + esc(t) + "</li>").join("") + "</ul>" +
          (list(p.links).length ? '<div class="hero-actions">' + p.links.map((l, i) =>
            '<a class="btn' + (i ? " btn-ghost" : "") + '" href="' + href(l.url) + '"' + linkAttrs(l.url) + ">" + esc(l.label) + "</a>").join("") + "</div>" : "") +
        "</div>" + wavesSvg("hero-waves small") +
      "</header>" +
      '<article class="wrap project">' +
        (p.details ? '<section class="section">' + head("About this project") + '<div class="prose">' + md(p.details) + "</div></section>" : "") +
        (list(p.media).length ? '<section class="section">' + head("Photos, video and documents") + '<div class="gallery">' + p.media.map(mediaItem).join("") + "</div></section>" : "") +
        '<nav class="pager" aria-label="More projects">' +
          (prev ? '<a href="project.html?id=' + encodeURIComponent(prev.id) + '"><small>Previous</small>' + esc(prev.title) + "</a>" : "<span></span>") +
          (next ? '<a class="next" href="project.html?id=' + encodeURIComponent(next.id) + '"><small>Next</small>' + esc(next.title) + "</a>" : "<span></span>") +
        "</nav>" +
      "</article>";
    textEffect(document.getElementById("project-title"), 0.05);
    wireLightbox();
  }

  function wireLightbox() {
    const lb = document.getElementById("lightbox");
    if (!lb) return;
    const img = lb.querySelector("img"), cap = lb.querySelector(".lb-cap"), closeBtn = lb.querySelector(".lb-close");
    let opener = null;
    const close = () => { lb.hidden = true; img.src = ""; if (opener) opener.focus(); };
    document.querySelectorAll(".zoom").forEach((b) => b.addEventListener("click", () => {
      opener = b;
      img.src = b.dataset.src; img.alt = b.dataset.cap || ""; cap.textContent = b.dataset.cap || ""; lb.hidden = false;
      closeBtn.focus();
    }));
    lb.addEventListener("click", (e) => { if (e.target !== img) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !lb.hidden) close(); });
  }

  /* ---------- boot ---------- */
  (async function () {
    try {
      const [site, projects, pubs] = await Promise.all([
        loadYaml("content/site.yml", true),
        loadYaml("content/projects.yml", false),
        loadYaml("content/publications.yml", false)
      ]);
      initTheme(site);
      chrome(site);
      scrollProgress();
      if (page === "project") renderProject(site, projects);
      else renderHome(site, projects, pubs);
      if (location.hash) { const t = document.querySelector(location.hash); if (t) t.scrollIntoView(); }
    } catch (err) {
      showError(err);
    }
  })();
})();
