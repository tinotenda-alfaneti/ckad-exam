/* ============================================================
   CKAD Prep — application engine
   Reads domain content from window.CKAD_DOMAINS (populated by
   the data/*.js files) and renders an interactive SPA driven by
   location.hash. Progress is persisted to localStorage; in-page
   UI state (open accordions, quiz selections, exercise inputs)
   lives in memory so it survives re-renders within a session.
   ============================================================ */

const DOMAINS = window.CKAD_DOMAINS || [];
const STORAGE_KEY = "ckadProgressV1";
const THEME_KEY = "ckadTheme";

/* ---------------- Progress persistence ---------------- */

function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (raw && raw.domains) return raw;
  } catch (e) { /* ignore corrupt data */ }
  return { domains: {} };
}
let progress = loadProgress();
function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}
function ensureDomainProgress(id) {
  if (!progress.domains[id]) {
    progress.domains[id] = { read: {}, quizBest: 0, exercises: {} };
  }
  return progress.domains[id];
}
function domainStats(domain) {
  const p = ensureDomainProgress(domain.id);
  const totalTopics = domain.topics.length;
  const readCount = Object.keys(p.read).filter((k) => p.read[k]).length;
  const readingPct = totalTopics ? Math.round((readCount / totalTopics) * 100) : 100;
  const quizPct = p.quizBest || 0;
  const totalEx = domain.exercises.length;
  const exCount = Object.keys(p.exercises).filter((k) => p.exercises[k]).length;
  const exPct = totalEx ? Math.round((exCount / totalEx) * 100) : 100;
  const overallPct = Math.round((readingPct + quizPct + exPct) / 3);
  return { readingPct, quizPct, exPct, overallPct, readCount, totalTopics, exCount, totalEx };
}
function overallProgress() {
  let totalWeight = 0, sum = 0;
  DOMAINS.forEach((d) => {
    const s = domainStats(d);
    sum += s.overallPct * d.weight;
    totalWeight += d.weight;
  });
  return totalWeight ? Math.round(sum / totalWeight) : 0;
}

/* ---------------- Ephemeral in-memory UI state ---------------- */

const openTopics = {};       // domainId -> Set(topicId)
const quizSessions = {};     // domainId -> { selections:{qIdx:optIdx}, submitted:bool }
const exerciseSessions = {}; // domainId -> { exId -> { value, checked, correct, showHint, showSolution, selected } }

function getOpenSet(domainId) {
  if (!openTopics[domainId]) openTopics[domainId] = new Set();
  return openTopics[domainId];
}
function getQuizSession(domainId) {
  if (!quizSessions[domainId]) quizSessions[domainId] = { selections: {}, submitted: false, score: 0 };
  return quizSessions[domainId];
}
function getExSessions(domainId) {
  if (!exerciseSessions[domainId]) exerciseSessions[domainId] = {};
  return exerciseSessions[domainId];
}
function getExSession(domainId, exId) {
  const bucket = getExSessions(domainId);
  if (!bucket[exId]) bucket[exId] = { value: "", checked: false, correct: false, showHint: false, showSolution: false, selected: null };
  return bucket[exId];
}

/* ---------------- Routing ---------------- */

function getRoute() {
  const hash = location.hash.replace(/^#\/?/, "");
  const parts = hash.split("/").filter(Boolean);
  if (parts.length === 0) return { page: "dashboard" };
  if (parts[0] === "resources") return { page: "resources" };
  if (parts[0] === "domain" && parts[1]) {
    return { page: "domain", domainId: parts[1], tab: parts[2] || "read" };
  }
  return { page: "dashboard" };
}
function domainById(id) {
  return DOMAINS.find((d) => d.id === id);
}

window.addEventListener("hashchange", renderAll);
window.addEventListener("DOMContentLoaded", () => {
  initTheme();
  if (!location.hash) location.hash = "#/dashboard";
  renderAll();
});

/* ---------------- Theme ---------------- */

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved) document.documentElement.setAttribute("data-theme", saved);
  document.getElementById("themeToggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") ||
      (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
  });
}

/* ---------------- Top-level render ---------------- */

function renderAll() {
  const route = getRoute();
  renderTopnav(route);
  renderSidebar(route);
  renderContent(route);
  requestAnimationFrame(() => window.scrollTo(0, 0));
}
function rerenderInPlace() {
  // Used after in-page actions (mark read, quiz submit, exercise check) —
  // keeps scroll position since the user is mid-interaction.
  const scrollY = window.scrollY;
  const route = getRoute();
  renderSidebar(route);
  renderContent(route);
  requestAnimationFrame(() => window.scrollTo(0, scrollY));
}

function renderTopnav(route) {
  document.querySelectorAll("#topnav a").forEach((a) => a.classList.remove("active"));
  const key = route.page === "domain" ? null : route.page;
  if (key) {
    const el = document.querySelector(`#topnav a[data-nav="${key}"]`);
    if (el) el.classList.add("active");
  }
}

function ringHtml(pct, size, caption) {
  const cls = size === "small" ? "ring small" : "ring";
  return `<div class="${cls}" style="--pct:${pct}">
    <div class="ring-inner">
      <div class="ring-pct">${pct}%</div>
      ${caption ? `<div class="ring-caption">${caption}</div>` : ""}
    </div>
  </div>`;
}
function barRow(label, pct) {
  return `<div class="pbar-row">
    <div class="pbar-label">${label}</div>
    <div class="pbar${pct >= 100 ? " good" : ""}"><i style="width:${pct}%"></i></div>
    <div class="pbar-pct">${pct}%</div>
  </div>`;
}

/* ---------------- Sidebar ---------------- */

function renderSidebar(route) {
  const sidebar = document.getElementById("sidebar");
  let html = `<div class="side-section-label">Exam Domains</div>`;
  DOMAINS.forEach((d) => {
    const s = domainStats(d);
    const active = route.page === "domain" && route.domainId === d.id;
    html += `<a class="side-domain${active ? " active" : ""}" href="#/domain/${d.id}/read">
      <div class="sd-top"><span>${d.title}</span><span class="sd-weight">${d.weight}%</span></div>
      <div class="mini-bar"><i style="width:${s.overallPct}%"></i></div>
    </a>`;
  });
  sidebar.innerHTML = html;
}

/* ---------------- Content dispatcher ---------------- */

function renderContent(route) {
  const el = document.getElementById("content");
  if (route.page === "dashboard") { el.innerHTML = dashboardHtml(); bindDashboard(); return; }
  if (route.page === "resources") { el.innerHTML = resourcesHtml(); return; }
  if (route.page === "domain") {
    const domain = domainById(route.domainId);
    if (!domain) { el.innerHTML = `<div class="card">Unknown domain.</div>`; return; }
    el.innerHTML = domainHtml(domain, route.tab);
    bindDomain(domain, route.tab);
    return;
  }
  el.innerHTML = `<div class="card">Not found.</div>`;
}

/* ================= DASHBOARD ================= */

function dashboardHtml() {
  const overall = overallProgress();
  return `
  <div class="card hero">
    ${ringHtml(overall, "big", "overall")}
    <div class="hero-text">
      <h1>Your CKAD Readiness</h1>
      <p>Track reading, quizzes, and hands-on exercises across all five exam domains. Progress is saved automatically in this browser.</p>
      <div style="margin-top:12px; display:flex; gap:10px;">
        <a class="btn primary" href="#/domain/${DOMAINS[0] ? DOMAINS[0].id : ""}/read">Continue studying</a>
        <button class="btn" id="resetProgressBtn">Reset progress</button>
      </div>
    </div>
  </div>

  <h2 style="font-size:1.1rem; margin:22px 0 12px;">Domains</h2>
  <div class="grid cols-2">
    ${DOMAINS.map((d) => {
      const s = domainStats(d);
      return `<a class="card domain-card" href="#/domain/${d.id}/read">
        <div class="dc-row">
          ${ringHtml(s.overallPct, "small")}
          <div class="dc-stats">
            <span class="weight-badge">${d.weight}% of exam</span>
            <h3>${d.title}</h3>
            ${barRow("Reading", s.readingPct)}
            ${barRow("Quiz", s.quizPct)}
            ${barRow("Exercises", s.exPct)}
          </div>
        </div>
      </a>`;
    }).join("")}
  </div>`;
}
function bindDashboard() {
  const btn = document.getElementById("resetProgressBtn");
  if (btn) btn.addEventListener("click", () => {
    if (confirm("Reset all saved progress (reading, quiz scores, exercises)? This cannot be undone.")) {
      progress = { domains: {} };
      saveProgress();
      Object.keys(quizSessions).forEach((k) => delete quizSessions[k]);
      Object.keys(exerciseSessions).forEach((k) => delete exerciseSessions[k]);
      rerenderInPlace();
    }
  });
}

/* ================= RESOURCES ================= */

function resourcesHtml() {
  const items = [
    { title: "Kubernetes Documentation", url: "https://kubernetes.io/docs/home/", desc: "The canonical reference for every concept, task, and API field. Almost every CKAD question maps to a page in the \"Concepts\" or \"Tasks\" sections." },
    { title: "kubectl Quick Reference", url: "https://kubernetes.io/docs/reference/kubectl/quick-reference/", desc: "Command cheat sheet — imperative commands are the fastest way to work during the timed exam." },
    { title: "kubectl Conventions & Cheat Sheet", url: "https://kubernetes.io/docs/reference/kubectl/cheatsheet/", desc: "Shortcuts, output formatting (-o yaml, --dry-run=client), and resource abbreviations (po, svc, deploy, ns...)." },
    { title: "CNCF Curriculum (GitHub)", url: "https://github.com/cncf/curriculum", desc: "The official, versioned exam domain/weighting breakdown published by the CNCF — the source for the domains on this site." },
    { title: "Killer.sh CKAD Simulator", url: "https://killer.sh", desc: "The official practice exam environment included with a CKAD exam purchase — closest thing to real exam conditions, including its difficulty curve." },
    { title: "Kubernetes API Reference", url: "https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.30/", desc: "Full field-by-field spec reference. Useful when you need an exact field name under time pressure." },
    { title: "Helm Documentation", url: "https://helm.sh/docs/", desc: "Official docs for the Helm package manager — covers charts, values, releases and the helm CLI used in the Deployment domain." },
    { title: "Kustomize Reference", url: "https://kubectl.docs.kubernetes.io/references/kustomize/", desc: "Patch/overlay reference for kustomization.yaml, used for environment-specific config without templating." },
    { title: "CKAD-exercises (dgkanatsios, GitHub)", url: "https://github.com/dgkanatsios/CKAD-exercises", desc: "A widely-used, MIT-licensed community drill book organized by domain — many of this site's imperative-command exercises are adapted from it. Great for extra repetition once you've worked through everything here." },
    { title: "CKAD-Practice-Questions (bbachi, GitHub)", url: "https://github.com/bbachi/CKAD-Practice-Questions", desc: "Community-written kubectl command drills organized by domain — a source for several of this site's exercises and quiz questions." },
    { title: "CKAD-Practice-Questions (SafeEHA, GitHub)", url: "https://github.com/SafeEHA/CKAD-Practice-Questions", desc: "Scenario-style practice questions. Note: per its own README, this fork's questions were collected from the free trial of killer.sh's paid CKAD Simulator — treat killer.sh itself as the authoritative, licensed source for that style of practice." },
  ];
  return `
  <div class="page-title"><h1>Resources</h1></div>
  <p class="page-blurb">Curated, official sources to go deeper than the summaries on this site. During the real exam you get access to kubernetes.io and the docs for Helm/Kustomize — practicing with them now builds the muscle memory to find things fast.</p>
  <div class="card">
    ${items.map((r) => `<div class="res-item">
      <h4><a href="${r.url}" target="_blank" rel="noopener">${r.title} ↗</a></h4>
      <p>${r.desc}</p>
    </div>`).join("")}
  </div>
  <div class="callout">Tip: the exam environment lets you open one extra browser tab to <code class="inline">kubernetes.io</code>, <code class="inline">helm.sh</code> and <code class="inline">kustomize.io</code> docs. Practice looking things up there instead of relying on memory alone.</div>
  `;
}

/* ================= DOMAIN PAGE ================= */

function domainHtml(domain, tab) {
  const s = domainStats(domain);
  return `
  <div class="page-title"><h1>${domain.title}</h1><span class="weight-badge">${domain.weight}% of exam</span></div>
  <p class="page-blurb">${domain.blurb}</p>

  <div class="tabs">
    <button class="tab-btn ${tab === "read" ? "active" : ""}" data-tab="read">Read (${s.readingPct}%)</button>
    <button class="tab-btn ${tab === "quiz" ? "active" : ""}" data-tab="quiz">Quiz (${s.quizPct}%)</button>
    <button class="tab-btn ${tab === "exercises" ? "active" : ""}" data-tab="exercises">Exercises (${s.exPct}%)</button>
  </div>

  <div id="domainTabBody">
    ${tab === "read" ? readTabHtml(domain, s) : tab === "quiz" ? quizTabHtml(domain, s) : exercisesTabHtml(domain, s)}
  </div>`;
}

function bindDomain(domain, tab) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      location.hash = `#/domain/${domain.id}/${btn.dataset.tab}`;
    });
  });
  if (tab === "read") bindReadTab(domain);
  else if (tab === "quiz") bindQuizTab(domain);
  else bindExercisesTab(domain);
}

/* ---------- Read tab ---------- */

function readTabHtml(domain, s) {
  const openSet = getOpenSet(domain.id);
  const p = ensureDomainProgress(domain.id);
  return `
  ${barRow("Reading progress", s.readingPct)}
  <div style="margin-top:16px;">
    ${domain.topics.map((t) => {
      const isOpen = openSet.has(t.id);
      const isRead = !!p.read[t.id];
      return `<div class="topic${isOpen ? " open" : ""}" data-topic="${t.id}">
        <div class="topic-head" data-toggle="${t.id}">
          <span class="topic-check${isRead ? " done" : ""}">${isRead ? "✓" : ""}</span>
          <span class="topic-title">${t.title}</span>
          <span class="topic-caret">▶</span>
        </div>
        <div class="topic-body">
          ${t.html}
          ${t.docs && t.docs.length ? `<div class="doc-links">
            <div class="dl-label">Official docs</div>
            ${t.docs.map((d) => `<a href="${d.url}" target="_blank" rel="noopener">${d.label}</a>`).join("")}
          </div>` : ""}
          <button class="mark-read-btn${isRead ? " done" : ""}" data-mark="${t.id}">${isRead ? "✓ Marked as read" : "Mark as read"}</button>
        </div>
      </div>`;
    }).join("")}
  </div>`;
}
function bindReadTab(domain) {
  document.querySelectorAll("[data-toggle]").forEach((headEl) => {
    headEl.addEventListener("click", () => {
      const id = headEl.dataset.toggle;
      const set = getOpenSet(domain.id);
      if (set.has(id)) set.delete(id); else set.add(id);
      rerenderInPlace();
    });
  });
  document.querySelectorAll("[data-mark]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.dataset.mark;
      const p = ensureDomainProgress(domain.id);
      p.read[id] = !p.read[id];
      saveProgress();
      getOpenSet(domain.id).add(id);
      rerenderInPlace();
    });
  });
}

/* ---------- Quiz tab ---------- */

function quizTabHtml(domain, s) {
  const session = getQuizSession(domain.id);
  const total = domain.quiz.length;
  if (total === 0) return `<p class="empty-hint">No quiz questions yet for this domain.</p>`;

  let resultHtml = "";
  if (session.submitted) {
    const pass = session.score >= 70;
    resultHtml = `<div class="quiz-result">
      <div class="score ${pass ? "pass" : "fail"}">${session.score}%</div>
      <div>${pass ? "Nice work — solid grasp of this domain." : "Review the explanations below, then retake."}</div>
    </div>`;
  }

  return `
  <div class="quiz-toolbar">
    <div class="pbar-row"><div class="pbar-label">Best score</div><div class="pbar good"><i style="width:${s.quizPct}%"></i></div><div class="pbar-pct">${s.quizPct}%</div></div>
    ${session.submitted ? `<button class="btn" id="retakeQuizBtn">Retake quiz</button>` : ""}
  </div>
  ${resultHtml}
  ${domain.quiz.map((q, i) => {
    const sel = session.selections[i];
    const graded = session.submitted;
    return `<div class="q-card${graded ? " graded" : ""}" data-qidx="${i}">
      <div class="q-num">Question ${i + 1} of ${total}</div>
      <div class="q-text">${q.q}</div>
      ${q.options.map((opt, oi) => {
        let cls = "q-opt";
        if (graded && oi === q.answer) cls += " correct";
        else if (graded && oi === sel && sel !== q.answer) cls += " incorrect";
        return `<label class="${cls}">
          <input type="radio" name="q-${domain.id}-${i}" value="${oi}" ${sel === oi ? "checked" : ""} ${graded ? "disabled" : ""}>
          <span>${opt}</span>
        </label>`;
      }).join("")}
      <div class="q-explain">${q.explain}</div>
    </div>`;
  }).join("")}
  <div style="margin-top:6px;">
    ${session.submitted ? "" : `<button class="btn primary" id="submitQuizBtn">Submit Quiz</button>`}
  </div>`;
}
function bindQuizTab(domain) {
  const session = getQuizSession(domain.id);
  document.querySelectorAll(".q-card input[type=radio]").forEach((input) => {
    input.addEventListener("change", (e) => {
      const card = e.target.closest(".q-card");
      const qi = Number(card.dataset.qidx);
      session.selections[qi] = Number(e.target.value);
    });
  });
  const submitBtn = document.getElementById("submitQuizBtn");
  if (submitBtn) submitBtn.addEventListener("click", () => {
    let correct = 0;
    domain.quiz.forEach((q, i) => { if (session.selections[i] === q.answer) correct++; });
    session.score = Math.round((correct / domain.quiz.length) * 100);
    session.submitted = true;
    const p = ensureDomainProgress(domain.id);
    p.quizBest = Math.max(p.quizBest || 0, session.score);
    saveProgress();
    rerenderInPlace();
  });
  const retakeBtn = document.getElementById("retakeQuizBtn");
  if (retakeBtn) retakeBtn.addEventListener("click", () => {
    quizSessions[domain.id] = { selections: {}, submitted: false, score: 0 };
    rerenderInPlace();
  });
}

/* ---------- Exercises tab ---------- */

function exercisesTabHtml(domain, s) {
  const p = ensureDomainProgress(domain.id);
  if (domain.exercises.length === 0) return `<p class="empty-hint">No exercises yet for this domain.</p>`;
  return `
  ${barRow("Exercises completed", s.exPct)}
  <div style="margin-top:16px;">
    ${domain.exercises.map((ex) => {
      const sess = getExSession(domain.id, ex.id);
      const done = !!p.exercises[ex.id];
      if (ex.type === "mc") return mcExerciseHtml(domain, ex, sess, done);
      return commandExerciseHtml(domain, ex, sess, done);
    }).join("")}
  </div>`;
}

function commandExerciseHtml(domain, ex, sess, done) {
  return `<div class="ex-card" data-ex="${ex.id}">
    <div class="ex-head">
      <span class="ex-title">${ex.title}</span>
      <span class="ex-badge${done ? " done" : ""}">${done ? "✓ Done" : "Not done"}</span>
    </div>
    <div class="ex-scenario">${ex.scenario}</div>
    <div class="ex-task">${ex.task}</div>
    <textarea class="ex-input" rows="${ex.rows || 2}" data-input="${ex.id}" placeholder="${ex.placeholder || "Type the command…"}"></textarea>
    <div class="ex-actions">
      <button class="btn primary" data-check="${ex.id}">Check</button>
      <button class="btn" data-hint="${ex.id}">${sess.showHint ? "Hide hint" : "Show hint"}</button>
      <button class="btn" data-solution="${ex.id}">${sess.showSolution ? "Hide solution" : "Show solution"}</button>
      ${!done ? `<button class="btn" data-markdone="${ex.id}">Mark complete manually</button>` : ""}
    </div>
    <div class="ex-feedback ${sess.checked ? "show" : ""} ${sess.correct ? "ok" : "no"}" data-feedback="${ex.id}">
      ${sess.checked ? (sess.correct ? "Correct — that matches an accepted solution." : (ex.matchMode === "all" ? "Not quite — some required fields are still missing. Check the hint, or compare with the solution." : "Not quite a match. Check the hint, or compare with the solution.")) : ""}
    </div>
    <div class="ex-solution ${sess.showHint ? "show" : ""}" data-hintbox="${ex.id}"><div class="callout">${ex.hint}</div></div>
    <div class="ex-solution ${sess.showSolution ? "show" : ""}" data-solbox="${ex.id}"><pre class="code-block">${ex.solution}</pre></div>
  </div>`;
}
function mcExerciseHtml(domain, ex, sess, done) {
  return `<div class="ex-card ex-mc" data-ex="${ex.id}">
    <div class="ex-head">
      <span class="ex-title">${ex.title}</span>
      <span class="ex-badge${done ? " done" : ""}">${done ? "✓ Done" : "Not done"}</span>
    </div>
    <div class="ex-scenario">${ex.scenario}</div>
    <div class="ex-task">${ex.task}</div>
    ${ex.options.map((opt, oi) => {
      let cls = "q-opt";
      if (sess.checked && oi === ex.answer) cls += " correct";
      else if (sess.checked && oi === sess.selected && sess.selected !== ex.answer) cls += " incorrect";
      return `<label class="${cls}">
        <input type="radio" name="ex-${domain.id}-${ex.id}" value="${oi}" ${sess.selected === oi ? "checked" : ""}>
        <span>${opt}</span>
      </label>`;
    }).join("")}
    <div class="ex-actions">
      <button class="btn primary" data-check="${ex.id}">Check</button>
    </div>
    <div class="ex-feedback ${sess.checked ? "show" : ""} ${sess.selected === ex.answer ? "ok" : "no"}" data-feedback="${ex.id}">
      ${sess.checked ? ex.explain : ""}
    </div>
  </div>`;
}

function bindExercisesTab(domain) {
  const bucket = getExSessions(domain.id);
  document.querySelectorAll("[data-input]").forEach((ta) => {
    const id = ta.dataset.input;
    ta.value = bucket[id] ? bucket[id].value : "";
    ta.addEventListener("input", () => { getExSession(domain.id, id).value = ta.value; });
  });
  document.querySelectorAll(".ex-mc input[type=radio]").forEach((input) => {
    input.addEventListener("change", (e) => {
      const card = e.target.closest(".ex-card");
      const id = card.dataset.ex;
      getExSession(domain.id, id).selected = Number(e.target.value);
    });
  });
  document.querySelectorAll("[data-check]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.check;
      const ex = domain.exercises.find((e) => e.id === id);
      const sess = getExSession(domain.id, id);
      sess.checked = true;
      if (ex.type === "mc") {
        sess.correct = sess.selected === ex.answer;
      } else {
        const val = (sess.value || "").trim();
        sess.correct = ex.matchMode === "all"
          ? ex.accept.every((pattern) => new RegExp(pattern, "i").test(val))
          : ex.accept.some((pattern) => new RegExp(pattern, "i").test(val));
      }
      if (sess.correct) {
        const p = ensureDomainProgress(domain.id);
        p.exercises[id] = true;
        saveProgress();
      }
      rerenderInPlace();
    });
  });
  document.querySelectorAll("[data-hint]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.hint;
      const sess = getExSession(domain.id, id);
      sess.showHint = !sess.showHint;
      rerenderInPlace();
    });
  });
  document.querySelectorAll("[data-solution]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.solution;
      const sess = getExSession(domain.id, id);
      sess.showSolution = !sess.showSolution;
      rerenderInPlace();
    });
  });
  document.querySelectorAll("[data-markdone]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.markdone;
      const p = ensureDomainProgress(domain.id);
      p.exercises[id] = true;
      saveProgress();
      rerenderInPlace();
    });
  });
}
