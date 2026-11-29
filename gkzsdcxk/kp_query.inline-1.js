
    let DATA = normalizeData(JSON.parse(document.getElementById('data').textContent));
    const state = {
      selected: null,
      ranking: [],
      kpIndex: new Map(),
      qIndex: new Map(),
      qByKp: new Map(),
      kpCounts: new Map()
    };

    const I18N = {
      title: "\u9ad8\u8003\u771f\u9898\u8003\u70b9\u67e5\u8be2",
      subtitle: "\u7edf\u8ba1\u8003\u70b9\u9891\u6b21\uff0c\u6309\u8003\u70b9\u7b5b\u9898\u5e76\u5feb\u901f\u5b9a\u4f4d\u771f\u9898",
      badge: "\u672c\u5730\u7f51\u9875\u8fd0\u884c",
      statExams: "\u8bd5\u5377\u6570\u91cf",
      statQuestions: "\u8bd5\u9898\u6570\u91cf",
      statKp: "\u8003\u70b9\u6570\u91cf",
      statSelected: "\u5f53\u524d\u8003\u70b9\u547d\u4e2d",
      rankTitle: "\u8003\u70b9\u9891\u6b21\u6392\u884c",
      rankLabel: "\u663e\u793a\u6570\u91cf",
      filterTitle: "\u8003\u70b9\u7b5b\u9898",
      searchPlaceholder: "\u8f93\u5165\u8003\u70b9\u5173\u952e\u8bcd\u3001\u4e3b\u9898\u6216\u6a21\u5757",
      search: "\u67e5\u8be2",
      clear: "\u6e05\u7a7a",
      loadDb: "\u52a0\u8f7d\u6570\u636e\u5e93",
      loadDbStatus: "\u5f53\u524d\uff1a\u5185\u7f6e\u6570\u636e",
      loadDbLoadedPrefix: "\u5df2\u52a0\u8f7d\uff1a",
      loadDbLoading: "Loading...",
      loadDbInvalid: "\u6570\u636e\u5e93\u683c\u5f0f\u4e0d\u6b63\u786e",
      loadDbError: "\u8bfb\u53d6\u6570\u636e\u5e93\u5931\u8d25",
      loadWasm: "\u52a0\u8f7dWASM",
      loadWasmStatus: "WASM\uff1a\u81ea\u52a8\u52a0\u8f7d",
      loadWasmLoadedPrefix: "WASM\u5df2\u52a0\u8f7d\uff1a",
      loadWasmLoading: "WASM\u52a0\u8f7d\u4e2d...",
      loadWasmError: "WASM\u8bfb\u53d6\u5931\u8d25",
      noStats: "\u6682\u65e0\u7edf\u8ba1\u6570\u636e",
      uncategorized: "\u672a\u5206\u7c7b",
      noSelectionTitle: "\u672a\u9009\u62e9\u8003\u70b9",
      noSelectionMeta: "\u70b9\u51fb\u5de6\u4fa7\u6392\u884c\u6216\u641c\u7d22\u7ed3\u679c\u67e5\u770b\u5173\u8054\u8bd5\u9898",
      noQuestionsSelected: "\u8bf7\u9009\u62e9\u4e00\u4e2a\u8003\u70b9\u67e5\u770b\u5bf9\u5e94\u8bd5\u9898",
      noQuestionsMatch: "\u8be5\u8003\u70b9\u6682\u65e0\u5173\u8054\u8bd5\u9898",
      noKeyword: "\u8bf7\u8f93\u5165\u5173\u952e\u8bcd\u8fdb\u884c\u7b5b\u9009",
      noMatch: "\u6ca1\u6709\u5339\u914d\u7684\u8003\u70b9",
      sectionFallback: "\u672a\u5206\u533a",
      scoreLabel: "\u5339\u914d\u5206\u6570",
      questionUnit: "\u9898",
      questionPrefix: "\u7b2c",
      countPrefix: "\u5171",
      dot: "\u00b7"
    };

    const elements = {
      ranking: document.getElementById('ranking'),
      kpResults: document.getElementById('kp-results'),
      questions: document.getElementById('questions'),
      searchInput: document.getElementById('search-input'),
      searchBtn: document.getElementById('search-btn'),
      clearBtn: document.getElementById('clear-btn'),
      loadDbBtn: document.getElementById('load-db-btn'),
      loadDbStatus: document.getElementById('load-db-status'),
      loadDbInput: document.getElementById('db-file-input'),
      loadWasmBtn: document.getElementById('load-wasm-btn'),
      loadWasmStatus: document.getElementById('load-wasm-status'),
      loadWasmInput: document.getElementById('wasm-file-input'),
      statExams: document.getElementById('stat-exams'),
      statQuestions: document.getElementById('stat-questions'),
      statKp: document.getElementById('stat-kp'),
      statSelected: document.getElementById('stat-selected'),
      selectedPanel: document.getElementById('selected-panel'),
      rankLimit: document.getElementById('rank-limit')
    };

    function applyStaticText() {
      const setText = (id, text) => {
        const node = document.getElementById(id);
        if (node) {
          node.textContent = text;
        }
      };

      document.title = I18N.title;
      setText('page-title', I18N.title);
      setText('page-subtitle', I18N.subtitle);
      setText('page-badge', I18N.badge);
      setText('label-exams', I18N.statExams);
      setText('label-questions', I18N.statQuestions);
      setText('label-kp', I18N.statKp);
      setText('label-selected', I18N.statSelected);
      setText('rank-title', I18N.rankTitle);
      setText('rank-label', I18N.rankLabel);
      setText('filter-title', I18N.filterTitle);

      elements.searchInput.placeholder = I18N.searchPlaceholder;
      elements.searchBtn.textContent = I18N.search;
      elements.clearBtn.textContent = I18N.clear;
      elements.loadDbBtn.textContent = I18N.loadDb;
      if (elements.loadDbStatus) {
        elements.loadDbStatus.textContent = I18N.loadDbStatus;
      }
      elements.loadWasmBtn.textContent = I18N.loadWasm;
      if (elements.loadWasmStatus) {
        elements.loadWasmStatus.textContent = I18N.loadWasmStatus;
      }
    }

    function normalizeData(raw) {
      if (isLegacyData(raw)) {
        return convertLegacyData(raw);
      }
      const base = raw && typeof raw === 'object' ? raw : {};
      const knowledgePoints = Array.isArray(base.knowledge_points) ? base.knowledge_points : [];
      return {
        stats: base.stats && typeof base.stats === 'object' ? { ...base.stats } : {},
        knowledge_points: knowledgePoints.map((kp, idx) => ({
          ...kp,
          id: kp.id ?? (idx + 1)
        })),
        questions: Array.isArray(base.questions) ? base.questions : [],
        qkp: Array.isArray(base.qkp) ? base.qkp : []
      };
    }

    function isLegacyData(raw) {
      return Array.isArray(raw) && raw.some(item => item && typeof item === 'object' && Array.isArray(item['模块列表']));
    }

    function convertLegacyData(levels) {
      const knowledgePoints = [];
      let nextId = 1;
      levels.forEach(level => {
        if (!level || typeof level !== 'object') {
          return;
        }
        const levelName = typeof level['认知层次'] === 'string' ? level['认知层次'].trim() : '';
        const modules = Array.isArray(level['模块列表']) ? level['模块列表'] : [];
        modules.forEach(moduleItem => {
          if (!moduleItem || typeof moduleItem !== 'object') {
            return;
          }
          const moduleName = typeof moduleItem['模块名称'] === 'string' ? moduleItem['模块名称'].trim() : '';
          const moduleLabel = [moduleName, levelName].filter(Boolean).join(' · ') || null;
          const topics = Array.isArray(moduleItem['主题列表']) ? moduleItem['主题列表'] : [];
          topics.forEach(topic => {
            if (!topic || typeof topic !== 'object') {
              return;
            }
            const topicName = typeof topic['主题名称'] === 'string' ? topic['主题名称'].trim() : '';
            const points = Array.isArray(topic['考点列表']) ? topic['考点列表'] : [];
            points.forEach(point => {
              if (typeof point !== 'string') {
                return;
              }
              const content = point.trim();
              if (!content) {
                return;
              }
              knowledgePoints.push({
                id: nextId++,
                content,
                topic: topicName || null,
                module: moduleLabel
              });
            });
          });
        });
      });
      return {
        stats: {},
        knowledge_points: knowledgePoints,
        questions: [],
        qkp: []
      };
    }

    function isValidData(raw) {
      if (isLegacyData(raw)) {
        return true;
      }
      return raw && typeof raw === 'object' && Array.isArray(raw.knowledge_points);
    }

    function resetState() {
      state.selected = null;
      state.ranking = [];
      state.kpIndex = new Map();
      state.qIndex = new Map();
      state.qByKp = new Map();
      state.kpCounts = new Map();
    }

    function updateStats() {
      const examSet = new Set();
      DATA.questions.forEach(q => {
        if (q.exam_code) {
          examSet.add(q.exam_code);
        } else if (q.exam_year != null) {
          examSet.add(String(q.exam_year));
        }
      });
      DATA.stats = {
        exams: examSet.size,
        questions: DATA.questions.length,
        knowledge_points: DATA.knowledge_points.length
      };
    }

    function buildIndex() {
      resetState();
      updateStats();
      DATA.knowledge_points.forEach(kp => {
        state.kpIndex.set(kp.id, kp);
      });
      DATA.questions.forEach(q => {
        state.qIndex.set(q.id, q);
      });
      DATA.qkp.forEach(link => {
        const count = state.kpCounts.get(link.knowledge_point_id) || 0;
        state.kpCounts.set(link.knowledge_point_id, count + 1);
        if (!state.qByKp.has(link.knowledge_point_id)) {
          state.qByKp.set(link.knowledge_point_id, []);
        }
        const question = state.qIndex.get(link.question_id);
        if (question) {
          state.qByKp.get(link.knowledge_point_id).push({
            question,
            score: link.score
          });
        }
      });

      const includeZeroCounts = DATA.qkp.length === 0;
      state.ranking = DATA.knowledge_points.map(kp => ({
        ...kp,
        count: state.kpCounts.get(kp.id) || 0
      })).filter(kp => includeZeroCounts || kp.count > 0)
        .sort((a, b) => (b.count - a.count) || (a.id - b.id));

      for (const [, list] of state.qByKp.entries()) {
        list.sort((a, b) => {
          if (a.question.exam_year !== b.question.exam_year) {
            return a.question.exam_year - b.question.exam_year;
          }
          return a.question.number - b.question.number;
        });
      }
    }

    function setStats(selectedCount) {
      elements.statExams.textContent = DATA.stats.exams;
      elements.statQuestions.textContent = DATA.stats.questions;
      elements.statKp.textContent = DATA.stats.knowledge_points;
      elements.statSelected.textContent = selectedCount ?? '-';
    }

    function renderRanking() {
      elements.ranking.innerHTML = '';
      if (!state.ranking.length) {
        elements.ranking.innerHTML = `<div class="empty">${I18N.noStats}</div>`;
        return;
      }
      const limit = Number(elements.rankLimit.value);
      const list = state.ranking.slice(0, limit);
      const max = Math.max(...list.map(item => item.count), 1);
      list.forEach((item, idx) => {
        const card = document.createElement('div');
        card.className = 'ranking-item';
        card.dataset.kpId = item.id;
        card.style.animationDelay = `${idx * 35}ms`;
        card.innerHTML = `
          <div class="ranking-title">${item.content}</div>
          <div class="bar"><span style="width:${(item.count / max) * 100}%"></span></div>
          <div class="meta">
            <span>${item.module ?? I18N.uncategorized} ${I18N.dot} ${item.topic ?? ''}</span>
            <span>${item.count}${I18N.questionUnit}</span>
          </div>
        `;
        card.addEventListener('click', () => selectKnowledgePoint(item));
        elements.ranking.appendChild(card);
      });
      highlightSelected();
    }

    function renderKpResults(list, emptyText) {
      elements.kpResults.innerHTML = '';
      if (!list.length) {
        elements.kpResults.innerHTML = `<div class="empty">${emptyText}</div>`;
        return;
      }
      list.forEach((item, idx) => {
        const card = document.createElement('div');
        card.className = 'kp-item';
        card.dataset.kpId = item.id;
        card.style.animationDelay = `${idx * 30}ms`;
        card.innerHTML = `
          <div class="ranking-title">${item.content}</div>
          <div class="meta">
            <span>${item.module ?? I18N.uncategorized} ${I18N.dot} ${item.topic ?? ''}</span>
            <span>${item.count}${I18N.questionUnit}</span>
          </div>
        `;
        card.addEventListener('click', () => selectKnowledgePoint(item));
        elements.kpResults.appendChild(card);
      });
      highlightSelected();
    }

    function highlightSelected() {
      document.querySelectorAll('[data-kp-id]').forEach(node => {
        if (state.selected && Number(node.dataset.kpId) === state.selected.id) {
          node.classList.add('active');
        } else {
          node.classList.remove('active');
        }
      });
    }

    function renderSelectedPanel() {
      if (!state.selected) {
        elements.selectedPanel.innerHTML = `
          <div class="selected-title">${I18N.noSelectionTitle}</div>
          <div class="selected-meta">${I18N.noSelectionMeta}</div>
        `;
        return;
      }
      elements.selectedPanel.innerHTML = `
        <div class="selected-title">${state.selected.content}</div>
        <div class="selected-meta">${state.selected.module ?? I18N.uncategorized} ${I18N.dot} ${state.selected.topic ?? ''} ${I18N.dot} ${I18N.countPrefix}${state.selected.count}${I18N.questionUnit}</div>
      `;
    }

    function renderQuestions(list) {
      elements.questions.innerHTML = '';
      if (!state.selected) {
        elements.questions.innerHTML = `<div class="empty">${I18N.noQuestionsSelected}</div>`;
        return;
      }
      if (!list.length) {
        elements.questions.innerHTML = `<div class="empty">${I18N.noQuestionsMatch}</div>`;
        return;
      }
      list.forEach((item, idx) => {
        const card = document.createElement('details');
        card.className = 'question-card';
        card.style.animationDelay = `${idx * 25}ms`;
        const summary = document.createElement('summary');
        summary.textContent = `${item.question.exam_code} ${I18N.dot} ${I18N.questionPrefix}${item.question.number}${I18N.questionUnit}`;
        const text = document.createElement('div');
        text.className = 'question-text';
        text.textContent = item.question.text;
        const tags = document.createElement('div');
        tags.className = 'tags';
        tags.innerHTML = `
          <span class="tag">${item.question.section ?? I18N.sectionFallback}</span>
          <span class="tag">${I18N.scoreLabel} ${item.score.toFixed(3)}</span>
        `;
        card.appendChild(summary);
        card.appendChild(text);
        card.appendChild(tags);
        elements.questions.appendChild(card);
      });
    }

    function selectKnowledgePoint(item) {
      state.selected = item;
      const list = state.qByKp.get(item.id) || [];
      setStats(list.length);
      renderSelectedPanel();
      renderQuestions(list);
      highlightSelected();
    }

    function searchKnowledgePoints() {
      const query = elements.searchInput.value.trim();
      if (!query) {
        renderKpResults([], I18N.noKeyword);
        return;
      }
      const list = state.ranking.filter(kp => {
        const base = `${kp.content} ${kp.topic ?? ''} ${kp.module ?? ''}`;
        return base.includes(query);
      });
      renderKpResults(list, I18N.noMatch);
    }

    function clearSelection() {
      state.selected = null;
      elements.searchInput.value = '';
      renderKpResults([], I18N.noKeyword);
      renderQuestions([]);
      renderSelectedPanel();
      highlightSelected();
      setStats('-');
    }

    function applyData(raw, label) {
      if (!isValidData(raw)) {
        if (elements.loadDbStatus) {
          elements.loadDbStatus.textContent = I18N.loadDbInvalid;
        }
        return;
      }
      DATA = normalizeData(raw);
      buildIndex();
      renderRanking();
      clearSelection();
      if (elements.loadDbStatus) {
        elements.loadDbStatus.textContent = label;
      }
    }

    const SQLJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/sql-wasm.js';
    let sqlInitPromise = null;
    let sqlWasmBinary = null;

    function loadScript(src) {
      return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.onload = () => resolve(src);
        script.onerror = () => reject(new Error(`Failed to load ${src}`));
        document.head.appendChild(script);
      });
    }

    function getSqlWasmBase() {
      if (window.SQLJS_WASM_PATH) {
        const base = String(window.SQLJS_WASM_PATH);
        return base.endsWith('/') ? base : `${base}/`;
      }
      const script = Array.from(document.scripts).find(item => item.src && item.src.includes('sql-wasm.js'));
      if (script && /^(https?|file):/i.test(script.src)) {
        return script.src.replace(/sql-wasm\.js.*$/, '');
      }
      return '';
    }

    function getSqlInitConfig() {
      const base = getSqlWasmBase();
      const config = {};
      if (sqlWasmBinary) {
        config.wasmBinary = sqlWasmBinary;
      }
      if (base) {
        config.locateFile = file => `${base}${file}`;
      }
      return Object.keys(config).length ? config : undefined;
    }

    async function getSqlModule() {
      if (sqlInitPromise) {
        return sqlInitPromise;
      }
      if (!window.initSqlJs) {
        try {
          await loadScript('sql-wasm.js');
        } catch (error) {
          await loadScript(SQLJS_CDN);
        }
      }
      if (!window.initSqlJs) {
        throw new Error('sql.js not available');
      }
      const config = getSqlInitConfig();
      sqlInitPromise = window.initSqlJs(config);
      sqlInitPromise = sqlInitPromise.catch(error => {
        sqlInitPromise = null;
        throw error;
      });
      return sqlInitPromise;
    }

    function isSqliteFile(file) {
      const name = file.name.toLowerCase();
      return name.endsWith('.db') || name.endsWith('.sqlite') || name.endsWith('.sqlite3');
    }

    function readFileAsText(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });
    }

    function readFileAsArrayBuffer(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(file);
      });
    }

    function queryRows(db, sql) {
      const stmt = db.prepare(sql);
      const rows = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      stmt.free();
      return rows;
    }

    function getTableSet(db) {
      return new Set(queryRows(db, "SELECT name FROM sqlite_master WHERE type='table'").map(row => row.name));
    }

    function buildDataFromDb(db) {
      const tables = getTableSet(db);
      if (!tables.has('knowledge_points')) {
        return null;
      }
      const hasTopics = tables.has('topics');
      const hasModules = tables.has('modules') && hasTopics;
      const hasQuestions = tables.has('questions');
      const hasExams = tables.has('exams');
      const hasQkp = tables.has('question_knowledge_points');

      const knowledgePoints = queryRows(db, `
        SELECT kp.id,
               kp.content${hasTopics ? ', t.name AS topic' : ', NULL AS topic'}${hasModules ? ', m.name AS module' : ', NULL AS module'}
        FROM knowledge_points kp
        ${hasTopics ? 'LEFT JOIN topics t ON kp.topic_id = t.id' : ''}
        ${hasModules ? 'LEFT JOIN modules m ON t.module_id = m.id' : ''}
        ORDER BY kp.id
      `).map(row => ({
        id: Number(row.id),
        content: row.content ?? '',
        topic: row.topic ?? null,
        module: row.module ?? null
      }));

      const questions = hasQuestions ? queryRows(db, `
        SELECT q.id,
               q.number,
               q.section,
               q.text,
               q.code AS question_code${hasExams ? ', e.code AS exam_code, e.year AS exam_year' : ', NULL AS exam_code, NULL AS exam_year'}
        FROM questions q
        ${hasExams ? 'LEFT JOIN exams e ON q.exam_id = e.id' : ''}
        ORDER BY q.id
      `).map(row => ({
        id: Number(row.id),
        number: Number(row.number),
        section: row.section ?? null,
        text: row.text ?? '',
        exam_code: row.exam_code || row.question_code || '',
        exam_year: row.exam_year != null ? Number(row.exam_year) : null
      })) : [];

      const qkp = hasQkp ? queryRows(db, `
        SELECT question_id, knowledge_point_id, score
        FROM question_knowledge_points
        ORDER BY question_id, knowledge_point_id
      `).map(row => ({
        question_id: Number(row.question_id),
        knowledge_point_id: Number(row.knowledge_point_id),
        score: Number(row.score) || 0
      })) : [];

      return {
        stats: {},
        knowledge_points: knowledgePoints,
        questions,
        qkp
      };
    }

    async function handleJsonFile(file) {
      try {
        const text = await readFileAsText(file);
        const raw = JSON.parse(text);
        applyData(raw, `${I18N.loadDbLoadedPrefix}${file.name}`);
      } catch (error) {
        if (elements.loadDbStatus) {
          elements.loadDbStatus.textContent = I18N.loadDbError;
        }
      }
    }

    async function handleWasmFile(file) {
      if (!file) {
        return;
      }
      if (elements.loadWasmStatus) {
        elements.loadWasmStatus.textContent = I18N.loadWasmLoading;
      }
      try {
        const buffer = await readFileAsArrayBuffer(file);
        sqlWasmBinary = new Uint8Array(buffer);
        sqlInitPromise = null;
        if (elements.loadWasmStatus) {
          elements.loadWasmStatus.textContent = `${I18N.loadWasmLoadedPrefix}${file.name}`;
        }
      } catch (error) {
        if (elements.loadWasmStatus) {
          elements.loadWasmStatus.textContent = I18N.loadWasmError;
        }
      }
    }

    async function handleSqliteFile(file) {
      let db = null;
      try {
        const buffer = await readFileAsArrayBuffer(file);
        const SQL = await getSqlModule();
        db = new SQL.Database(new Uint8Array(buffer));
        const raw = buildDataFromDb(db);
        applyData(raw, `${I18N.loadDbLoadedPrefix}${file.name} (SQLite)`);
      } catch (error) {
        if (elements.loadDbStatus) {
          elements.loadDbStatus.textContent = I18N.loadDbError;
        }
      } finally {
        if (db) {
          db.close();
        }
      }
    }

    function handleDbFile(file) {
      if (!file) {
        return;
      }
      if (elements.loadDbStatus) {
        elements.loadDbStatus.textContent = I18N.loadDbLoading;
      }
      if (isSqliteFile(file)) {
        handleSqliteFile(file);
      } else {
        handleJsonFile(file);
      }
    }

    elements.searchBtn.addEventListener('click', searchKnowledgePoints);
    elements.searchInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        searchKnowledgePoints();
      }
    });
    elements.clearBtn.addEventListener('click', clearSelection);
    elements.rankLimit.addEventListener('change', renderRanking);
    elements.loadWasmBtn.addEventListener('click', () => {
      elements.loadWasmInput.click();
    });
    elements.loadWasmInput.addEventListener('change', event => {
      const file = event.target.files[0];
      handleWasmFile(file);
      event.target.value = '';
    });
    elements.loadDbBtn.addEventListener('click', () => {
      elements.loadDbInput.click();
    });
    elements.loadDbInput.addEventListener('change', event => {
      const file = event.target.files[0];
      handleDbFile(file);
      event.target.value = '';
    });

    applyStaticText();
    buildIndex();
    setStats('-');
    renderRanking();
    renderSelectedPanel();
    renderQuestions([]);
    renderKpResults([], I18N.noKeyword);
  