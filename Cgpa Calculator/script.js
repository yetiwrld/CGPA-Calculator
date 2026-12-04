/* =========================================================
   GradePoint — Student GPA & CGPA Calculator
   Vanilla JavaScript · LocalStorage persistence
   ========================================================= */

(function () {
  'use strict';

  /* ---------- Constants ---------- */
  const STORAGE_KEY = 'gradepoint.data.v1';
  const THEME_KEY = 'gradepoint.theme';
  const GRADE_POINTS = { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 };
  const LEVELS = ['100 Level', '200 Level', '300 Level', '400 Level', '500 Level', '600 Level'];
  const MAX_UNITS = 12;

  const VIEW_META = {
    dashboard: { title: 'Dashboard', subtitle: 'Your academic overview' },
    history: { title: 'Academic history', subtitle: 'Previous results and semester trends' },
    report: { title: 'Report', subtitle: 'Preview and print your academic report' },
    settings: { title: 'Settings', subtitle: 'Profile, appearance and stored data' }
  };
  const VALID_VIEWS = new Set(Object.keys(VIEW_META));

  /* ---------- Application state ---------- */
  let state;
  let currentView = 'dashboard';
  let editingCourseId = null;
  let lastAddedCourseId = null;
  let confirmAction = null;
  let promptAction = null;
  const numberAnimations = new WeakMap();

  /* ---------- Tiny DOM helpers ---------- */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[character]));
  }

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function cleanText(value, maxLength) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, maxLength);
  }

  function cleanCode(value) {
    return String(value == null ? '' : value)
      .trim()
      .replace(/\s+/g, ' ')
      .toUpperCase()
      .slice(0, 15);
  }

  function normalizeCode(value) {
    return cleanCode(value).replace(/\s/g, '');
  }

  function fmtNum(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '0';
    return Number.isInteger(number) ? String(number) : number.toFixed(1);
  }

  function fmtGpa(value) {
    return value == null || !Number.isFinite(value) ? '—' : value.toFixed(2);
  }

  function plural(count, singular, pluralWord) {
    return count === 1 ? singular : (pluralWord || singular + 's');
  }

  function classification(gpa) {
    if (gpa == null || !Number.isFinite(gpa)) return 'Not calculated';
    if (gpa >= 4.5) return 'First Class';
    if (gpa >= 3.5) return 'Second Class Upper';
    if (gpa >= 2.4) return 'Second Class Lower';
    if (gpa >= 1.5) return 'Third Class';
    if (gpa >= 1) return 'Pass';
    return 'Fail';
  }

  function shortSession(name) {
    const match = String(name).match(/(\d{4})\s*\/\s*(\d{2,4})/);
    if (match) {
      const second = match[2].length === 4 ? match[2].slice(2) : match[2];
      return match[1].slice(2) + '/' + second;
    }
    return String(name).slice(0, 7);
  }

  function semesterShort(name) {
    if (/first/i.test(name)) return 'S1';
    if (/second/i.test(name)) return 'S2';
    const cleaned = String(name).replace(/semester/ig, '').trim();
    return cleaned ? cleaned.slice(0, 3).toUpperCase() : 'SEM';
  }

  function currentAcademicYear() {
    const now = new Date();
    const start = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
    return start + '/' + (start + 1);
  }

  /* ---------- State factories ---------- */
  function makeSemester(name, courses) {
    return {
      id: uid(),
      name: name,
      courses: (courses || []).map((course) => ({
        id: uid(),
        code: cleanCode(course.code),
        title: cleanText(course.title, 80),
        units: Number(course.units),
        grade: course.grade
      }))
    };
  }

  function makeSession(name, semesters) {
    return { id: uid(), name: name, semesters: semesters };
  }

  function createEmptyState() {
    const year = currentAcademicYear();
    const first = makeSemester('First Semester');
    const second = makeSemester('Second Semester');
    const session = makeSession(year, [first, second]);

    return {
      version: 1,
      student: { name: '', matric: '', department: '', level: '100 Level' },
      sessions: [session],
      activeSessionId: session.id,
      activeSemesterId: first.id,
      isDemo: false
    };
  }

  function createDemoState() {
    const first2025 = makeSemester('First Semester', [
      { code: 'CSC 201', title: 'Computer Programming I', units: 3, grade: 'A' },
      { code: 'MTH 201', title: 'Mathematical Methods I', units: 3, grade: 'B' },
      { code: 'PHY 201', title: 'Mechanics and Properties of Matter', units: 3, grade: 'B' },
      { code: 'GST 201', title: 'Communication in English', units: 2, grade: 'A' },
      { code: 'CSC 203', title: 'Discrete Structures', units: 2, grade: 'B' }
    ]);
    const second2025 = makeSemester('Second Semester', [
      { code: 'CSC 202', title: 'Computer Programming II', units: 3, grade: 'A' },
      { code: 'MTH 202', title: 'Mathematical Methods II', units: 3, grade: 'B' },
      { code: 'STA 202', title: 'Probability and Statistics', units: 3, grade: 'B' },
      { code: 'GST 202', title: 'Philosophy and Logic', units: 2, grade: 'B' },
      { code: 'CSC 204', title: 'Data Structures and Algorithms', units: 3, grade: 'A' }
    ]);
    const first2026 = makeSemester('First Semester', [
      { code: 'CSC 301', title: 'Design and Analysis of Algorithms', units: 3, grade: 'A' },
      { code: 'CSC 303', title: 'Operating Systems', units: 3, grade: 'A' },
      { code: 'CSC 305', title: 'Database Management Systems', units: 3, grade: 'A' },
      { code: 'CSC 307', title: 'Software Engineering', units: 2, grade: 'B' },
      { code: 'GST 301', title: 'Entrepreneurship Studies', units: 2, grade: 'A' }
    ]);
    const second2026 = makeSemester('Second Semester');

    const session2025 = makeSession('2025/2026', [first2025, second2025]);
    const session2026 = makeSession('2026/2027', [first2026, second2026]);

    return {
      version: 1,
      student: {
        name: 'Adaeze Okafor',
        matric: 'CSC/2024/0148',
        department: 'Computer Science',
        level: '300 Level'
      },
      sessions: [session2025, session2026],
      activeSessionId: session2026.id,
      activeSemesterId: first2026.id,
      isDemo: true
    };
  }

  /* ---------- Persistence ---------- */
  function loadState() {
    let raw = null;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) raw = JSON.parse(stored);
    } catch (error) {
      raw = null;
    }

    if (!raw) return createDemoState();

    const normalized = normalizeState(raw);
    return normalized || createEmptyState();
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sessions)) return null;

    const sessions = [];

    raw.sessions.forEach((rawSession) => {
      if (!rawSession || typeof rawSession !== 'object') return;

      const semesters = [];
      const rawSemesters = Array.isArray(rawSession.semesters) ? rawSession.semesters : [];

      rawSemesters.forEach((rawSemester) => {
        if (!rawSemester || typeof rawSemester !== 'object') return;

        const courses = [];
        const rawCourses = Array.isArray(rawSemester.courses) ? rawSemester.courses : [];

        rawCourses.forEach((rawCourse) => {
          if (!rawCourse || typeof rawCourse !== 'object') return;

          const units = Number(rawCourse.units);
          const grade = typeof rawCourse.grade === 'string' ? rawCourse.grade.toUpperCase() : '';
          const code = cleanCode(rawCourse.code);
          const title = cleanText(rawCourse.title, 80);

          if (!code || !title) return;
          if (!Number.isInteger(units) || units < 1 || units > MAX_UNITS) return;
          if (!Object.prototype.hasOwnProperty.call(GRADE_POINTS, grade)) return;

          courses.push({
            id: typeof rawCourse.id === 'string' && rawCourse.id ? rawCourse.id : uid(),
            code: code,
            title: title,
            units: units,
            grade: grade
          });
        });

        semesters.push({
          id: typeof rawSemester.id === 'string' && rawSemester.id ? rawSemester.id : uid(),
          name: cleanText(rawSemester.name, 60) || 'Semester',
          courses: courses
        });
      });

      if (!semesters.length) semesters.push(makeSemester('First Semester'));

      sessions.push({
        id: typeof rawSession.id === 'string' && rawSession.id ? rawSession.id : uid(),
        name: cleanText(rawSession.name, 60) || 'Academic Session',
        semesters: semesters
      });
    });

    if (!sessions.length) return null;

    const studentRaw = raw.student && typeof raw.student === 'object' ? raw.student : {};
    const student = {
      name: cleanText(studentRaw.name, 60),
      matric: cleanText(studentRaw.matric, 30),
      department: cleanText(studentRaw.department, 60),
      level: LEVELS.includes(studentRaw.level) ? studentRaw.level : '100 Level'
    };

    let activeSession = sessions.find((session) => session.id === raw.activeSessionId);
    let activeSemester = null;

    sessions.forEach((session) => {
      const found = session.semesters.find((semester) => semester.id === raw.activeSemesterId);
      if (found) {
        activeSemester = found;
        activeSession = session;
      }
    });

    if (!activeSemester) {
      activeSession = activeSession || sessions[0];
      activeSemester = activeSession.semesters[0];
    }

    return {
      version: 1,
      student: student,
      sessions: sessions,
      activeSessionId: activeSession.id,
      activeSemesterId: activeSemester.id,
      isDemo: Boolean(raw.isDemo)
    };
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      toast('Changes could not be saved. Your browser storage may be full or unavailable.', 'error');
    }
  }

  /* ---------- Lookups and calculations ---------- */
  function locateSemester(semesterId) {
    for (const session of state.sessions) {
      const semester = session.semesters.find((item) => item.id === semesterId);
      if (semester) return { session: session, semester: semester };
    }
    return null;
  }

  function ensureActive() {
    if (!state.sessions.length) {
      const fresh = createEmptyState();
      state.sessions = fresh.sessions;
      state.activeSessionId = fresh.activeSessionId;
      state.activeSemesterId = fresh.activeSemesterId;
    }

    let location = locateSemester(state.activeSemesterId);

    if (!location) {
      const session = state.sessions[0];
      location = { session: session, semester: session.semesters[0] };
      state.activeSessionId = session.id;
      state.activeSemesterId = location.semester.id;
    } else if (state.activeSessionId !== location.session.id) {
      state.activeSessionId = location.session.id;
    }

    return location;
  }

  function computeSemester(semester) {
    let units = 0;
    let points = 0;
    let courses = 0;

    semester.courses.forEach((course) => {
      const point = GRADE_POINTS[course.grade];
      const courseUnits = Number(course.units);
      if (!Number.isFinite(courseUnits) || courseUnits <= 0 || point === undefined) return;
      units += courseUnits;
      points += courseUnits * point;
      courses += 1;
    });

    return {
      units: units,
      points: points,
      courses: courses,
      gpa: units > 0 ? points / units : null
    };
  }

  function computeSession(session) {
    let units = 0;
    let points = 0;
    let courses = 0;
    let gradedSemesters = 0;

    session.semesters.forEach((semester) => {
      const stats = computeSemester(semester);
      units += stats.units;
      points += stats.points;
      courses += stats.courses;
      if (stats.courses > 0) gradedSemesters += 1;
    });

    return {
      units: units,
      points: points,
      courses: courses,
      gradedSemesters: gradedSemesters,
      gpa: units > 0 ? points / units : null
    };
  }

  function allSemesters() {
    const result = [];
    state.sessions.forEach((session) => {
      session.semesters.forEach((semester) => {
        result.push({ session: session, semester: semester });
      });
    });
    return result;
  }

  function computeCumulative() {
    let units = 0;
    let points = 0;
    let completed = 0;
    let totalSemesters = 0;

    allSemesters().forEach((item) => {
      const stats = computeSemester(item.semester);
      units += stats.units;
      points += stats.points;
      totalSemesters += 1;
      if (stats.courses > 0) completed += 1;
    });

    return {
      units: units,
      points: points,
      completed: completed,
      totalSemesters: totalSemesters,
      gpa: units > 0 ? points / units : null
    };
  }

  /* ---------- Theme ---------- */
  function getTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyThemeUI(theme) {
    const toggle = $('#themeToggle');
    if (toggle) {
      const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
      toggle.setAttribute('aria-label', label);
      toggle.setAttribute('title', label);
    }

    $$('.theme-option').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.themeValue === theme));
    });

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#090D14' : '#F8FAFC');
  }

  function setTheme(theme, options) {
    const settings = options || {};
    const root = document.documentElement;

    root.classList.add('theme-transition');
    root.setAttribute('data-theme', theme);

    if (settings.persist !== false) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch (error) { /* Theme still applies for this session. */ }
    }

    applyThemeUI(theme);

    window.setTimeout(() => root.classList.remove('theme-transition'), 280);
  }

  /* ---------- Number animation ---------- */
  function animateNumber(element, value, decimals) {
    if (!element) return;

    const places = typeof decimals === 'number' ? decimals : 2;

    if (value == null || !Number.isFinite(value)) {
      if (numberAnimations.has(element)) {
        cancelAnimationFrame(numberAnimations.get(element));
        numberAnimations.delete(element);
      }
      element.textContent = '—';
      delete element.dataset.value;
      return;
    }

    const previousRaw = element.dataset.value;
    const previous = previousRaw !== undefined && previousRaw !== '' ? Number(previousRaw) : 0;
    element.dataset.value = String(value);

    if (numberAnimations.has(element)) {
      cancelAnimationFrame(numberAnimations.get(element));
      numberAnimations.delete(element);
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || !Number.isFinite(previous) || previous === value) {
      element.textContent = value.toFixed(places);
      return;
    }

    const start = performance.now();
    const duration = 520;

    function frame(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      element.textContent = (previous + (value - previous) * eased).toFixed(places);

      if (progress < 1) {
        numberAnimations.set(element, requestAnimationFrame(frame));
      } else {
        numberAnimations.delete(element);
        element.textContent = value.toFixed(places);
      }
    }

    numberAnimations.set(element, requestAnimationFrame(frame));
  }

  /* ---------- Toasts ---------- */
  function toast(message, type) {
    const kind = type || 'success';
    const container = $('#toastContainer');
    if (!container) return;

    const icons = {
      success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="m8.5 12.5 2.5 2.5 5-6"></path></svg>',
      error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16h.01"></path></svg>',
      info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8h.01"></path></svg>'
    };

    const element = document.createElement('div');
    element.className = 'toast toast--' + kind;
    element.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    element.innerHTML = (icons[kind] || icons.info) + '<span>' + esc(message) + '</span>';
    container.appendChild(element);

    while (container.children.length > 3) {
      container.firstElementChild.remove();
    }

    window.setTimeout(() => {
      element.classList.add('is-leaving');
      window.setTimeout(() => element.remove(), 220);
    }, 3600);
  }

  /* ---------- View switching ---------- */
  function setView(viewName, options) {
    const settings = options || {};
    const nextView = VALID_VIEWS.has(viewName) ? viewName : 'dashboard';
    currentView = nextView;

    $$('.nav-item').forEach((button) => {
      const active = button.dataset.view === nextView;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });

    $$('[data-view-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.viewPanel !== nextView;
    });

    const meta = VIEW_META[nextView];
    $('#viewTitle').textContent = meta.title;
    $('#viewSubtitle').textContent = meta.subtitle;
    document.title = meta.title + ' · GradePoint';

    if (nextView === 'settings') renderSettings();

    renderAll();

    if (settings.updateHash !== false) {
      try {
        history.replaceState(null, '', '#' + nextView);
      } catch (error) { /* file:// in some browsers can restrict this. */ }
    }

    closeSidebar();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ---------- Sidebar (mobile) ---------- */
  function openSidebar() {
    document.body.classList.add('sidebar-open');
    const backdrop = $('#sidebarBackdrop');
    if (backdrop) backdrop.hidden = false;
    const toggle = $('#menuToggle');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    document.body.classList.remove('sidebar-open');
    const backdrop = $('#sidebarBackdrop');
    if (backdrop) backdrop.hidden = true;
    const toggle = $('#menuToggle');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  /* ---------- Event wiring ---------- */
  function bindEvents() {
    $$('.nav-item').forEach((button) => {
      button.addEventListener('click', () => setView(button.dataset.view));
    });

    const themeToggle = $('#themeToggle');
    if (themeToggle) {
      themeToggle.addEventListener('click', () => {
        setTheme(getTheme() === 'dark' ? 'light' : 'dark');
      });
    }

    $$('.theme-option').forEach((button) => {
      button.addEventListener('click', () => {
        const theme = button.dataset.themeValue;
        if (theme !== getTheme()) {
          setTheme(theme);
          toast(theme === 'dark' ? 'Dark mode enabled.' : 'Light mode enabled.', 'info');
        }
      });
    });

    const menuToggle = $('#menuToggle');
    if (menuToggle) menuToggle.addEventListener('click', openSidebar);

    const sidebarBackdrop = $('#sidebarBackdrop');
    if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', closeSidebar);

    const semesterSelect = $('#semesterSelect');
    if (semesterSelect) {
      semesterSelect.addEventListener('change', () => {
        const location = locateSemester(semesterSelect.value);
        if (!location) return;
        state.activeSessionId = location.session.id;
        state.activeSemesterId = location.semester.id;
        persist();
        renderAll();
        toast('Active semester: ' + location.semester.name + '.', 'info');
      });
    }

    const manageButton = $('#manageSemestersBtn');
    if (manageButton) manageButton.addEventListener('click', openManageDialog);

    const addCourseButton = $('#addCourseBtn');
    if (addCourseButton) addCourseButton.addEventListener('click', () => openCourseDialog());

    const editProfileButton = $('#editProfileBtn');
    if (editProfileButton) {
      editProfileButton.addEventListener('click', () => {
        setView('settings');
        window.setTimeout(() => {
          const input = $('#profileName');
          if (input) input.focus();
        }, 120);
      });
    }

    const clearDemoButton = $('#clearDemoBtn');
    if (clearDemoButton) {
      clearDemoButton.addEventListener('click', () => {
        openConfirm({
          title: 'Start fresh?',
          description: 'Remove the sample records from this browser.',
          message: 'The sample student profile, academic sessions and courses will be removed. You can then enter your own details and results.',
          confirmLabel: 'Remove sample data',
          onConfirm: () => resetAllData('Sample data removed. You can start entering your own records.')
        });
      });
    }

    const courseForm = $('#courseForm');
    if (courseForm) courseForm.addEventListener('submit', handleCourseSubmit);

    ['courseCode', 'courseTitle', 'courseUnits', 'courseGrade'].forEach((id) => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('input', () => clearFieldError(id));
      input.addEventListener('change', () => clearFieldError(id));
    });

    const unitsInput = $('#courseUnits');
    const gradeInput = $('#courseGrade');
    if (unitsInput) unitsInput.addEventListener('input', updateQualityPreview);
    if (gradeInput) gradeInput.addEventListener('change', updateQualityPreview);

    const profileForm = $('#profileForm');
    if (profileForm) profileForm.addEventListener('submit', handleProfileSubmit);

    ['profileName', 'profileMatric', 'profileDepartment'].forEach((id) => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('input', () => clearFieldError(id));
    });

    const addSessionForm = $('#addSessionForm');
    if (addSessionForm) addSessionForm.addEventListener('submit', handleAddSession);

    const sessionNameInput = $('#sessionName');
    if (sessionNameInput) {
      sessionNameInput.addEventListener('input', () => {
        const error = $('#sessionError');
        if (error) {
          error.textContent = '';
          error.classList.remove('is-visible');
        }
        sessionNameInput.classList.remove('input-error');
      });
    }

    const manageBody = $('#manageBody');
    if (manageBody) manageBody.addEventListener('click', handleManageAction);

    const promptForm = $('#promptForm');
    if (promptForm) promptForm.addEventListener('submit', handlePromptSubmit);

    const promptInput = $('#promptInput');
    if (promptInput) {
      promptInput.addEventListener('input', () => {
        const error = $('#promptError');
        if (error) {
          error.textContent = '';
          error.classList.remove('is-visible');
        }
        promptInput.classList.remove('input-error');
      });
    }

    const confirmButton = $('#confirmBtn');
    if (confirmButton) {
      confirmButton.addEventListener('click', () => {
        const action = confirmAction;
        confirmAction = null;
        const dialog = $('#confirmDialog');
        if (dialog) dialog.close();
        if (typeof action === 'function') action();
      });
    }

    const printReportButton = $('#printReportBtn');
    if (printReportButton) printReportButton.addEventListener('click', printReport);

    const exportButton = $('#exportDataBtn');
    if (exportButton) exportButton.addEventListener('click', exportData);

    const resetButton = $('#resetDataBtn');
    if (resetButton) {
      resetButton.addEventListener('click', () => {
        openConfirm({
          title: 'Reset all data?',
          description: 'This action cannot be undone.',
          message: 'Your student profile, every academic session, all semesters and all course records will be permanently deleted from this browser. Your theme preference will be kept.',
          confirmLabel: 'Reset everything',
          onConfirm: () => resetAllData('All academic data has been reset.')
        });
      });
    }

    // One delegated listener for global actions.
    document.addEventListener('click', (event) => {
      const closeButton = event.target.closest('[data-close-dialog]');
      if (closeButton) {
        const dialog = closeButton.closest('dialog');
        if (dialog) dialog.close();
        return;
      }

      const viewLink = event.target.closest('[data-view-link]');
      if (viewLink) {
        setView(viewLink.dataset.viewLink);
        return;
      }

      const addButton = event.target.closest('[data-add-course]');
      if (addButton) {
        openCourseDialog();
        return;
      }

      const printButton = event.target.closest('[data-print-report]');
      if (printButton) {
        printReport();
        return;
      }

      const courseAction = event.target.closest('[data-course-action]');
      if (courseAction) {
        const courseId = courseAction.dataset.courseId;
        if (courseAction.dataset.courseAction === 'edit') openCourseDialog(courseId);
        if (courseAction.dataset.courseAction === 'delete') confirmDeleteCourse(courseId);
      }
    });

    // Clicking the backdrop closes a dialog.
    $$('dialog').forEach((dialog) => {
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });

      dialog.addEventListener('close', () => {
        if (dialog.id === 'courseDialog') {
          editingCourseId = null;
          clearCourseErrors();
        }
        if (dialog.id === 'promptDialog') promptAction = null;
        if (dialog.id === 'confirmDialog') confirmAction = null;
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && document.body.classList.contains('sidebar-open')) {
        closeSidebar();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024 && document.body.classList.contains('sidebar-open')) {
        closeSidebar();
      }
    });

    // Keep the browser's own print shortcut (Ctrl/Cmd + P) useful too.
    window.addEventListener('beforeprint', () => {
      const target = $('#printDocument');
      if (!target) return;
      target.innerHTML = computeCumulative().completed > 0 ? buildReportHTML() : '';
    });
  }

  /* ---------- Inline icon set ---------- */
  const ICONS = {
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"></path><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"></path><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"></path></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"></path><path d="m7 14 4-4 4 3 5-6"></path></svg>',
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>',
    cap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 10 12 5 2 10l10 5 10-5Z"></path><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"></path><path d="M22 10v6"></path></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"></path></svg>',
    idCard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"></rect><circle cx="8" cy="11" r="2"></circle><path d="M6 16c.5-1.4 1.6-2 2-2s1.5.6 2 2M14 10h4M14 14h3"></path></svg>',
    building: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M15 9h4a2 2 0 0 1 2 2v10"></path><path d="M9 7h2M9 11h2M9 15h2"></path></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 9 5-9 5-9-5 9-5Z"></path><path d="m3 12 9 5 9-5M3 17l9 5 9-5"></path></svg>'
  };

  /* ---------- Render everything ---------- */
  function renderAll() {
    ensureActive();
    renderSidebar();
    renderSemesterSelect();
    renderDashboard();
    renderHistory();
    renderReportPreview();
  }

  function renderSidebar() {
    const student = state.student;
    const name = student.name.trim();

    const initials = name
      ? name.split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join('').toUpperCase()
      : 'GP';

    $('#sidebarAvatar').textContent = initials || 'GP';
    $('#sidebarName').textContent = name || 'Your profile';
    $('#sidebarMatric').textContent = student.matric || 'Add your details';
  }

  function renderSemesterSelect() {
    const select = $('#semesterSelect');
    if (!select) return;

    select.innerHTML = state.sessions.map((session) => {
      const options = session.semesters.map((semester) => (
        '<option value="' + esc(semester.id) + '"' + (semester.id === state.activeSemesterId ? ' selected' : '') + '>' +
          esc(session.name + ' · ' + semester.name) +
        '</option>'
      )).join('');

      return '<optgroup label="' + esc(session.name) + '">' + options + '</optgroup>';
    }).join('');
  }

  function renderDashboard() {
    const location = ensureActive();
    const semester = location.semester;
    const session = location.session;
    const stats = computeSemester(semester);
    const cumulative = computeCumulative();

    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const firstName = state.student.name.trim().split(/\s+/)[0];

    $('#greeting').textContent = firstName ? greeting + ', ' + firstName : 'Welcome to GradePoint';
    $('#welcomeSub').textContent = firstName
      ? 'Here is how ' + session.name + ' is going so far.'
      : 'Add your profile and your first course to start tracking your results.';

    $('#demoBanner').hidden = !state.isDemo;
    $('#profileChips').innerHTML = profileChipsHTML();

    animateNumber($('#statGpa'), stats.gpa, 2);
    animateNumber($('#statCgpa'), cumulative.gpa, 2);
    animateNumber($('#statUnits'), cumulative.units, 0);
    animateNumber($('#statSemesters'), cumulative.completed, 0);

    $('#statGpaSub').textContent = stats.courses > 0
      ? semester.name + ' · ' + session.name
      : 'Add courses to calculate';

    $('#statCgpaSub').textContent = cumulative.gpa != null
      ? classification(cumulative.gpa) + ' · ' + fmtNum(cumulative.units) + ' credit units'
      : 'No completed semesters yet';

    $('#statUnitsSub').textContent = cumulative.completed > 0
      ? 'Across ' + cumulative.completed + ' graded ' + plural(cumulative.completed, 'semester')
      : 'No courses recorded';

    $('#statSemestersSub').textContent = cumulative.totalSemesters > 0
      ? cumulative.completed + ' of ' + cumulative.totalSemesters + ' ' +
        plural(cumulative.totalSemesters, 'semester') + ' with results'
      : 'No semesters graded yet';

    $('#courseRegisterSub').textContent = session.name + ' · ' + semester.name;
    $('#courseCount').textContent = stats.courses + ' ' + plural(stats.courses, 'course');
    renderCourseTable(semester, stats);

    $('#snapshotSemester').textContent = session.name + ' · ' + semester.name;
    animateNumber($('#snapshotUnits'), stats.units, 0);
    animateNumber($('#snapshotPoints'), stats.points, 0);
    animateNumber($('#snapshotCourses'), stats.courses, 0);
    animateNumber($('#snapshotGpa'), stats.gpa, 2);

    const percent = stats.gpa == null ? 0 : Math.max(0, Math.min(100, (stats.gpa / 5) * 100));
    $('#gpaMeterFill').style.width = percent + '%';
    $('#gpaMeterValue').textContent = stats.gpa == null ? '—' : Math.round(percent) + '%';

    const badge = $('#cgpaBadge');
    badge.textContent = classification(cumulative.gpa);
    badge.classList.toggle('badge-class', cumulative.gpa != null);
    $('#snapshotCgpa').textContent = fmtGpa(cumulative.gpa);

    renderTrendChart('dashboardChart', false);
  }

  function profileChipsHTML() {
    const student = state.student;
    const chips = [];

    function chip(icon, text) {
      return '<span class="profile-chip">' + icon + '<span>' + esc(text) + '</span></span>';
    }

    if (student.matric) chips.push(chip(ICONS.idCard, student.matric));
    if (student.department) chips.push(chip(ICONS.building, student.department));
    if (student.name || student.matric || student.department) {
      chips.push(chip(ICONS.layers, student.level));
    }

    if (!chips.length) {
      return '<span class="profile-chip profile-chip--muted">Complete your profile in Settings</span>';
    }

    return chips.join('');
  }

  function renderCourseTable(semester, stats) {
    const container = $('#courseContent');
    if (!container) return;

    if (!semester.courses.length) {
      container.innerHTML = emptyState({
        icon: ICONS.book,
        title: 'No courses in this semester yet',
        text: 'Add your first course with its credit units and grade. Your GPA will update immediately.',
        action: '<button class="btn btn-primary btn-sm" type="button" data-add-course>Add your first course</button>'
      });
      return;
    }

    const rows = semester.courses.map((course) => {
      const points = Number(course.units) * GRADE_POINTS[course.grade];
      const highlight = course.id === lastAddedCourseId ? ' class="row-enter"' : '';
      const gradeClass = 'grade-' + course.grade.toLowerCase();

      return '<tr' + highlight + '>' +
        '<td class="cell-code">' + esc(course.code) + '</td>' +
        '<td class="cell-title"><span title="' + esc(course.title) + '">' + esc(course.title) + '</span></td>' +
        '<td class="cell-units num">' + esc(course.units) + '</td>' +
        '<td class="cell-grade"><span class="grade ' + gradeClass + '">' + esc(course.grade) + '</span></td>' +
        '<td class="cell-points num">' + points + '</td>' +
        '<td class="cell-actions">' +
          '<button class="icon-btn" type="button" data-course-action="edit" data-course-id="' + esc(course.id) + '" aria-label="Edit ' + esc(course.code) + '" title="Edit course">' + ICONS.edit + '</button>' +
          '<button class="icon-btn delete-btn" type="button" data-course-action="delete" data-course-id="' + esc(course.id) + '" aria-label="Delete ' + esc(course.code) + '" title="Delete course">' + ICONS.trash + '</button>' +
        '</td>' +
      '</tr>';
    }).join('');

    container.innerHTML =
      '<div class="table-wrap">' +
        '<table class="course-table">' +
          '<thead><tr>' +
            '<th scope="col">Code</th>' +
            '<th scope="col">Course title</th>' +
            '<th scope="col" class="cell-units">Units</th>' +
            '<th scope="col" class="cell-grade">Grade</th>' +
            '<th scope="col" class="cell-points">Points</th>' +
            '<th scope="col" class="cell-actions">Actions</th>' +
          '</tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
          '<tfoot><tr>' +
            '<td class="foot-label" colspan="2">Semester total</td>' +
            '<td class="num" data-label="Units">' + fmtNum(stats.units) + '</td>' +
            '<td class="foot-blank"></td>' +
            '<td class="num" data-label="Points">' + fmtNum(stats.points) + '</td>' +
            '<td class="foot-blank"></td>' +
          '</tr></tfoot>' +
        '</table>' +
      '</div>';
  }

  function emptyState(options) {
    return '<div class="empty-state' + (options.compact ? ' empty-state--compact' : '') + '">' +
      '<span class="empty-icon">' + options.icon + '</span>' +
      '<h3>' + esc(options.title) + '</h3>' +
      '<p>' + esc(options.text) + '</p>' +
      (options.action || '') +
    '</div>';
  }

  /* ---------- Chart ---------- */
  function renderTrendChart(containerId, large) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const data = allSemesters()
      .map((item) => {
        const stats = computeSemester(item.semester);
        return {
          session: item.session.name,
          semester: item.semester.name,
          stats: stats
        };
      })
      .filter((item) => item.stats.courses > 0 && item.stats.gpa != null);

    if (!data.length) {
      container.innerHTML = emptyState({
        icon: ICONS.chart,
        title: 'No GPA data yet',
        text: 'Add graded courses to see how your semester GPA changes over time.',
        compact: true
      });
      return;
    }

    const description = data.map((item) => (
      item.semester + ', ' + item.session + ': ' + item.stats.gpa.toFixed(2)
    )).join('; ');

    const bars = data.map((item, index) => {
      const percent = Math.max(1.5, Math.min(100, (item.stats.gpa / 5) * 100));
      const latest = index === data.length - 1 ? ' chart-bar--latest' : '';
      const label = item.semester + ', ' + item.session + ' — ' + item.stats.gpa.toFixed(2) + ' GPA';

      return '<div class="chart-bar' + latest + '" title="' + esc(label) + '">' +
        '<div class="chart-fill" style="--bar-h:' + percent + '%;--bar-delay:' + (index * 55) + 'ms">' +
          '<span class="chart-value">' + item.stats.gpa.toFixed(2) + '</span>' +
        '</div>' +
      '</div>';
    }).join('');

    const labels = data.map((item) => (
      '<div class="chart-label">' +
        '<b>' + esc(semesterShort(item.semester)) + '</b>' +
        '<i>' + esc(shortSession(item.session)) + '</i>' +
      '</div>'
    )).join('');

    container.innerHTML =
      '<div class="chart' + (large ? ' chart--large' : '') + '" role="img" aria-label="Semester GPA trend. ' + esc(description) + '">' +
        '<div class="chart-scale" aria-hidden="true"><span>5.0</span><span>4.0</span><span>3.0</span><span>2.0</span><span>1.0</span><span>0</span></div>' +
        '<div class="chart-main">' +
          '<div class="chart-plot">' +
            '<div class="chart-lines" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></div>' +
            '<div class="chart-bars">' + bars + '</div>' +
          '</div>' +
          '<div class="chart-labels" aria-hidden="true">' + labels + '</div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- History ---------- */
  function renderHistory() {
    const cumulative = computeCumulative();

    $('#historyCgpa').textContent = fmtGpa(cumulative.gpa);
    $('#historyClass').textContent = classification(cumulative.gpa);
    $('#historyClass').classList.toggle('badge-class', cumulative.gpa != null);
    $('#historyUnits').textContent = fmtNum(cumulative.units);
    $('#historyPoints').textContent = fmtNum(cumulative.points);
    $('#historySemesters').textContent = String(cumulative.completed);

    $('#historyCaption').textContent = cumulative.gpa != null
      ? 'Calculated from ' + fmtNum(cumulative.points) + ' quality points across ' +
        fmtNum(cumulative.units) + ' credit units in ' + cumulative.completed + ' graded ' +
        plural(cumulative.completed, 'semester') + '.'
      : 'Your CGPA uses combined quality points and credit units from every graded semester. Add results to get started.';

    renderTrendChart('historyChart', true);

    const list = $('#historyList');
    if (!list) return;

    if (cumulative.completed === 0) {
      list.innerHTML = '<article class="card">' + emptyState({
        icon: ICONS.chart,
        title: 'No academic history yet',
        text: 'Once you add courses to a semester, your results and GPA trend will appear here.'
      }) + '</article>';
      return;
    }

    list.innerHTML = state.sessions.map((session) => {
      const sessionStats = computeSession(session);

      const items = session.semesters.map((semester) => {
        const stats = computeSemester(semester);
        const body = semester.courses.length
          ? miniCourseTable(semester.courses)
          : '<div class="history-empty">No courses recorded for this semester.</div>';

        return '<details class="history-item">' +
          '<summary>' +
            '<div class="history-main">' +
              '<span class="sem-name">' + esc(semester.name) + '</span>' +
              '<span class="sem-meta">' + stats.courses + ' ' + plural(stats.courses, 'course') + ' · ' + fmtNum(stats.units) + ' credit units</span>' +
            '</div>' +
            '<div class="history-gpa"><span>GPA</span><strong>' + fmtGpa(stats.gpa) + '</strong></div>' +
            '<div class="history-points">' + fmtNum(stats.points) + ' quality points</div>' +
            '<span class="chevron">' + ICONS.chevron + '</span>' +
          '</summary>' +
          '<div class="history-detail">' + body + '</div>' +
        '</details>';
      }).join('');

      return '<section class="history-group">' +
        '<div class="history-group-head">' +
          '<h3>' + esc(session.name) + '</h3>' +
          '<p>' + session.semesters.length + ' ' + plural(session.semesters.length, 'semester') + ' · ' +
            sessionStats.courses + ' ' + plural(sessionStats.courses, 'course') + ' · ' +
            'Session GPA <span class="num">' + fmtGpa(sessionStats.gpa) + '</span></p>' +
        '</div>' +
        '<div class="history-list">' + items + '</div>' +
      '</section>';
    }).join('');
  }

  function miniCourseTable(courses) {
    const rows = courses.map((course) => (
      '<tr>' +
        '<td class="cell-code">' + esc(course.code) + '</td>' +
        '<td class="cell-title"><span>' + esc(course.title) + '</span></td>' +
        '<td class="cell-units num">' + esc(course.units) + '</td>' +
        '<td class="cell-grade"><span class="grade grade-' + course.grade.toLowerCase() + '">' + esc(course.grade) + '</span></td>' +
        '<td class="cell-points num">' + (Number(course.units) * GRADE_POINTS[course.grade]) + '</td>' +
      '</tr>'
    )).join('');

    return '<div class="table-wrap"><table class="course-table">' +
      '<thead><tr>' +
        '<th scope="col">Code</th><th scope="col">Course title</th>' +
        '<th scope="col" class="cell-units">Units</th><th scope="col" class="cell-grade">Grade</th>' +
        '<th scope="col" class="cell-points">Points</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  /* ---------- Report ---------- */
  function renderReportPreview() {
    const container = $('#reportPreview');
    if (!container) return;

    const cumulative = computeCumulative();
    const printButton = $('#printReportBtn');
    if (printButton) {
      printButton.disabled = cumulative.completed === 0;
      printButton.title = cumulative.completed === 0 ? 'Add graded courses to generate a report' : 'Print or save as PDF';
    }

    if (cumulative.completed === 0) {
      container.innerHTML = '<article class="card report-empty">' +
        '<span class="empty-icon">' + ICONS.book + '</span>' +
        '<h3>Your report is waiting for results</h3>' +
        '<p>Add at least one course with a grade to generate a clean academic performance report.</p>' +
        '<button class="btn btn-primary" type="button" data-add-course>Add a course</button>' +
      '</article>';
      return;
    }

    container.innerHTML = buildReportHTML();
  }

  function buildReportHTML() {
    const cumulative = computeCumulative();
    const student = state.student;
    const generated = new Date().toLocaleDateString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric'
    });

    const graded = allSemesters().filter((item) => computeSemester(item.semester).courses > 0);

    const summaryRows = graded.map((item) => {
      const stats = computeSemester(item.semester);
      return '<tr>' +
        '<td>' + esc(item.session.name) + '</td>' +
        '<td>' + esc(item.semester.name) + '</td>' +
        '<td class="num">' + stats.courses + '</td>' +
        '<td class="num">' + fmtNum(stats.units) + '</td>' +
        '<td class="num">' + fmtNum(stats.points) + '</td>' +
        '<td class="num">' + fmtGpa(stats.gpa) + '</td>' +
      '</tr>';
    }).join('');

    const courseBlocks = graded.map((item) => {
      const stats = computeSemester(item.semester);
      const rows = item.semester.courses.map((course) => (
        '<tr>' +
          '<td class="num">' + esc(course.code) + '</td>' +
          '<td>' + esc(course.title) + '</td>' +
          '<td class="num">' + esc(course.units) + '</td>' +
          '<td class="num">' + esc(course.grade) + '</td>' +
          '<td class="num">' + (Number(course.units) * GRADE_POINTS[course.grade]) + '</td>' +
        '</tr>'
      )).join('');

      return '<div class="report-course-block">' +
        '<div class="report-course-head">' +
          '<h4>' + esc(item.session.name) + ' · ' + esc(item.semester.name) + '</h4>' +
          '<span>GPA ' + fmtGpa(stats.gpa) + ' · ' + fmtNum(stats.units) + ' units · ' + fmtNum(stats.points) + ' quality points</span>' +
        '</div>' +
        '<table class="report-table">' +
          '<thead><tr><th>Code</th><th>Course title</th><th>Units</th><th>Grade</th><th>Points</th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
          '<tfoot><tr><td colspan="2">Semester total</td><td class="num">' + fmtNum(stats.units) + '</td><td></td><td class="num">' + fmtNum(stats.points) + '</td></tr></tfoot>' +
        '</table>' +
      '</div>';
    }).join('');

    return '<article class="report-paper">' +
      '<header class="report-head">' +
        '<div>' +
          '<div class="report-brand">' +
            '<span class="report-brand-mark">' + ICONS.cap + '</span>' +
            '<span class="report-brand-text"><strong>GradePoint</strong><span>Academic performance report</span></span>' +
          '</div>' +
          '<h3 class="report-doc-title">Student Academic Report</h3>' +
        '</div>' +
        '<div class="report-meta">Generated<br><strong>' + esc(generated) + '</strong><br>Nigerian 5.00 grading system</div>' +
      '</header>' +

      '<div class="report-student">' +
        '<div><span>Student name</span><strong>' + esc(student.name || 'Not provided') + '</strong></div>' +
        '<div><span>Matriculation number</span><strong>' + esc(student.matric || 'Not provided') + '</strong></div>' +
        '<div><span>Department</span><strong>' + esc(student.department || 'Not provided') + '</strong></div>' +
        '<div><span>Level</span><strong>' + esc(student.level || 'Not provided') + '</strong></div>' +
      '</div>' +

      '<div class="report-summary">' +
        '<div><span>Cumulative GPA</span><strong>' + fmtGpa(cumulative.gpa) + '</strong><div class="report-class">' + esc(classification(cumulative.gpa)) + '</div></div>' +
        '<div><span>Credit units</span><strong>' + fmtNum(cumulative.units) + '</strong><small>graded courses</small></div>' +
        '<div><span>Quality points</span><strong>' + fmtNum(cumulative.points) + '</strong><small>cumulative</small></div>' +
        '<div><span>Semesters graded</span><strong>' + cumulative.completed + '</strong><small>of ' + cumulative.totalSemesters + ' recorded</small></div>' +
      '</div>' +

      '<h4 class="report-section-title">Semester summary</h4>' +
      '<table class="report-table">' +
        '<thead><tr><th>Session</th><th>Semester</th><th>Courses</th><th>Units</th><th>Quality points</th><th>GPA</th></tr></thead>' +
        '<tbody>' + summaryRows + '</tbody>' +
        '<tfoot><tr><td colspan="2">Cumulative total</td><td class="num">—</td><td class="num">' + fmtNum(cumulative.units) + '</td><td class="num">' + fmtNum(cumulative.points) + '</td><td class="num">' + fmtGpa(cumulative.gpa) + '</td></tr></tfoot>' +
      '</table>' +

      '<h4 class="report-section-title">Course details</h4>' +
      courseBlocks +

      '<div class="report-foot">' +
        '<div><strong>GradePoint · Academic performance report</strong>Generated from records entered by the student. This report is not an official transcript.</div>' +
        '<div>Signature: ______________________</div>' +
      '</div>' +
    '</article>';
  }

  function printReport() {
    const cumulative = computeCumulative();
    if (cumulative.completed === 0) {
      toast('Add at least one graded course before printing a report.', 'error');
      return;
    }

    const target = $('#printDocument');
    if (target) target.innerHTML = buildReportHTML();
    window.print();
  }

  /* ---------- Field validation helpers ---------- */
  function clearFieldError(id) {
    const input = document.getElementById(id);
    const error = document.getElementById(id + 'Error');

    if (input) {
      input.classList.remove('input-error');
      input.removeAttribute('aria-invalid');
    }

    if (error) {
      error.textContent = '';
      error.classList.remove('is-visible');
    }
  }

  function showFieldError(id, message) {
    const input = document.getElementById(id);
    const error = document.getElementById(id + 'Error');

    if (input) {
      input.classList.add('input-error');
      input.setAttribute('aria-invalid', 'true');
    }

    if (error) {
      error.textContent = message;
      error.classList.add('is-visible');
    }
  }

  function clearCourseErrors() {
    ['courseCode', 'courseTitle', 'courseUnits', 'courseGrade'].forEach(clearFieldError);
  }

  function clearProfileErrors() {
    ['profileName', 'profileMatric', 'profileDepartment', 'profileLevel'].forEach(clearFieldError);
  }

  function setSessionError(message) {
    const input = $('#sessionName');
    const error = $('#sessionError');

    if (message) {
      if (input) {
        input.classList.add('input-error');
        input.focus();
      }
      if (error) {
        error.textContent = message;
        error.classList.add('is-visible');
      }
    } else {
      if (input) input.classList.remove('input-error');
      if (error) {
        error.textContent = '';
        error.classList.remove('is-visible');
      }
    }
  }

  function setPromptError(message) {
    const input = $('#promptInput');
    const error = $('#promptError');

    if (input) {
      input.classList.toggle('input-error', Boolean(message));
      if (message) input.focus();
    }

    if (error) {
      error.textContent = message || '';
      error.classList.toggle('is-visible', Boolean(message));
    }
  }

  /* ---------- Course dialog ---------- */
  function updateQualityPreview() {
    const preview = $('#qualityPreview');
    if (!preview) return;

    const units = Number($('#courseUnits').value);
    const grade = $('#courseGrade').value.toUpperCase();

    if (!Number.isInteger(units) || units < 1 || units > MAX_UNITS ||
        !Object.prototype.hasOwnProperty.call(GRADE_POINTS, grade)) {
      preview.textContent = '—';
      return;
    }

    const points = units * GRADE_POINTS[grade];
    preview.textContent = points + ' ' + plural(points, 'point');
  }

  function openCourseDialog(courseId) {
    const location = ensureActive();
    const dialog = $('#courseDialog');
    const form = $('#courseForm');
    if (!dialog || !form) return;

    editingCourseId = courseId || null;
    form.reset();
    clearCourseErrors();

    $('#courseContext').textContent = location.session.name + ' · ' + location.semester.name;

    if (editingCourseId) {
      const course = location.semester.courses.find((item) => item.id === editingCourseId);
      if (!course) {
        toast('That course could not be found.', 'error');
        editingCourseId = null;
        return;
      }

      $('#courseDialogTitle').textContent = 'Edit course';
      $('#courseSubmitBtn').textContent = 'Save changes';
      $('#courseCode').value = course.code;
      $('#courseTitle').value = course.title;
      $('#courseUnits').value = String(course.units);
      $('#courseGrade').value = course.grade;
    } else {
      $('#courseDialogTitle').textContent = 'Add course';
      $('#courseSubmitBtn').textContent = 'Add course';
    }

    updateQualityPreview();
    dialog.showModal();

    window.setTimeout(() => {
      const input = $('#courseCode');
      if (input) input.focus();
    }, 60);
  }

  function handleCourseSubmit(event) {
    event.preventDefault();

    const location = ensureActive();
    const semester = location.semester;
    const code = cleanCode($('#courseCode').value);
    const title = cleanText($('#courseTitle').value, 80);
    const unitsRaw = $('#courseUnits').value.trim();
    const units = Number(unitsRaw);
    const grade = $('#courseGrade').value.toUpperCase();
    const invalid = [];

    clearCourseErrors();

    if (!code) {
      showFieldError('courseCode', 'Enter a course code.');
      invalid.push('courseCode');
    } else if (code.length > 15) {
      showFieldError('courseCode', 'Use 15 characters or fewer.');
      invalid.push('courseCode');
    } else if (semester.courses.some((course) =>
      course.id !== editingCourseId && normalizeCode(course.code) === normalizeCode(code)
    )) {
      showFieldError('courseCode', 'This course code already exists in this semester.');
      invalid.push('courseCode');
    }

    if (!title) {
      showFieldError('courseTitle', 'Enter the course title.');
      invalid.push('courseTitle');
    }

    if (!unitsRaw || !Number.isInteger(units) || units < 1 || units > MAX_UNITS) {
      showFieldError('courseUnits', 'Enter whole credit units between 1 and ' + MAX_UNITS + '.');
      invalid.push('courseUnits');
    }

    if (!Object.prototype.hasOwnProperty.call(GRADE_POINTS, grade)) {
      showFieldError('courseGrade', 'Select a grade from A to F.');
      invalid.push('courseGrade');
    }

    if (invalid.length) {
      const first = document.getElementById(invalid[0]);
      if (first) first.focus();
      return;
    }

    const wasEditing = Boolean(editingCourseId);
    let savedCourse;

    if (wasEditing) {
      const existing = semester.courses.find((course) => course.id === editingCourseId);
      if (!existing) {
        toast('That course could not be found. Please try again.', 'error');
        return;
      }

      existing.code = code;
      existing.title = title;
      existing.units = units;
      existing.grade = grade;
      savedCourse = existing;
    } else {
      savedCourse = { id: uid(), code: code, title: title, units: units, grade: grade };
      semester.courses.push(savedCourse);
    }

    persist();

    const dialog = $('#courseDialog');
    if (dialog) dialog.close();

    lastAddedCourseId = savedCourse.id;
    renderAll();
    lastAddedCourseId = null;

    toast(
      savedCourse.code + (wasEditing ? ' updated.' : ' added to ' + semester.name + '.'),
      'success'
    );
  }

  function confirmDeleteCourse(courseId) {
    const location = ensureActive();
    const course = location.semester.courses.find((item) => item.id === courseId);
    if (!course) return;

    openConfirm({
      title: 'Delete course?',
      description: 'Your GPA and CGPA will be recalculated immediately.',
      message: '<strong>' + esc(course.code) + ' — ' + esc(course.title) + '</strong> will be removed from ' +
        esc(location.semester.name) + ', ' + esc(location.session.name) + '.',
      confirmLabel: 'Delete course',
      onConfirm: () => {
        const actionButton = document.querySelector('[data-course-id="' + esc(courseId) + '"]');
        const row = actionButton ? actionButton.closest('tr') : null;

        const removeCourse = () => {
          location.semester.courses = location.semester.courses.filter((item) => item.id !== courseId);
          persist();
          renderAll();
          toast(course.code + ' deleted.', 'success');
        };

        if (row) {
          row.classList.add('row-leaving');
          window.setTimeout(removeCourse, 170);
        } else {
          removeCourse();
        }
      }
    });
  }

  /* ---------- Confirm dialog ---------- */
  function openConfirm(options) {
    const dialog = $('#confirmDialog');
    if (!dialog) return;

    $('#confirmTitle').textContent = options.title || 'Are you sure?';
    $('#confirmDescription').textContent = options.description || 'This action cannot be undone.';
    $('#confirmMessage').innerHTML = options.message || '';

    const button = $('#confirmBtn');
    button.textContent = options.confirmLabel || 'Delete';
    button.className = 'btn ' + (options.danger === false ? 'btn-primary' : 'btn-danger');

    confirmAction = typeof options.onConfirm === 'function' ? options.onConfirm : null;
    dialog.showModal();
  }

  /* ---------- Sessions and semesters ---------- */
  function openManageDialog() {
    renderManage();
    const dialog = $('#manageDialog');
    if (dialog) dialog.showModal();
  }

  function renderManage() {
    const body = $('#manageBody');
    if (!body) return;

    body.innerHTML = state.sessions.map((session) => {
      const totalCourses = session.semesters.reduce((total, semester) => total + semester.courses.length, 0);
      const onlySession = state.sessions.length === 1;

      const semesterRows = session.semesters.map((semester) => {
        const isActive = semester.id === state.activeSemesterId;
        const onlySemester = session.semesters.length === 1;

        return '<li' + (isActive ? ' class="is-active"' : '') + '>' +
          '<div class="manage-semester-info">' +
            '<strong>' + esc(semester.name) + '</strong>' +
            (isActive ? '<span class="badge badge-class">Active</span>' : '') +
            '<small>' + semester.courses.length + ' ' + plural(semester.courses.length, 'course') + '</small>' +
          '</div>' +
          '<div class="manage-semester-actions">' +
            (!isActive
              ? '<button class="icon-btn" type="button" data-manage-action="activate-semester" data-session-id="' + esc(session.id) + '" data-semester-id="' + esc(semester.id) + '" aria-label="Make ' + esc(semester.name) + ' active" title="Make active">' + ICONS.check + '</button>'
              : '') +
            '<button class="icon-btn" type="button" data-manage-action="rename-semester" data-session-id="' + esc(session.id) + '" data-semester-id="' + esc(semester.id) + '" aria-label="Rename ' + esc(semester.name) + '" title="Rename semester">' + ICONS.edit + '</button>' +
            '<button class="icon-btn danger" type="button" data-manage-action="delete-semester" data-session-id="' + esc(session.id) + '" data-semester-id="' + esc(semester.id) + '" aria-label="Delete ' + esc(semester.name) + '" title="Delete semester"' + (onlySemester ? ' disabled' : '') + '>' + ICONS.trash + '</button>' +
          '</div>' +
        '</li>';
      }).join('');

      return '<section class="manage-session">' +
        '<div class="manage-session-head">' +
          '<div>' +
            '<h3>' + esc(session.name) + '</h3>' +
            '<p>' + session.semesters.length + ' ' + plural(session.semesters.length, 'semester') + ' · ' +
              totalCourses + ' ' + plural(totalCourses, 'course') + '</p>' +
          '</div>' +
          '<div class="manage-actions">' +
            '<button class="icon-btn" type="button" data-manage-action="rename-session" data-session-id="' + esc(session.id) + '" aria-label="Rename ' + esc(session.name) + '" title="Rename session">' + ICONS.edit + '</button>' +
            '<button class="icon-btn danger" type="button" data-manage-action="delete-session" data-session-id="' + esc(session.id) + '" aria-label="Delete ' + esc(session.name) + '" title="Delete session"' + (onlySession ? ' disabled' : '') + '>' + ICONS.trash + '</button>' +
          '</div>' +
        '</div>' +
        '<ul class="manage-semesters">' + semesterRows + '</ul>' +
        '<button class="manage-add-semester" type="button" data-manage-action="add-semester" data-session-id="' + esc(session.id) + '">' + ICONS.plus + 'Add semester</button>' +
      '</section>';
    }).join('');
  }

  function handleManageAction(event) {
    const button = event.target.closest('[data-manage-action]');
    if (!button) return;

    const action = button.dataset.manageAction;
    const session = state.sessions.find((item) => item.id === button.dataset.sessionId);
    if (!session) return;

    const semester = session.semesters.find((item) => item.id === button.dataset.semesterId);

    if (action === 'activate-semester' && semester) {
      state.activeSessionId = session.id;
      state.activeSemesterId = semester.id;
      persist();
      renderAll();
      renderManage();
      toast('Switched to ' + semester.name + '.', 'info');
      return;
    }

    if (action === 'add-semester') {
      openPrompt({
        title: 'Add semester',
        description: 'Add a semester to ' + session.name + '.',
        label: 'Semester name',
        value: nextSemesterName(session),
        submitLabel: 'Add semester',
        onSubmit: (value) => {
          const name = value.trim();
          if (!name) return 'Enter a semester name.';
          if (name.length > 60) return 'Use 60 characters or fewer.';
          if (session.semesters.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
            return 'This session already has a semester with that name.';
          }

          const newSemester = makeSemester(name);
          session.semesters.push(newSemester);
          state.activeSessionId = session.id;
          state.activeSemesterId = newSemester.id;
          persist();
          renderAll();
          renderManage();
          toast(name + ' added and made active.', 'success');
          return null;
        }
      });
      return;
    }

    if (action === 'rename-session') {
      openPrompt({
        title: 'Rename session',
        description: 'Update the academic session name.',
        label: 'Session name',
        value: session.name,
        submitLabel: 'Save name',
        onSubmit: (value) => {
          const name = value.trim();
          if (!name) return 'Enter a session name.';
          if (name.length > 60) return 'Use 60 characters or fewer.';
          if (state.sessions.some((item) => item.id !== session.id && item.name.toLowerCase() === name.toLowerCase())) {
            return 'Another session already uses that name.';
          }
          session.name = name;
          persist();
          renderAll();
          renderManage();
          toast('Session renamed.', 'success');
          return null;
        }
      });
      return;
    }

    if (action === 'delete-session') {
      if (state.sessions.length === 1) {
        toast('At least one academic session is required.', 'error');
        return;
      }

      const courseCount = session.semesters.reduce((total, item) => total + item.courses.length, 0);

      openConfirm({
        title: 'Delete session?',
        description: 'Every semester inside this session will also be removed.',
        message: '<strong>' + esc(session.name) + '</strong> contains ' + session.semesters.length + ' ' +
          plural(session.semesters.length, 'semester') + ' and ' + courseCount + ' ' +
          plural(courseCount, 'course') + '. This cannot be undone.',
        confirmLabel: 'Delete session',
        onConfirm: () => {
          state.sessions = state.sessions.filter((item) => item.id !== session.id);

          if (!locateSemester(state.activeSemesterId)) {
            const first = state.sessions[0];
            state.activeSessionId = first.id;
            state.activeSemesterId = first.semesters[0].id;
          }

          persist();
          renderAll();
          renderManage();
          toast('Session deleted.', 'success');
        }
      });
      return;
    }

    if (action === 'rename-semester' && semester) {
      openPrompt({
        title: 'Rename semester',
        description: 'Update this semester name inside ' + session.name + '.',
        label: 'Semester name',
        value: semester.name,
        submitLabel: 'Save name',
        onSubmit: (value) => {
          const name = value.trim();
          if (!name) return 'Enter a semester name.';
          if (name.length > 60) return 'Use 60 characters or fewer.';
          if (session.semesters.some((item) => item.id !== semester.id && item.name.toLowerCase() === name.toLowerCase())) {
            return 'This session already has a semester with that name.';
          }
          semester.name = name;
          persist();
          renderAll();
          renderManage();
          toast('Semester renamed.', 'success');
          return null;
        }
      });
      return;
    }

    if (action === 'delete-semester' && semester) {
      if (session.semesters.length === 1) {
        toast('A session needs at least one semester.', 'error');
        return;
      }

      openConfirm({
        title: 'Delete semester?',
        description: 'All courses in this semester will also be removed.',
        message: '<strong>' + esc(semester.name) + '</strong> in ' + esc(session.name) + ' contains ' +
          semester.courses.length + ' ' + plural(semester.courses.length, 'course') + '. This cannot be undone.',
        confirmLabel: 'Delete semester',
        onConfirm: () => {
          session.semesters = session.semesters.filter((item) => item.id !== semester.id);

          if (state.activeSemesterId === semester.id) {
            state.activeSessionId = session.id;
            state.activeSemesterId = session.semesters[0].id;
          }

          persist();
          renderAll();
          renderManage();
          toast('Semester deleted.', 'success');
        }
      });
    }
  }

  function nextSemesterName(session) {
    const baseNames = ['First Semester', 'Second Semester', 'Third Semester', 'Fourth Semester'];
    const used = new Set(session.semesters.map((semester) => semester.name.toLowerCase()));

    for (const name of baseNames) {
      if (!used.has(name.toLowerCase())) return name;
    }

    return 'Semester ' + (session.semesters.length + 1);
  }

  function handleAddSession(event) {
    event.preventDefault();

    const input = $('#sessionName');
    if (!input) return;

    const name = input.value.trim();
    setSessionError('');

    if (!name) {
      setSessionError('Enter a name for the academic session.');
      return;
    }

    if (name.length > 40) {
      setSessionError('Use 40 characters or fewer.');
      return;
    }

    if (state.sessions.some((session) => session.name.toLowerCase() === name.toLowerCase())) {
      setSessionError('That academic session already exists.');
      return;
    }

    const first = makeSemester('First Semester');
    const second = makeSemester('Second Semester');
    const session = makeSession(name, [first, second]);

    state.sessions.push(session);
    state.activeSessionId = session.id;
    state.activeSemesterId = first.id;

    persist();
    renderAll();
    renderManage();

    input.value = '';
    toast(name + ' added. First Semester is now active.', 'success');
  }

  /* ---------- Prompt dialog ---------- */
  function openPrompt(options) {
    const dialog = $('#promptDialog');
    if (!dialog) return;

    $('#promptTitle').textContent = options.title || 'Enter a name';
    $('#promptDescription').textContent = options.description || '';
    $('#promptLabel').textContent = options.label || 'Name';

    const input = $('#promptInput');
    input.value = options.value || '';
    input.maxLength = options.maxlength || 60;

    $('#promptSubmitBtn').textContent = options.submitLabel || 'Save';
    setPromptError('');
    promptAction = typeof options.onSubmit === 'function' ? options.onSubmit : null;

    dialog.showModal();

    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 60);
  }

  function handlePromptSubmit(event) {
    event.preventDefault();

    if (typeof promptAction !== 'function') {
      const dialog = $('#promptDialog');
      if (dialog) dialog.close();
      return;
    }

    const value = $('#promptInput').value.trim();
    const error = promptAction(value);

    if (error) {
      setPromptError(error);
      return;
    }

    const dialog = $('#promptDialog');
    if (dialog) dialog.close();
  }

  /* ---------- Settings ---------- */
  function renderSettings() {
    const student = state.student;

    const name = $('#profileName');
    const matric = $('#profileMatric');
    const department = $('#profileDepartment');
    const level = $('#profileLevel');

    if (name) name.value = student.name;
    if (matric) matric.value = student.matric;
    if (department) department.value = student.department;
    if (level) level.value = LEVELS.includes(student.level) ? student.level : '100 Level';

    clearProfileErrors();
    applyThemeUI(getTheme());
  }

  function handleProfileSubmit(event) {
    event.preventDefault();

    const name = cleanText($('#profileName').value, 60);
    const matric = cleanText($('#profileMatric').value, 30);
    const department = cleanText($('#profileDepartment').value, 60);
    const level = $('#profileLevel').value;
    const invalid = [];

    clearProfileErrors();

    if (!name) {
      showFieldError('profileName', 'Enter your full name.');
      invalid.push('profileName');
    }

    if (!matric) {
      showFieldError('profileMatric', 'Enter your matriculation number.');
      invalid.push('profileMatric');
    }

    if (invalid.length) {
      const first = document.getElementById(invalid[0]);
      if (first) first.focus();
      return;
    }

    state.student = {
      name: name,
      matric: matric,
      department: department,
      level: LEVELS.includes(level) ? level : '100 Level'
    };

    persist();
    renderAll();
    renderSettings();
    toast('Profile saved.', 'success');
  }

  /* ---------- Data tools ---------- */
  function exportData() {
    try {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const date = new Date().toISOString().slice(0, 10);

      link.href = url;
      link.download = 'gradepoint-backup-' + date + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      toast('Backup downloaded.', 'success');
    } catch (error) {
      toast('The backup could not be created.', 'error');
    }
  }

  function resetAllData(message) {
    state = createEmptyState();
    persist();
    setView('dashboard');
    toast(message || 'All academic data has been reset.', 'success');
  }

  /* ---------- Start the app ---------- */
  function init() {
    state = loadState();
    persist();
    applyThemeUI(getTheme());
    bindEvents();

    const hash = location.hash.replace('#', '');
    const initialView = VALID_VIEWS.has(hash) ? hash : 'dashboard';
    setView(initialView, { updateHash: false });
  }

  init();
})();
