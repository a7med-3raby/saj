/* SAJ — Your Knowledge Space
   Single-page study app. Renders each tab as an HTML string into #app. */

(function () {
  "use strict";

  const DATA = window.SAJ_DATA;
  const CATALOG = DATA.catalog || [];
  const STORE_KEY = "saj_knowledge_space_v1";

  const POINTS_PER_MODULE = 20;
  const POINTS_PER_CORRECT = 15;
  const HIGH_SCORE_BONUS = 25;
  const OPTION_KEYS = ["أ", "ب", "ج", "د"];

  // The two subjects that already have content; everything else in CATALOG is a placeholder.
  const SUBJECTS_UI = {
    "mental-health": { short: "الصحة النفسية", title: "الصحة النفسية", accent: "mh", unit: "وحدات" },
    philosophy: { short: "الأصول الفلسفية", title: "الأصول الفلسفية للتربية", accent: "phil", unit: "فصول" },
  };

  // Every icon shares the same stroke style; only the paths differ.
  const icon = (paths, strokeWidth = 1.75) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

  const ICONS = {
    home: icon('<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/>'),
    book: icon('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>'),
    layers: icon('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>'),
    checkSquare: icon('<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'),
    search: icon('<circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/>'),
    sun: icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'),
    moon: icon('<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'),
    arrowRight: icon('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>'),
    arrowLeft: icon('<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>'),
    chevronLeft: icon('<polyline points="15 18 9 12 15 6"/>'),
    clock: icon('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>'),
    check: icon('<polyline points="20 6 9 17 4 12"/>', 2),
    flag: icon('<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>'),
    calendar: icon('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>'),
  };

  /* ---------- Persistence ---------- */

  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORE_KEY));
      if (parsed && typeof parsed === "object") {
        return {
          completed: Array.isArray(parsed.completed) ? parsed.completed : [],
          points: Number(parsed.points) || 0,
          attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
          dark: Boolean(parsed.dark),
          track: ["all", "specialist", "teacher"].includes(parsed.track) ? parsed.track : "all",
        };
      }
    } catch (_) {
      // Storage can be blocked or corrupted; start fresh instead of breaking the app.
    }
    return { completed: [], points: 0, attempts: [], dark: false, track: "all" };
  }

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (_) {
      // Progress just won't persist (private mode, quota). Nothing else to do.
    }
  }

  /* ---------- Helpers ---------- */

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Fisher–Yates
  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function formatTime(sec) {
    const safe = Math.max(0, sec);
    const m = String(Math.floor(safe / 60)).padStart(2, "0");
    const s = String(safe % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function trackLabel(tracks) {
    if (tracks.length === 2) return "مشتركة";
    return tracks[0] === "specialist" ? "أخصائي تكنولوجيا" : "معلم حاسب آلي";
  }

  function examSummaryFor(item, track) {
    const exam = item.examByTrack[track];
    if (exam) return `${exam.day} ${exam.date}`;

    // Track "all": show one date if both tracks agree, otherwise both.
    const sp = item.examByTrack.specialist;
    const tc = item.examByTrack.teacher;
    if (sp && tc && sp.date === tc.date) return `${sp.day} ${sp.date}`;
    if (sp && tc) return `معلم: ${tc.date} · أخصائي: ${sp.date}`;
    const only = sp || tc;
    return only ? `${only.day} ${only.date}` : "";
  }

  function filterCatalogByTrack(track) {
    if (track === "all") return CATALOG.slice();
    return CATALOG.filter((item) => item.tracks.includes(track));
  }

  const modulesOf = (subjectId) => DATA.modules.filter((m) => m.subjectId === subjectId);
  const countDone = (mods) => mods.filter((m) => state.completed.includes(m.id)).length;

  /* ---------- State ---------- */

  const state = loadState();
  let currentTab = "home";
  let selectedSubject = "mental-health";
  let subjectsView = "modules"; // "modules" | "schedule"
  let activeModuleId = null;
  let activePlaceholderId = null;
  let moduleMode = "understand"; // "understand" | "memorize" | "test"
  let fcFilter = "all";
  let fcIdx = 0;
  let fcFlipped = false;

  const examConfig = { subject: "all", count: 10, minutes: 10 };
  let examSession = null;
  let examTimer = null;
  let examResult = null;

  let searchQuery = "";
  let searchSubject = "all";

  /* ---------- Chrome (theme, nav) ---------- */

  function applyTheme() {
    document.documentElement.classList.toggle("dark", state.dark);

    const toggle = document.getElementById("themeToggle");
    if (toggle) toggle.innerHTML = state.dark ? ICONS.sun : ICONS.moon;

    // The in-app toggle overrides the OS preference, so every theme-color tag gets the same value.
    const color = state.dark ? "#0e1116" : "#f7f7f5";
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute("content", color);
    });
  }

  function hydrateStaticIcons() {
    document.querySelectorAll("[data-icon]").forEach((el) => {
      const name = el.getAttribute("data-icon");
      if (ICONS[name]) el.innerHTML = ICONS[name];
    });
  }

  function syncNav() {
    const activeKey = ["module", "upcoming"].includes(currentTab) ? "subjects" : currentTab;
    document.querySelectorAll(".bnav-btn, .dnav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === activeKey);
    });
  }

  /* ---------- Actions (called from inline onclick handlers) ---------- */

  window.SAJ = {
    go(tab, opts = {}) {
      currentTab = tab;
      if (opts.subject) selectedSubject = opts.subject;
      if (opts.view) subjectsView = opts.view;
      if (opts.moduleId) {
        activeModuleId = opts.moduleId;
        moduleMode = opts.mode || "understand";
      }
      if (opts.placeholderId) activePlaceholderId = opts.placeholderId;
      syncNav();
      window.scrollTo({ top: 0, behavior: "instant" });
      render();
    },

    openCatalogItem(id) {
      const item = CATALOG.find((c) => c.id === id);
      if (!item) return;
      if (item.available) {
        window.SAJ.go("subjects", { subject: id, view: "modules" });
      } else {
        window.SAJ.go("upcoming", { placeholderId: id });
      }
    },

    setTrack(track) {
      state.track = track;
      saveState();
      render();
    },

    setSubject(subj) {
      selectedSubject = subj;
      subjectsView = "modules";
      render();
    },

    setSubjectsView(view) {
      subjectsView = view;
      render();
    },

    setModuleMode(mode) {
      moduleMode = mode;
      render();
    },

    toggleComplete(moduleId) {
      const idx = state.completed.indexOf(moduleId);
      if (idx >= 0) {
        state.completed.splice(idx, 1);
        // Take the points back, otherwise toggling would farm them.
        state.points = Math.max(0, state.points - POINTS_PER_MODULE);
      } else {
        state.completed.push(moduleId);
        state.points += POINTS_PER_MODULE;
      }
      saveState();
      render();
    },

    answerInline(qid, picked, correct) {
      const card = document.getElementById("mq-" + qid);
      if (!card) return;

      card.querySelectorAll(".option").forEach((el, i) => {
        el.disabled = true;
        if (i === correct) el.classList.add("correct");
        else if (i === picked) el.classList.add("wrong");
      });

      const q = DATA.questions.find((item) => item.id === qid);
      const box = document.getElementById("mq-exp-" + qid);
      if (!box || !q) return;

      const isRight = picked === correct;
      box.style.display = "block";
      box.className = "callout " + (isRight ? "mh" : "warn");
      box.innerHTML =
        `<span class="callout-label">${isRight ? "إجابة صحيحة" : "إجابة غير صحيحة"}</span>` +
        `${esc(q.explanationAr)}` +
        `<div class="muted" style="margin-top:6px;">المصدر: ${esc(q.sourceReference)}</div>`;
    },

    setFcFilter(filter) {
      fcFilter = filter;
      fcIdx = 0;
      fcFlipped = false;
      render();
    },

    flipCard() {
      fcFlipped = !fcFlipped;
      render();
    },

    stepCard(delta) {
      const cards = getFlashcards(fcFilter);
      if (!cards.length) return;
      fcIdx = (fcIdx + delta + cards.length) % cards.length;
      fcFlipped = false;
      render();
    },

    setExamConfig(key, value) {
      examConfig[key] = key === "subject" ? value : Number(value);
    },

    startExam() {
      const pool = DATA.questions.filter(
        (q) => examConfig.subject === "all" || q.subjectId === examConfig.subject
      );
      if (!pool.length) return;

      // Shuffle options per attempt, but remember where the right one ended up.
      const questions = shuffle(pool)
        .slice(0, examConfig.count)
        .map((q) => {
          const options = shuffle(q.optionsAr.map((text, orig) => ({ text, orig })));
          return {
            ...q,
            dispOptions: options.map((o) => o.text),
            dispCorrect: options.findIndex((o) => o.orig === q.correctIndex),
          };
        });

      examSession = {
        questions,
        cur: 0,
        answers: {},
        flags: {},
        remaining: examConfig.minutes * 60,
      };
      examResult = null;

      clearInterval(examTimer);
      examTimer = setInterval(() => {
        if (!examSession) {
          clearInterval(examTimer);
          return;
        }
        examSession.remaining -= 1;
        // Update the clock in place; a full render every second would reset scroll and focus.
        const timerEl = document.getElementById("timerVal");
        if (timerEl) timerEl.textContent = formatTime(examSession.remaining);
        if (examSession.remaining <= 0) window.SAJ.submitExam(true);
      }, 1000);

      render();
    },

    selectExamOption(index) {
      if (!examSession) return;
      examSession.answers[examSession.cur] = index;
      render();
    },

    toggleFlag() {
      if (!examSession) return;
      examSession.flags[examSession.cur] = !examSession.flags[examSession.cur];
      render();
    },

    jumpExam(index) {
      if (!examSession) return;
      examSession.cur = index;
      render();
    },

    submitExam(skipConfirm) {
      if (!examSession) return;
      if (!skipConfirm && !window.confirm("هل تريد تسليم الاختبار الآن؟")) return;
      clearInterval(examTimer);

      const { questions } = examSession;
      let correct = 0;
      const details = questions.map((q, i) => {
        const picked = examSession.answers[i];
        const ok = picked === q.dispCorrect;
        if (ok) correct += 1;
        return { q, picked, ok };
      });

      const accuracy = Math.round((correct / questions.length) * 100);
      const pts = correct * POINTS_PER_CORRECT + (accuracy >= 80 ? HIGH_SCORE_BONUS : 0);
      state.points += pts;
      state.attempts.unshift({
        date: new Date().toISOString(),
        subject: examConfig.subject,
        total: questions.length,
        correct,
        accuracy,
        pts,
      });
      saveState();

      examResult = { details, total: questions.length, correct, accuracy, pts };
      examSession = null;
      render();
    },

    clearExamResult() {
      examResult = null;
      render();
    },

    setSearchSubject(subj) {
      searchSubject = subj;
      render();
    },

    onSearchInput(val) {
      searchQuery = val;
      // Only swap the results; re-rendering the page would steal focus from the input.
      const box = document.getElementById("searchResults");
      if (box) box.innerHTML = renderSearchList();
    },
  };

  /* ---------- Shared view pieces ---------- */

  function getFlashcards(filter) {
    const out = [];
    for (const m of DATA.modules) {
      if (filter !== "all" && m.subjectId !== filter) continue;
      const memorize = m.memorize || {};

      for (const d of memorize.definitions || []) {
        out.push({
          moduleCode: m.code,
          moduleTitle: m.titleAr,
          front: d.termAr,
          frontEn: d.termEn || "",
          back: d.definitionAr,
          simple: d.simplifiedAr || "",
        });
      }
      for (const c of memorize.confusedConcepts || []) {
        out.push({
          moduleCode: m.code,
          moduleTitle: m.titleAr,
          front: `الفرق بين ${c.conceptA} و${c.conceptB}`,
          frontEn: "مقارنة مفاهيم متشابهة",
          back: c.differenceAr,
          simple: "",
        });
      }
    }
    return out;
  }

  // "All" plus one button per subject; `action` is the SAJ method to call with the chosen id.
  function renderSubjectFilter(current, action) {
    const options = [["all", "الكل"], ...Object.entries(SUBJECTS_UI).map(([id, ui]) => [id, ui.short])];
    return options
      .map(
        ([id, label]) =>
          `<button class="tab-btn ${current === id ? "active" : ""}" onclick="SAJ.${action}('${id}')">${label}</button>`
      )
      .join("");
  }

  function renderTrackTabs() {
    const countFor = (track) => CATALOG.filter((c) => c.tracks.includes(track)).length;
    const tab = (id, label, count) =>
      `<button class="tab-btn ${state.track === id ? "active" : ""}" onclick="SAJ.setTrack('${id}')">${label} (${count})</button>`;

    return `
      <div class="tabs" aria-label="اختيار الشعبة">
        ${tab("all", "الكل", CATALOG.length)}
        ${tab("specialist", "أخصائي تكنولوجيا", countFor("specialist"))}
        ${tab("teacher", "معلم حاسب آلي", countFor("teacher"))}
      </div>
    `;
  }

  function renderSubjectCard(subjectId, mods, doneCount) {
    const ui = SUBJECTS_UI[subjectId];
    const item = CATALOG.find((c) => c.id === subjectId);
    const percent = mods.length ? Math.round((doneCount / mods.length) * 100) : 0;
    const exam = item ? `امتحان ${examSummaryFor(item, state.track)} · ${item.examTime}` : "";

    return `
      <article class="subject-card">
        <div class="row-between">
          <span class="badge ${ui.accent}">متاحة الآن · ${mods.length} ${ui.unit}</span>
          <span class="muted">${doneCount} / ${mods.length}</span>
        </div>
        <div>
          <h3 class="subject-title">${ui.title}</h3>
          <p class="subject-meta">${esc(exam)}</p>
        </div>
        <div class="progress-track">
          <div class="progress-bar ${ui.accent}" style="width:${percent}%"></div>
        </div>
        <button class="btn btn-secondary btn-full" onclick="SAJ.openCatalogItem('${subjectId}')">فتح المادة</button>
      </article>
    `;
  }

  /* ---------- Views ---------- */

  function renderHome() {
    const stats = Object.keys(SUBJECTS_UI).map((id) => {
      const mods = modulesOf(id);
      return { id, mods, done: countDone(mods) };
    });
    const totalDone = stats.reduce((sum, s) => sum + s.done, 0);
    const avgAccuracy = state.attempts.length
      ? Math.round(state.attempts.reduce((sum, a) => sum + a.accuracy, 0) / state.attempts.length)
      : null;

    const visibleCatalog = filterCatalogByTrack(state.track);
    const availableCount = visibleCatalog.filter((c) => c.available).length;
    const upcoming = visibleCatalog.filter((c) => !c.available);

    return `
      <section class="page-head">
        <div class="eyebrow">SAJ · Your Knowledge Space</div>
        <h1 class="page-title">قسم تكنولوجيا التعليم — الفرقة الرابعة</h1>
        <p class="page-desc">محتوى منظم لشعبتي أخصائي تكنولوجيا ومعلم حاسب آلي. مادتان متاحتان بالكامل الآن (${DATA.modules.length} وحدة و${DATA.questions.length} سؤال MCQ)، وباقي مواد الجدول مجهّزة لاستقبال مادتها العلمية.</p>
      </section>

      <div class="metrics">
        <div class="metric">
          <div class="metric-val">${totalDone}/${DATA.modules.length}</div>
          <div class="metric-lbl">وحدات مكتملة</div>
        </div>
        <div class="metric">
          <div class="metric-val">${availableCount}/${visibleCatalog.length}</div>
          <div class="metric-lbl">مواد مفعّلة</div>
        </div>
        <div class="metric">
          <div class="metric-val">${avgAccuracy !== null ? avgAccuracy + "%" : "—"}</div>
          <div class="metric-lbl">متوسط الدقة</div>
        </div>
      </div>

      ${renderTrackTabs()}

      <div class="row-between" style="margin-bottom:10px;">
        <h2 class="section-title" style="margin:0;">المواد المتاحة الآن</h2>
        <button class="btn btn-secondary btn-sm" onclick="SAJ.go('subjects',{view:'schedule'})">${ICONS.calendar}<span>جدول الامتحانات</span></button>
      </div>

      <div class="subjects-grid">
        ${stats.map((s) => renderSubjectCard(s.id, s.mods, s.done)).join("")}
      </div>

      <div class="actions-row" style="margin-bottom:22px;">
        <button class="btn btn-primary" onclick="SAJ.go('exam')">${ICONS.checkSquare}<span>ابدأ اختبارًا</span></button>
        <button class="btn btn-secondary" onclick="SAJ.go('flashcards')">${ICONS.layers}<span>بطاقات الحفظ</span></button>
      </div>

      <div class="row-between" style="margin-bottom:10px;">
        <h2 class="section-title" style="margin:0;">باقي مواد الشعبة (قيد الإضافة)</h2>
        <span class="badge">${upcoming.length} مواد</span>
      </div>

      <div class="catalog-grid">
        ${upcoming
          .map(
            (c) => `
          <button class="upcoming-card" type="button" onclick="SAJ.openCatalogItem('${c.id}')">
            <div class="row-between" style="width:100%;">
              <span class="badge">${esc(trackLabel(c.tracks))}</span>
              <span class="badge warn">قيد الإضافة</span>
            </div>
            <h3 class="upcoming-title">${esc(c.titleAr)}</h3>
            <div class="upcoming-meta">
              <span>${esc(examSummaryFor(c, state.track))}</span>
              ${c.noteAr ? `<span>· ${esc(c.noteAr)}</span>` : ""}
            </div>
          </button>
        `
          )
          .join("")}
      </div>

      <div class="site-footer">SAJ — Your Knowledge Space. الفصل الدراسي الأول 2025/2026.</div>
    `;
  }

  function renderScheduleList() {
    const rows = [];
    for (const c of filterCatalogByTrack(state.track)) {
      const track = state.track === "all" ? (c.examByTrack.specialist ? "specialist" : "teacher") : state.track;
      const exam = c.examByTrack[track];
      if (!exam) continue;
      rows.push({ ...c, sortKey: exam.sort, day: exam.day, date: exam.date });
    }
    rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    return `
      <div class="callout">
        <span class="callout-label">جدول الامتحانات النظرية — 2025/2026</span>
        الزمن لجميع المواد: من <strong>1:00</strong> إلى <strong>2:30</strong>. اختر الشعبة بالأعلى لمشاهدة التواريخ الخاصة بها (مادة الكيانات والبيئات الافتراضية لها تاريخ مختلف بين الشعبتين).
      </div>
      <div class="sched-list">
        ${rows
          .map(
            (r) => `
          <button class="sched-row" type="button" onclick="SAJ.openCatalogItem('${r.id}')">
            <div class="sched-date">
              <div class="sched-day">${esc(r.day)}</div>
              <div class="sched-num">${esc(r.date)}</div>
            </div>
            <div style="flex:1;min-width:0;text-align:start;">
              <div class="module-name" style="margin-top:0;">${esc(r.titleAr)}</div>
              <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:4px;">
                <span class="badge ${r.available ? "ok" : "warn"}">${r.available ? "متاحة الآن" : "قيد الإضافة"}</span>
                <span class="muted">${esc(trackLabel(r.tracks))}</span>
                ${
                  state.track === "all" && r.id === "virtual-env"
                    ? '<span class="muted">· معلم: 2026/12/27</span>'
                    : ""
                }
              </div>
            </div>
            <span class="chev">${ICONS.chevronLeft}</span>
          </button>
        `
          )
          .join("")}
      </div>
    `;
  }

  function renderSubjects() {
    const mods = modulesOf(selectedSubject);
    const meta = DATA.subjects[selectedSubject];
    const isMh = selectedSubject === "mental-health";
    const showSchedule = subjectsView === "schedule";

    const subjectTab = (id) => {
      const active = !showSchedule && selectedSubject === id;
      return `<button class="tab-btn ${active ? "active" : ""}" onclick="SAJ.setSubject('${id}')">${SUBJECTS_UI[id].short} (${modulesOf(id).length})</button>`;
    };

    return `
      <section class="page-head">
        <div class="eyebrow">${showSchedule ? "Exam Schedule" : esc(meta.titleEn)}</div>
        <h1 class="page-title">${showSchedule ? "جدول الامتحانات والمواد" : esc(meta.titleAr)}</h1>
        <p class="page-desc">${
          showSchedule
            ? "جميع مواد الفرقة الرابعة لائحة حالية لشعبتي أخصائي تكنولوجيا ومعلم حاسب آلي."
            : esc(meta.taglineAr)
        }</p>
      </section>

      <div class="tabs">
        ${subjectTab("mental-health")}
        ${subjectTab("philosophy")}
        <button class="tab-btn ${showSchedule ? "active" : ""}" onclick="SAJ.setSubjectsView('schedule')">باقي المواد والجدول</button>
      </div>

      ${
        showSchedule
          ? renderTrackTabs() + renderScheduleList()
          : `
            <div class="callout ${isMh ? "warn" : "phil"}">
              <span class="callout-label">ملاحظة المصدر</span>
              ${esc(meta.sourceBadgeAr)}${
                isMh
                  ? " — أُعدّ هذا المحتوى كدليل دراسي أكاديمي استنادًا إلى مراجع موثوقة (WHO, APA, DSM-5-TR, Frankl)، وليس نسخة حرفية من أوراق التكليف، ولا يشجّع على التشخيص الذاتي."
                  : ""
              }
            </div>
            ${mods
              .map((m) => {
                const done = state.completed.includes(m.id);
                const qCount = DATA.questions.filter((q) => q.moduleId === m.id).length;
                return `
                  <button class="module-row" type="button" onclick="SAJ.go('module',{moduleId:'${m.id}',mode:'understand'})">
                    <div style="min-width:0;">
                      <div class="row" style="flex-wrap:wrap;gap:6px;">
                        <span class="module-code">${esc(m.code)}</span>
                        ${done ? '<span class="badge ok">مكتمل</span>' : ""}
                        <span class="muted">${m.estimatedMinutes} دقيقة · ${qCount} سؤال</span>
                      </div>
                      <div class="module-name">${esc(m.titleAr)}</div>
                      <div class="module-sub">${esc(m.subtitleAr || m.titleEn)}</div>
                    </div>
                    <span class="chev">${ICONS.chevronLeft}</span>
                  </button>
                `;
              })
              .join("")}
          `
      }
    `;
  }

  function renderUpcoming() {
    const item = CATALOG.find((c) => c.id === activePlaceholderId);
    if (!item) return renderHome();

    const examLines = [];
    if (item.examByTrack.specialist) {
      examLines.push(`أخصائي تكنولوجيا: ${item.examByTrack.specialist.day} ${item.examByTrack.specialist.date} (${item.examTime})`);
    }
    if (item.examByTrack.teacher) {
      examLines.push(`معلم حاسب آلي: ${item.examByTrack.teacher.day} ${item.examByTrack.teacher.date} (${item.examTime})`);
    }

    return `
      <div class="row-between" style="margin-bottom:14px;">
        <button class="btn btn-secondary btn-sm" onclick="SAJ.go('subjects',{view:'schedule'})">${ICONS.arrowRight}<span>الجدول والمواد</span></button>
        <span class="badge warn">قيد الإضافة</span>
      </div>

      <section class="page-head" style="padding-top:0;">
        <div class="eyebrow">${esc(item.titleEn)}</div>
        <h1 class="page-title">${esc(item.titleAr)}</h1>
        <p class="page-desc">${esc(item.summaryAr)}</p>
      </section>

      <div class="card">
        <h2 class="section-title">بيانات الامتحان</h2>
        <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px;">
          <span class="badge">${esc(trackLabel(item.tracks))}</span>
          ${item.noteAr ? `<span class="badge">${esc(item.noteAr)}</span>` : ""}
        </div>
        <ul class="clean-list" style="margin-top:0;">
          ${examLines.map((line) => `<li>${esc(line)}</li>`).join("")}
        </ul>
      </div>

      <div class="card">
        <h2 class="section-title">هيكل المحتوى المجهّز للمادة</h2>
        <p class="muted" style="margin:0;">بمجرد توفر المذكرة أو المادة العلمية، ستتم إضافة الأقسام التالية داخل هذه الصفحة بنفس أسلوب المادتين المفعّلتين:</p>
        <div class="plan-grid">
          <div class="plan-item">شرح منظم (فهم)</div>
          <div class="plan-item">تعريفات ومقارنات (حفظ)</div>
          <div class="plan-item">بنك أسئلة MCQ</div>
          <div class="plan-item">بطاقات مراجعة واختبار</div>
        </div>
      </div>

      <div class="actions-row">
        <button class="btn btn-primary" onclick="SAJ.openCatalogItem('mental-health')">الصحة النفسية</button>
        <button class="btn btn-secondary" onclick="SAJ.openCatalogItem('philosophy')">الأصول الفلسفية</button>
      </div>
    `;
  }

  function renderModule() {
    const m = DATA.modules.find((item) => item.id === activeModuleId);
    if (!m) return renderSubjects();
    const done = state.completed.includes(m.id);
    const modQs = DATA.questions.filter((q) => q.moduleId === m.id);
    const accent = SUBJECTS_UI[m.subjectId].accent;

    let body = "";
    if (moduleMode === "understand") {
      body = `
        <div class="card">
          <h2 class="section-title">نظرة عامة</h2>
          <p class="body-text">${esc(m.understand.overviewAr)}</p>
        </div>
        ${(m.understand.sections || [])
          .map(
            (s, i) => `
          <article class="card">
            <div class="row" style="margin-bottom:6px;">
              <span class="badge ${accent}">${i + 1}</span>
              ${s.titleEn ? `<span class="muted">${esc(s.titleEn)}</span>` : ""}
            </div>
            <h3 class="section-title" style="margin-top:4px;">${esc(s.titleAr)}</h3>
            <p class="body-text">${esc(s.academicContentAr)}</p>
            ${
              s.egyptianExplanationAr
                ? `<div class="callout mh"><span class="callout-label">تبسيط المفهوم</span>${esc(s.egyptianExplanationAr)}</div>`
                : ""
            }
            ${
              (s.keyPointsAr || []).length
                ? `<ul class="clean-list">${s.keyPointsAr.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`
                : ""
            }
            ${
              s.practicalExampleAr
                ? `<div class="callout phil"><span class="callout-label">مثال تطبيقي</span>${esc(s.practicalExampleAr)}</div>`
                : ""
            }
          </article>
        `
          )
          .join("")}
        ${
          m.understand.conceptRelationshipsAr
            ? `<div class="card"><h2 class="section-title">العلاقات بين المفاهيم</h2><p class="body-text">${esc(m.understand.conceptRelationshipsAr)}</p></div>`
            : ""
        }
        ${
          (m.references || []).length
            ? `<div class="card"><h2 class="section-title">المصادر والمراجع</h2>${m.references
                .map(
                  (r) => `
                <div class="ref-item">
                  <strong>${esc(r.title)}</strong>${r.authorOrOrg ? ` — ${esc(r.authorOrOrg)}` : ""}
                  ${r.url ? `<br/><a class="ref-link" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)}</a>` : ""}
                </div>
              `
                )
                .join("")}</div>`
            : ""
        }
      `;
    } else if (moduleMode === "memorize") {
      const mem = m.memorize || {};
      body = `
        ${
          (mem.definitions || []).length
            ? `<h2 class="section-title">التعريفات الأساسية</h2>` +
              mem.definitions
                .map(
                  (d) => `
                <div class="card">
                  <div class="row-between" style="flex-wrap:wrap;">
                    <strong>${esc(d.termAr)}</strong>
                    ${d.termEn ? `<span class="muted">${esc(d.termEn)}</span>` : ""}
                  </div>
                  <p class="body-text">${esc(d.definitionAr)}</p>
                  ${d.simplifiedAr ? `<div class="callout" style="margin-bottom:0;">${esc(d.simplifiedAr)}</div>` : ""}
                </div>
              `
                )
                .join("")
            : ""
        }
        ${(mem.classifications || [])
          .map(
            (c) => `
          <div class="card">
            <h3 class="section-title">${esc(c.titleAr)}</h3>
            <ul class="clean-list">${(c.items || []).map((it) => `<li>${esc(it)}</li>`).join("")}</ul>
          </div>
        `
          )
          .join("")}
        ${(mem.enumerations || [])
          .map(
            (e) => `
          <div class="card">
            <h3 class="section-title">${esc(e.titleAr)}</h3>
            <ul class="clean-list">${(e.items || []).map((it) => `<li>${esc(it)}</li>`).join("")}</ul>
          </div>
        `
          )
          .join("")}
        ${(mem.comparisons || [])
          .map(
            (cmp) => `
          <div class="card">
            <h3 class="section-title">${esc(cmp.titleAr)}</h3>
            <div class="table-wrap">
              <table class="cmp">
                <thead><tr>${(cmp.headers || []).map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
                <tbody>${(cmp.rows || [])
                  .map((r) => `<tr>${r.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`)
                  .join("")}</tbody>
              </table>
            </div>
          </div>
        `
          )
          .join("")}
        ${
          (mem.confusedConcepts || []).length
            ? `<h2 class="section-title">فروق مهمة للامتحان</h2>` +
              mem.confusedConcepts
                .map(
                  (c) => `
                <div class="card">
                  <div style="font-weight:700;font-size:14px;color:var(--warn);margin-bottom:4px;">${esc(c.conceptA)} — ${esc(c.conceptB)}</div>
                  <p class="body-text" style="margin-bottom:0;">${esc(c.differenceAr)}</p>
                </div>
              `
                )
                .join("")
            : ""
        }
        ${
          (mem.examTipsAr || []).length
            ? `<div class="callout warn"><span class="callout-label">نقاط تركيز للامتحان</span><ul class="clean-list">${mem.examTipsAr
                .map((t) => `<li style="color:var(--ink);">${esc(t)}</li>`)
                .join("")}</ul></div>`
            : ""
        }
      `;
    } else {
      body = modQs.length
        ? modQs
            .map(
              (q, qi) => `
            <div class="card" id="mq-${q.id}">
              <div class="row-between" style="margin-bottom:8px;">
                <span class="badge">سؤال ${qi + 1}</span>
                <span class="badge ${q.verificationStatus === "verified" ? "ok" : "warn"}">${
                  q.verificationStatus === "verified" ? "موثّق" : "قيد المراجعة"
                }</span>
              </div>
              <div style="font-weight:600;font-size:14.5px;line-height:1.7;margin-bottom:12px;">${esc(q.questionAr)}</div>
              ${q.optionsAr
                .map(
                  (opt, oi) => `
                <button class="option" type="button" onclick="SAJ.answerInline('${q.id}',${oi},${q.correctIndex})">
                  <span class="opt-key">${OPTION_KEYS[oi]}</span>
                  <span>${esc(opt)}</span>
                </button>
              `
                )
                .join("")}
              <div id="mq-exp-${q.id}" style="display:none;margin-top:10px;"></div>
            </div>
          `
            )
            .join("")
        : `<div class="card muted">لا توجد أسئلة مضافة لهذه الوحدة بعد.</div>`;
    }

    return `
      <div class="row-between" style="margin-bottom:14px;">
        <button class="btn btn-secondary btn-sm" onclick="SAJ.go('subjects',{subject:'${m.subjectId}',view:'modules'})">${ICONS.arrowRight}<span>رجوع</span></button>
        <button class="btn ${done ? "btn-success" : "btn-secondary"} btn-sm" onclick="SAJ.toggleComplete('${m.id}')">${
          done ? ICONS.check + "<span>مكتمل</span>" : "<span>تحديد كمكتمل</span>"
        }</button>
      </div>

      <section class="page-head" style="padding-top:0;">
        <div class="eyebrow">${esc(m.code)} · ${esc(m.sourceLabelAr)}</div>
        <h1 class="page-title">${esc(m.titleAr)}</h1>
        <p class="page-desc">${esc(m.subtitleAr || m.titleEn)}</p>
      </section>

      ${m.disclaimerAr ? `<div class="callout warn">${esc(m.disclaimerAr)}</div>` : ""}

      <div class="tabs">
        <button class="tab-btn ${moduleMode === "understand" ? "active" : ""}" onclick="SAJ.setModuleMode('understand')">فهم</button>
        <button class="tab-btn ${moduleMode === "memorize" ? "active" : ""}" onclick="SAJ.setModuleMode('memorize')">حفظ</button>
        <button class="tab-btn ${moduleMode === "test" ? "active" : ""}" onclick="SAJ.setModuleMode('test')">اختبر (${modQs.length})</button>
      </div>

      ${body}
    `;
  }

  function renderFlashcards() {
    const cards = getFlashcards(fcFilter);
    if (fcIdx >= cards.length) fcIdx = 0;
    const c = cards[fcIdx];

    return `
      <section class="page-head">
        <div class="eyebrow">Active Recall</div>
        <h1 class="page-title">بطاقات المراجعة السريعة</h1>
        <p class="page-desc">تتضمن حاليًا بطاقات الصحة النفسية والأصول الفلسفية للتربية. اضغط على البطاقة لعرض الإجابة.</p>
      </section>

      <div class="tabs">${renderSubjectFilter(fcFilter, "setFcFilter")}</div>

      <div class="row-between" style="padding:0 2px;">
        <span class="muted">بطاقة ${fcIdx + 1} من ${cards.length}</span>
        <span class="badge">${esc(c.moduleCode)}</span>
      </div>

      <button class="flashcard ${fcFlipped ? "flipped" : ""}" type="button" onclick="SAJ.flipCard()">
        <span class="badge ${fcFlipped ? "mh" : ""}">${fcFlipped ? "الإجابة" : "المصطلح"}</span>
        <div class="fc-main">${fcFlipped ? esc(c.back) : esc(c.front)}</div>
        ${fcFlipped && c.simple ? `<div class="muted" style="max-width:520px;line-height:1.65;">${esc(c.simple)}</div>` : ""}
        ${!fcFlipped && c.frontEn ? `<div class="muted">${esc(c.frontEn)}</div>` : ""}
        <div class="muted" style="margin-top:16px;font-size:11.5px;">${esc(c.moduleTitle)}</div>
      </button>

      <div class="actions-row">
        <button class="btn btn-secondary" onclick="SAJ.stepCard(-1)">${ICONS.arrowRight}<span>السابقة</span></button>
        <button class="btn btn-primary" onclick="SAJ.stepCard(1)"><span>التالية</span>${ICONS.arrowLeft}</button>
      </div>
    `;
  }

  function renderExam() {
    if (examResult) return renderExamResult();
    if (examSession) return renderExamSession();
    return renderExamSetup();
  }

  function renderExamResult() {
    return `
      <div class="card" style="text-align:center;">
        <span class="badge ${examResult.accuracy >= 70 ? "ok" : "warn"}">نتيجة الاختبار</span>
        <div class="score-big">${examResult.accuracy}%</div>
        <p class="muted" style="margin:0 0 16px;">إجابات صحيحة: <strong>${examResult.correct}</strong> من <strong>${examResult.total}</strong> · +${examResult.pts} نقطة</p>
        <div class="actions-row">
          <button class="btn btn-primary" onclick="SAJ.clearExamResult()">اختبار جديد</button>
          <button class="btn btn-secondary" onclick="SAJ.clearExamResult();SAJ.go('home')">الرئيسية</button>
        </div>
      </div>

      <h2 class="section-title">مراجعة الإجابات</h2>
      ${examResult.details
        .map(
          (d, i) => `
        <div class="card" style="border-inline-start:3px solid ${d.ok ? "var(--ok)" : "var(--err)"};">
          <div class="row-between" style="margin-bottom:8px;">
            <span class="badge">سؤال ${i + 1}</span>
            <span class="badge ${d.ok ? "ok" : "err"}">${d.ok ? "صحيحة" : "خاطئة"}</span>
          </div>
          <div style="font-weight:600;font-size:14px;margin-bottom:8px;">${esc(d.q.questionAr)}</div>
          <div class="muted" style="margin-bottom:4px;">إجابتك: <strong style="color:var(--ink);">${
            d.picked !== undefined ? esc(d.q.dispOptions[d.picked]) : "لم يتم الاختيار"
          }</strong></div>
          <div style="font-size:13px;color:var(--ok);margin-bottom:8px;">الإجابة الصحيحة: <strong>${esc(
            d.q.dispOptions[d.q.dispCorrect]
          )}</strong></div>
          <div class="callout" style="margin:0;">${esc(d.q.explanationAr)}<div class="muted" style="margin-top:4px;">المصدر: ${esc(
            d.q.sourceReference
          )}</div></div>
        </div>
      `
        )
        .join("")}
    `;
  }

  function renderExamSession() {
    const es = examSession;
    const q = es.questions[es.cur];
    const picked = es.answers[es.cur];
    const flagged = Boolean(es.flags[es.cur]);
    const isLast = es.cur === es.questions.length - 1;

    return `
      <div class="card row-between" style="padding:12px 16px;">
        <strong style="font-size:14px;">السؤال ${es.cur + 1} من ${es.questions.length}</strong>
        <span class="badge ${es.remaining < 60 ? "err" : ""}">
          <span class="timer">${ICONS.clock}<span id="timerVal">${formatTime(es.remaining)}</span></span>
        </span>
      </div>

      <div class="card">
        <div class="row-between" style="margin-bottom:12px;">
          <span class="badge ${SUBJECTS_UI[q.subjectId].accent}">${SUBJECTS_UI[q.subjectId].short}</span>
          <button class="btn btn-sm ${flagged ? "btn-primary" : "btn-secondary"}" onclick="SAJ.toggleFlag()">
            ${ICONS.flag}<span>${flagged ? "مُعلّم للمراجعة" : "تعليم"}</span>
          </button>
        </div>
        <div style="font-weight:600;font-size:15px;line-height:1.75;margin-bottom:14px;">${esc(q.questionAr)}</div>
        ${q.dispOptions
          .map(
            (opt, i) => `
          <button class="option ${picked === i ? "selected" : ""}" type="button" onclick="SAJ.selectExamOption(${i})">
            <span class="opt-key">${OPTION_KEYS[i]}</span>
            <span>${esc(opt)}</span>
          </button>
        `
          )
          .join("")}
        <div class="actions-row" style="margin-top:14px;">
          <button class="btn btn-secondary" ${es.cur === 0 ? "disabled" : ""} onclick="SAJ.jumpExam(${es.cur - 1})">${ICONS.arrowRight}<span>السابق</span></button>
          ${
            isLast
              ? `<button class="btn btn-success" onclick="SAJ.submitExam(false)">تسليم الاختبار</button>`
              : `<button class="btn btn-primary" onclick="SAJ.jumpExam(${es.cur + 1})"><span>التالي</span>${ICONS.arrowLeft}</button>`
          }
        </div>
      </div>

      <div class="card">
        <div class="row-between">
          <span class="muted">خريطة الأسئلة</span>
          <button class="btn btn-danger btn-sm" onclick="SAJ.submitExam(false)">إنهاء وتسليم</button>
        </div>
        <div class="q-grid">
          ${es.questions
            .map((_, i) => {
              const cls = ["q-dot"];
              if (i === es.cur) cls.push("current");
              if (es.flags[i]) cls.push("flagged");
              else if (es.answers[i] !== undefined) cls.push("answered");
              return `<button class="${cls.join(" ")}" type="button" onclick="SAJ.jumpExam(${i})">${i + 1}</button>`;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  function renderExamSetup() {
    const countFor = (subjectId) => DATA.questions.filter((q) => q.subjectId === subjectId).length;
    const selected = (key, value) => (examConfig[key] === value ? "selected" : "");
    const numberOptions = (key, label) =>
      [5, 10, 15, 20, 30]
        .map((n) => `<option value="${n}" ${selected(key, n)}>${n} ${label}</option>`)
        .join("");

    const subjectOptions = Object.entries(SUBJECTS_UI)
      .map(([id, ui]) => `<option value="${id}" ${selected("subject", id)}>${ui.short} (${countFor(id)} سؤال)</option>`)
      .join("");

    return `
      <section class="page-head">
        <div class="eyebrow">Exam Simulator</div>
        <h1 class="page-title">محاكي الاختبارات</h1>
        <p class="page-desc">اختبار عشوائي مؤقت للمواد المفعّلة حاليًا مع تصحيح فوري وتفسير لكل سؤال.</p>
      </section>

      <div class="card">
        <div class="field">
          <label class="label" for="examSubj">المادة</label>
          <select id="examSubj" class="select" onchange="SAJ.setExamConfig('subject', this.value)">
            <option value="all" ${selected("subject", "all")}>المادتان المفعّلتان معًا (${DATA.questions.length} سؤال)</option>
            ${subjectOptions}
          </select>
        </div>

        <div class="actions-row" style="margin-bottom:14px;">
          <div>
            <label class="label" for="examCount">عدد الأسئلة</label>
            <select id="examCount" class="select" onchange="SAJ.setExamConfig('count', this.value)">
              ${numberOptions("count", "سؤال")}
            </select>
          </div>
          <div>
            <label class="label" for="examMinutes">المدة</label>
            <select id="examMinutes" class="select" onchange="SAJ.setExamConfig('minutes', this.value)">
              ${numberOptions("minutes", "دقيقة")}
            </select>
          </div>
        </div>

        <button class="btn btn-primary btn-full" onclick="SAJ.startExam()">ابدأ الاختبار</button>
      </div>

      ${
        state.attempts.length
          ? `<div class="card">
              <h2 class="section-title">سجل المحاولات</h2>
              ${state.attempts
                .slice(0, 5)
                .map((a) => {
                  const name = a.subject === "all" ? "اختبار شامل" : SUBJECTS_UI[a.subject].short;
                  return `
                <div class="row-between" style="padding:10px 0;border-bottom:1px solid var(--border);font-size:13.5px;">
                  <span>${name} (${a.correct}/${a.total})</span>
                  <span class="badge ${a.accuracy >= 70 ? "ok" : "warn"}">${a.accuracy}%</span>
                </div>
              `;
                })
                .join("")}
            </div>`
          : ""
      }
    `;
  }

  /* ---------- Search ---------- */

  // Counts how many query terms appear in the text; 0 means no match.
  function termScore(text, terms) {
    const hay = text.toLowerCase();
    return terms.reduce((score, term) => score + (hay.includes(term) ? 1 : 0), 0);
  }

  function runSearch(query, subjectId) {
    const clean = query.trim().toLowerCase();
    if (clean.length < 2) return [];
    const terms = clean.split(/\s+/).filter((t) => t.length >= 2);
    const hits = [];

    for (const m of DATA.modules) {
      if (subjectId !== "all" && m.subjectId !== subjectId) continue;
      const base = { moduleId: m.id, code: m.code, subjectId: m.subjectId, source: m.sourceLabelAr };

      for (const s of (m.understand && m.understand.sections) || []) {
        const score = termScore(`${s.titleAr} ${s.academicContentAr} ${s.egyptianExplanationAr || ""}`, terms);
        if (score > 0) {
          hits.push({
            ...base,
            score,
            title: s.titleAr,
            snippet: (s.egyptianExplanationAr || s.academicContentAr).slice(0, 210),
          });
        }
      }

      // Definitions get a small boost so a direct term match outranks a passing mention.
      for (const d of (m.memorize && m.memorize.definitions) || []) {
        const score = termScore(`${d.termAr} ${d.definitionAr} ${d.simplifiedAr || ""}`, terms);
        if (score > 0) {
          hits.push({
            ...base,
            score: score + 0.5,
            title: `تعريف: ${d.termAr}`,
            snippet: d.definitionAr.slice(0, 210),
          });
        }
      }
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, 10);
  }

  function renderSearchList() {
    if (searchQuery.trim().length < 2) {
      return `<div class="card muted" style="text-align:center;">ابحث بكلمة مثل: التوافق النفسي، العصاب، الاكتئاب، أفلاطون، جون لوك، جون ديوي.</div>`;
    }
    const results = runSearch(searchQuery, searchSubject);
    if (!results.length) {
      return `<div class="card muted" style="text-align:center;">لا توجد نتائج مطابقة لعبارة "${esc(searchQuery)}".</div>`;
    }
    return results
      .map(
        (r) => `
      <button class="module-row" type="button" style="display:block;" onclick="SAJ.go('module',{moduleId:'${r.moduleId}',mode:'understand'})">
        <div class="row-between" style="margin-bottom:6px;">
          <span class="badge ${SUBJECTS_UI[r.subjectId].accent}">${esc(r.code)}</span>
          <span class="muted">${esc(r.source)}</span>
        </div>
        <div class="module-name">${esc(r.title)}</div>
        <div class="module-sub">${esc(r.snippet)}...</div>
      </button>
    `
      )
      .join("");
  }

  function renderSearch() {
    return `
      <section class="page-head">
        <div class="eyebrow">Grounded Search</div>
        <h1 class="page-title">البحث الموثّق في المنهج</h1>
        <p class="page-desc">يبحث مباشرة داخل الوحدات والتعريفات المفعّلة ويعرض مقتطفات مرتبطة بمصدرها الأصلي.</p>
      </section>

      <div class="card">
        <input class="input" type="search" placeholder="اكتب مصطلحًا أو مفهومًا للبحث..." value="${esc(searchQuery)}" oninput="SAJ.onSearchInput(this.value)" />
        <div class="tabs" style="margin-top:12px;margin-bottom:0;">${renderSubjectFilter(searchSubject, "setSearchSubject")}</div>
      </div>

      <div id="searchResults">${renderSearchList()}</div>
    `;
  }

  /* ---------- Render + boot ---------- */

  const VIEWS = {
    home: renderHome,
    subjects: renderSubjects,
    upcoming: renderUpcoming,
    module: renderModule,
    flashcards: renderFlashcards,
    exam: renderExam,
    search: renderSearch,
  };

  function render() {
    const app = document.getElementById("app");
    const view = VIEWS[currentTab];
    if (app && view) app.innerHTML = view();
  }

  document.getElementById("themeToggle").addEventListener("click", () => {
    state.dark = !state.dark;
    applyTheme();
    saveState();
  });

  document.getElementById("dirToggle").addEventListener("click", (e) => {
    const wasRtl = document.documentElement.dir !== "ltr";
    document.documentElement.dir = wasRtl ? "ltr" : "rtl";
    e.currentTarget.textContent = wasRtl ? "RTL" : "LTR";
  });

  document.getElementById("brandLink").addEventListener("click", (e) => {
    e.preventDefault();
    window.SAJ.go("home");
  });

  document.querySelectorAll(".bnav-btn, .dnav-btn").forEach((btn) => {
    btn.addEventListener("click", () => window.SAJ.go(btn.dataset.tab));
  });

  hydrateStaticIcons();
  applyTheme();
  render();
})();
