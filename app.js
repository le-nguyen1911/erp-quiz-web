(() => {
  const TOPICS = window.ERP_TOPICS || [];
  const ALL_QUESTIONS = window.ERP_QUESTIONS || [];
  const STORAGE_KEY = 'erp_quiz_stats_v1';
  const THEME_KEY = 'erp_quiz_theme';

  // App state
  let selectedTopic = 'all';
  let selectedMode = 'practice'; // 'practice' | 'exam'
  let quizQuestions = [];
  let currentIndex = 0;
  let userAnswers = {}; // questionId -> selectedOptionIndex
  let flaggedIds = new Set();
  let timerSeconds = 0;
  let timerHandle = null;
  let activeReviewFilter = 'all';

  // DOM Elements
  const homeScreen = document.getElementById('homeScreen');
  const quizScreen = document.getElementById('quizScreen');
  const resultScreen = document.getElementById('resultScreen');

  const themeToggle = document.getElementById('themeToggle');
  const themeIcon = document.getElementById('themeIcon');
  const brandHome = document.getElementById('brandHome');

  const totalQuestionsCount = document.getElementById('totalQuestionsCount');
  const bestScoreStat = document.getElementById('bestScoreStat');
  const attemptsStat = document.getElementById('attemptsStat');
  const topicListEl = document.getElementById('topicList');
  const modeSelector = document.getElementById('modeSelector');
  const questionCountSelect = document.getElementById('questionCountSelect');
  const shuffleToggle = document.getElementById('shuffleToggle');
  const startQuizBtn = document.getElementById('startQuizBtn');

  const quizTopicBadge = document.getElementById('quizTopicBadge');
  const questionCounter = document.getElementById('questionCounter');
  const timerDisplay = document.getElementById('timerDisplay');
  const flagBtn = document.getElementById('flagBtn');
  const quitBtn = document.getElementById('quitBtn');
  const progressFill = document.getElementById('progressFill');
  const questionDifficulty = document.getElementById('questionDifficulty');
  const questionRef = document.getElementById('questionRef');
  const questionText = document.getElementById('questionText');
  const optionsList = document.getElementById('optionsList');
  const explanationBox = document.getElementById('explanationBox');
  const explanationTitle = document.getElementById('explanationTitle');
  const explanationText = document.getElementById('explanationText');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const submitQuizBtn = document.getElementById('submitQuizBtn');
  const sidebarSubmitBtn = document.getElementById('sidebarSubmitBtn');
  const navigatorGrid = document.getElementById('navigatorGrid');
  const answeredCountText = document.getElementById('answeredCountText');

  const scoreRing = document.getElementById('scoreRing');
  const resultPercent = document.getElementById('resultPercent');
  const resultFraction = document.getElementById('resultFraction');
  const resultGradeBadge = document.getElementById('resultGradeBadge');
  const resultHeadline = document.getElementById('resultHeadline');
  const resultSubtext = document.getElementById('resultSubtext');
  const metricCorrect = document.getElementById('metricCorrect');
  const metricWrong = document.getElementById('metricWrong');
  const metricTime = document.getElementById('metricTime');
  const retryWrongBtn = document.getElementById('retryWrongBtn');
  const retryAllBtn = document.getElementById('retryAllBtn');
  const backHomeBtn = document.getElementById('backHomeBtn');
  const topicBreakdown = document.getElementById('topicBreakdown');
  const reviewList = document.getElementById('reviewList');

  // Theme initialization
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    themeIcon.textContent = saved === 'dark' ? '☀️' : '🌙';
  }

  themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
    themeIcon.textContent = next === 'dark' ? '☀️' : '🌙';
  });

  // Stats helpers
  function loadStats() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { attempts: 0, bestPercent: null };
    } catch {
      return { attempts: 0, bestPercent: null };
    }
  }

  function saveAttemptStat(percent) {
    const stats = loadStats();
    stats.attempts += 1;
    stats.bestPercent = stats.bestPercent === null ? percent : Math.max(stats.bestPercent, percent);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    renderHomeStats();
  }

  function renderHomeStats() {
    const stats = loadStats();
    totalQuestionsCount.textContent = ALL_QUESTIONS.length;
    attemptsStat.textContent = stats.attempts;
    bestScoreStat.textContent = stats.bestPercent !== null ? `${stats.bestPercent}%` : '—';
  }

  function renderTopics() {
    topicListEl.innerHTML = '';
    TOPICS.forEach((topic) => {
      const count = topic.id === 'all'
        ? ALL_QUESTIONS.length
        : ALL_QUESTIONS.filter((q) => q.topic === topic.id).length;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `topic-item ${selectedTopic === topic.id ? 'active' : ''}`;
      btn.innerHTML = `
        <div>
          <div class="topic-name">${topic.name}</div>
          <div class="topic-desc">${topic.description}</div>
        </div>
        <span class="topic-count">${count} câu</span>
      `;
      btn.addEventListener('click', () => {
        selectedTopic = topic.id;
        renderTopics();
      });
      topicListEl.appendChild(btn);
    });
  }

  modeSelector.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      modeSelector.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedMode = btn.dataset.mode;
    });
  });

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function prepareQuestionOptions(q, shouldShuffle) {
    if (!shouldShuffle) {
      return { ...q };
    }
    const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.answer }));
    const shuffled = shuffleArray(indexed);
    return {
      ...q,
      options: shuffled.map((o) => o.text),
      answer: shuffled.findIndex((o) => o.isCorrect),
    };
  }

  function startQuiz(customQuestions = null) {
    const shouldShuffle = shuffleToggle.checked;
    let pool = customQuestions
      ? customQuestions
      : (selectedTopic === 'all'
        ? ALL_QUESTIONS
        : ALL_QUESTIONS.filter((q) => q.topic === selectedTopic));

    if (shouldShuffle) {
      pool = shuffleArray(pool);
    }

    const limitVal = questionCountSelect.value;
    if (!customQuestions && limitVal !== 'all') {
      pool = pool.slice(0, Number(limitVal));
    }

    quizQuestions = pool.map((q) => prepareQuestionOptions(q, shouldShuffle));
    currentIndex = 0;
    userAnswers = {};
    flaggedIds = new Set();
    timerSeconds = 0;

    showScreen('quiz');
    startTimer();
    renderQuestion();
  }

  function showScreen(name) {
    homeScreen.classList.toggle('hidden', name !== 'home');
    quizScreen.classList.toggle('hidden', name !== 'quiz');
    resultScreen.classList.toggle('hidden', name !== 'result');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function startTimer() {
    stopTimer();
    timerDisplay.textContent = `⏱ ${formatTime(timerSeconds)}`;
    timerHandle = setInterval(() => {
      timerSeconds += 1;
      timerDisplay.textContent = `⏱ ${formatTime(timerSeconds)}`;
    }, 1000);
  }

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function getTopicName(topicId) {
    return TOPICS.find((t) => t.id === topicId)?.name || topicId;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function buildDeepDiveHtml(q) {
    if (!q.deepDive) return '';
    const rows = [];
    if (q.deepDive.mechanism) {
      rows.push(`<div class="deep-dive-item"><span class="deep-dive-badge">Cơ chế sâu</span>${escapeHtml(q.deepDive.mechanism)}</div>`);
    }
    if (q.deepDive.inProject) {
      rows.push(`<div class="deep-dive-item"><span class="deep-dive-badge ok">Trong ERP_SYSTEM</span>${escapeHtml(q.deepDive.inProject)}</div>`);
    }
    if (q.deepDive.interviewTip) {
      rows.push(`<div class="deep-dive-item"><span class="deep-dive-badge warn">Hỏi xoáy / Lưu ý</span>${escapeHtml(q.deepDive.interviewTip)}</div>`);
    }
    return rows.length ? `<div class="deep-dive-list">${rows.join('')}</div>` : '';
  }

  function renderQuestion() {
    const q = quizQuestions[currentIndex];
    if (!q) return;

    const total = quizQuestions.length;
    const answeredCount = Object.keys(userAnswers).length;
    const chosen = userAnswers[q.id];
    const hasAnswered = chosen !== undefined;

    quizTopicBadge.textContent = getTopicName(q.topic);
    questionCounter.textContent = `Câu ${currentIndex + 1} / ${total}`;
    progressFill.style.width = `${Math.round(((currentIndex + 1) / total) * 100)}%`;
    questionDifficulty.textContent = q.difficulty;
    questionRef.textContent = q.ref || '';
    questionText.textContent = q.question;

    flagBtn.textContent = flaggedIds.has(q.id) ? '🚩 Đã đánh dấu' : '🚩 Đánh dấu';

    const letters = ['A', 'B', 'C', 'D'];
    optionsList.innerHTML = '';

    q.options.forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn';

      if (selectedMode === 'practice' && hasAnswered) {
        btn.disabled = true;
        if (idx === q.answer) {
          btn.classList.add('correct');
        } else if (idx === chosen) {
          btn.classList.add('wrong');
        }
      } else if (idx === chosen) {
        btn.classList.add('selected');
      }

      btn.innerHTML = `
        <span class="option-key">${letters[idx]}</span>
        <span>${optText}</span>
      `;
      btn.addEventListener('click', () => selectAnswer(q.id, idx));
      optionsList.appendChild(btn);
    });

    if (selectedMode === 'practice' && hasAnswered) {
      const isCorrect = chosen === q.answer;
      explanationBox.classList.remove('hidden', 'correct-box', 'wrong-box');
      explanationBox.classList.add(isCorrect ? 'correct-box' : 'wrong-box');
      explanationTitle.textContent = isCorrect
        ? '✓ Chính xác!'
        : `✗ Chưa đúng — Đáp án đúng là ${letters[q.answer]}`;
      explanationText.innerHTML = `${escapeHtml(q.explanation)}${buildDeepDiveHtml(q)}`;
    } else {
      explanationBox.classList.add('hidden');
    }

    prevBtn.disabled = currentIndex === 0;
    const isLast = currentIndex === total - 1;
    nextBtn.classList.toggle('hidden', isLast);
    submitQuizBtn.classList.toggle('hidden', !isLast);

    answeredCountText.textContent = `${answeredCount}/${total} đã chọn`;
    renderNavigator();
  }

  function selectAnswer(questionId, optionIdx) {
    if (selectedMode === 'practice' && userAnswers[questionId] !== undefined) {
      return;
    }
    userAnswers[questionId] = optionIdx;
    renderQuestion();
  }

  function renderNavigator() {
    navigatorGrid.innerHTML = '';
    quizQuestions.forEach((q, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'nav-dot';
      if (idx === currentIndex) dot.classList.add('current');
      else if (userAnswers[q.id] !== undefined) dot.classList.add('answered');
      if (flaggedIds.has(q.id)) dot.classList.add('flagged');
      dot.textContent = idx + 1;
      dot.addEventListener('click', () => {
        currentIndex = idx;
        renderQuestion();
      });
      navigatorGrid.appendChild(dot);
    });
  }

  function submitQuiz() {
    const unanswered = quizQuestions.length - Object.keys(userAnswers).length;
    if (unanswered > 0) {
      const ok = window.confirm(`Bạn còn ${unanswered} câu chưa chọn đáp án. Bạn vẫn muốn nộp bài chứ?`);
      if (!ok) return;
    }

    stopTimer();
    let correct = 0;
    const wrongQuestions = [];
    const byTopic = {};

    quizQuestions.forEach((q) => {
      if (!byTopic[q.topic]) byTopic[q.topic] = { total: 0, correct: 0 };
      byTopic[q.topic].total += 1;

      if (userAnswers[q.id] === q.answer) {
        correct += 1;
        byTopic[q.topic].correct += 1;
      } else {
        wrongQuestions.push(q);
      }
    });

    const total = quizQuestions.length;
    const wrong = total - correct;
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0;

    saveAttemptStat(percent);

    // Render result hero
    const deg = Math.round((percent / 100) * 360);
    scoreRing.style.background = `conic-gradient(var(--primary) ${deg}deg, var(--border) ${deg}deg)`;
    resultPercent.textContent = `${percent}%`;
    resultFraction.textContent = `${correct}/${total}`;
    metricCorrect.textContent = correct;
    metricWrong.textContent = wrong;
    metricTime.textContent = formatTime(timerSeconds);

    if (percent >= 85) {
      resultGradeBadge.textContent = 'Xuất sắc';
      resultHeadline.textContent = 'Bạn nắm rất vững kiến trúc & nghiệp vụ ERP_SYSTEM!';
      resultSubtext.textContent = 'Sẵn sàng tự tin trả lời phỏng vấn chuyên sâu và xử lý sự cố thực tế.';
    } else if (percent >= 65) {
      resultGradeBadge.textContent = 'Khá tốt';
      resultHeadline.textContent = 'Nền tảng tốt — Hãy ôn thêm vài điểm chi tiết';
      resultSubtext.textContent = 'Xem lại các câu trả lời sai bên dưới để củng cố kiến thức thực chiến.';
    } else {
      resultGradeBadge.textContent = 'Cần ôn thêm';
      resultHeadline.textContent = 'Nên luyện tập lại theo từng chủ đề';
      resultSubtext.textContent = 'Dùng nút "Làm lại các câu sai" hoặc chuyển sang chế độ Luyện tập để xem giải thích từng câu.';
    }

    // Retry wrong button
    retryWrongBtn.classList.toggle('hidden', wrongQuestions.length === 0);
    retryWrongBtn.onclick = () => startQuiz(wrongQuestions);

    // Topic breakdown
    topicBreakdown.innerHTML = '';
    Object.entries(byTopic).forEach(([topicId, stat]) => {
      const pct = Math.round((stat.correct / stat.total) * 100);
      const row = document.createElement('div');
      row.className = 'breakdown-row';
      row.innerHTML = `
        <strong>${getTopicName(topicId)}</strong>
        <div class="breakdown-bar"><div class="breakdown-fill" style="width:${pct}%"></div></div>
        <span>${stat.correct}/${stat.total} (${pct}%)</span>
      `;
      topicBreakdown.appendChild(row);
    });

    activeReviewFilter = 'all';
    updateReviewFilterButtons();
    renderReviewList();
    showScreen('result');
  }

  function updateReviewFilterButtons() {
    document.querySelectorAll('[data-review-filter]').forEach((btn) => {
      const active = btn.dataset.reviewFilter === activeReviewFilter;
      btn.classList.toggle('btn-primary', active);
      btn.classList.toggle('btn-outline', !active);
    });
  }

  function renderReviewList() {
    const letters = ['A', 'B', 'C', 'D'];
    reviewList.innerHTML = '';

    const items = quizQuestions
      .map((q, idx) => ({ q, idx, chosen: userAnswers[q.id] }))
      .filter(({ q, chosen }) => activeReviewFilter === 'all' || chosen !== q.answer);

    if (items.length === 0) {
      reviewList.innerHTML = '<p style="color:var(--text-muted)">Không có câu sai nào. Tuyệt vời!</p>';
      return;
    }

    items.forEach(({ q, idx, chosen }) => {
      const isCorrect = chosen === q.answer;
      const div = document.createElement('div');
      div.className = `review-item ${isCorrect ? 'is-correct' : 'is-wrong'}`;
      const chosenText = chosen !== undefined ? `${letters[chosen]}. ${q.options[chosen]}` : 'Chưa trả lời';
      const correctText = `${letters[q.answer]}. ${q.options[q.answer]}`;

      div.innerHTML = `
        <div class="review-item-head">
          <span>Câu ${idx + 1} · ${getTopicName(q.topic)}</span>
          <span>${q.ref || ''}</span>
        </div>
        <div class="review-q">${q.question}</div>
        <div class="review-ans">
          <div><strong>Bạn chọn:</strong> <span class="${isCorrect ? 'text-success' : 'text-danger'}">${chosenText}</span></div>
          ${!isCorrect ? `<div><strong>Đáp án đúng:</strong> <span class="text-success">${correctText}</span></div>` : ''}
        </div>
        <div class="review-exp"><strong>Giải thích:</strong> ${escapeHtml(q.explanation)}${buildDeepDiveHtml(q)}</div>
      `;
      reviewList.appendChild(div);
    });
  }

  // Event bindings
  startQuizBtn.addEventListener('click', () => startQuiz());
  prevBtn.addEventListener('click', () => {
    if (currentIndex > 0) {
      currentIndex -= 1;
      renderQuestion();
    }
  });
  nextBtn.addEventListener('click', () => {
    if (currentIndex < quizQuestions.length - 1) {
      currentIndex += 1;
      renderQuestion();
    }
  });
  submitQuizBtn.addEventListener('click', submitQuiz);
  sidebarSubmitBtn.addEventListener('click', submitQuiz);

  flagBtn.addEventListener('click', () => {
    const q = quizQuestions[currentIndex];
    if (!q) return;
    if (flaggedIds.has(q.id)) flaggedIds.delete(q.id);
    else flaggedIds.add(q.id);
    renderQuestion();
  });

  function goHomeWithConfirm() {
    if (!quizScreen.classList.contains('hidden')) {
      const ok = window.confirm('Bạn đang làm bài. Thoát về trang chủ sẽ hủy tiến độ hiện tại?');
      if (!ok) return;
      stopTimer();
    }
    showScreen('home');
  }

  quitBtn.addEventListener('click', goHomeWithConfirm);
  brandHome.addEventListener('click', goHomeWithConfirm);
  backHomeBtn.addEventListener('click', () => showScreen('home'));
  retryAllBtn.addEventListener('click', () => startQuiz());

  document.querySelectorAll('[data-review-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeReviewFilter = btn.dataset.reviewFilter;
      updateReviewFilterButtons();
      renderReviewList();
    });
  });

  // Keyboard shortcuts during quiz
  document.addEventListener('keydown', (e) => {
    if (quizScreen.classList.contains('hidden')) return;
    const key = e.key.toLowerCase();
    const keyMap = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
    if (key in keyMap) {
      const q = quizQuestions[currentIndex];
      if (q && keyMap[key] < q.options.length) {
        selectAnswer(q.id, keyMap[key]);
      }
    } else if (e.key === 'ArrowRight') {
      if (currentIndex < quizQuestions.length - 1) {
        currentIndex += 1;
        renderQuestion();
      }
    } else if (e.key === 'ArrowLeft') {
      if (currentIndex > 0) {
        currentIndex -= 1;
        renderQuestion();
      }
    }
  });

  // Init
  initTheme();
  renderHomeStats();
  renderTopics();
})();
