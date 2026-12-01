/* 画面制御: モード、タイマー、入力、成績 */
(function () {
  'use strict';

  var Rules = window.KRules, Gen = window.KGenerator, Render = window.KRender;

  var BASE_FIRST = 600;                          // 開始から第1判断の表示まで(ms)
  var GAP = { statue: 3000, teleport: 4500 };    // 第1判断から玉の表示まで(ms)
  var CONFIRM_REVEAL = 2000;                     // 確認モード: 玉の表示から正解表示まで
  var CONFIRM_NEXT = 5000;                       // 確認モード: 正解表示から次の問題まで
  var EYE_MS = 1500;                             // テレポ後: 像の目を表示しておく時間
  // 各回答欄を押せるようになる段階（体を動かす順）
  var ROW_STAGE = { statue: [1, 2, 2], teleport: [2, 2, 2] };
  var STATS_KEY = 'kefka-sim-stats-v1';

  var $ = function (id) { return document.getElementById(id); };
  var svg = $('field');
  var compact = window.matchMedia('(max-width: 600px)');

  var state = {
    running: false, paused: false, bag: null, problem: null, stage: 0,
    answers: [], t1: 0, t2: 0, firstMs: null, lastMs: null, timers: []
  };

  function opt() {
    return {
      mode: $('mode').value,
      scope: $('scope').value,
      speed: parseFloat($('speed').value),
      keepFirst: $('keepFirst').checked,
      view: $('view').value
    };
  }

  function later(fn, ms) { state.timers.push(setTimeout(fn, ms)); }
  function clearTimers() { state.timers.forEach(clearTimeout); state.timers = []; }

  function newBag() { state.bag = new Gen.ShuffleBag(Gen.patternsForScope(opt().scope)); }

  // ---- 描画 ----
  // 線・目の表示: 神々の像は玉が出るまで、テレポ後は EYE_MS だけ（「ずっと表示」と正解表示時は常に表示）
  function showFirst() {
    var o = opt();
    return !!state.problem && state.stage >= 1 && (state.stage >= 3 || o.keepFirst || !state.firstHidden);
  }
  function draw() {
    var r = opt().view === 'map' ? Render : window.KRender3D;
    r.render(svg, state.problem, state.stage, { showFirst: showFirst(), compact: compact.matches });
  }

  function cast(name, ms) {
    var fill = $('castFill');
    $('castName').textContent = name || '　';
    fill.style.transition = 'none';
    fill.style.width = '0';
    if (name && ms > 0) {
      void fill.offsetWidth;
      fill.style.transition = 'width ' + ms + 'ms linear';
      fill.style.width = '100%';
    } else if (name) {
      fill.style.width = '100%';
    }
  }

  function buildRows() {
    var p = state.problem, rows = $('rows');
    rows.innerHTML = '';
    if (!p) return;
    Rules.CHOICES[p.gimmick].forEach(function (c, i) {
      var row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = '<div class="cap"><span class="num">' + (i + 1) + '</span>' + c.label + '</div>';
      c.options.forEach(function (o, side) {
        var b = document.createElement('button');
        b.textContent = o;
        b.dataset.row = i; b.dataset.side = side;
        b.addEventListener('click', function () { answer(i, side); });
        row.appendChild(b);
      });
      rows.appendChild(row);
    });
    updateRows();
  }

  function updateRows() {
    var p = state.problem;
    if (!p) return;
    var practice = opt().mode === 'practice';
    var done = state.stage >= 3;
    var cur = state.answers.length;
    Array.prototype.forEach.call($('rows').children, function (row, i) {
      row.classList.toggle('current', !done && practice && i === cur && state.stage >= ROW_STAGE[p.gimmick][i]);
      Array.prototype.forEach.call(row.querySelectorAll('button'), function (b) {
        var val = Rules.CHOICES[p.gimmick][i].options[+b.dataset.side];
        b.disabled = done || !practice || i !== cur || state.stage < ROW_STAGE[p.gimmick][i];
        b.classList.toggle('chosen', state.answers[i] === val && !done);
        b.classList.toggle('right-ans', done && p.answer[i] === val);
        b.classList.toggle('wrong-ans', done && state.answers[i] === val && p.answer[i] !== val);
      });
    });
  }

  // ---- 進行 ----
  function start() {
    if (!state.bag) newBag();
    state.running = true;
    $('startBtn').hidden = true;
    nextProblem();
  }

  // 次の問題へ（未回答のまま進んだ場合は成績に記録しない）
  function nextProblem() {
    runProblem(Gen.createProblem(state.bag.next()));
  }

  // 同じ問題を最初から（見逃したとき用）
  function restartProblem() {
    if (state.problem) runProblem(state.problem);
  }

  function runProblem(problem) {
    clearTimers();
    var o = opt();
    state.problem = problem;
    state.stage = 0; state.answers = []; state.firstMs = null; state.lastMs = null; state.firstHidden = false;
    state.paused = false;
    $('gimmickName').textContent = Rules.GIMMICK_NAME[state.problem.gimmick];
    if (compact.matches) $('settings').open = false;
    $('result').hidden = true;
    $('nextBtn').hidden = false;
    $('restartBtn').hidden = false;
    $('pauseBtn').hidden = o.mode !== 'confirm';
    $('pauseBtn').textContent = '一時停止';
    buildRows();
    draw();
    var gap = GAP[state.problem.gimmick] * o.speed;
    cast(state.problem.gimmick === 'statue' ? '神々の像' : 'ずびずばテレポ', BASE_FIRST);
    later(function () { setStage(1); cast('なぞなぞマジック待ち…', gap); }, BASE_FIRST);
    // 線は玉が出るまで、目は EYE_MS だけ表示（「同時に表示」でも最低 EYE_MS は見えるようにする）
    var hideAt = state.problem.gimmick === 'teleport' ? EYE_MS : Math.max(gap, EYE_MS);
    later(function () { state.firstHidden = true; if (state.stage < 3) draw(); }, BASE_FIRST + hideAt);
    later(function () { setStage(2); cast('なぞなぞマジック', 0); }, BASE_FIRST + gap);
  }

  function setStage(s) {
    var now = performance.now();
    if (s >= 1 && state.stage < 1) state.t1 = now;
    if (s >= 2 && state.stage < 2) state.t2 = now;
    state.stage = Math.max(state.stage, s);
    draw();
    updateRows();
    if (s === 2 && opt().mode === 'confirm') later(reveal, CONFIRM_REVEAL);
  }

  function answer(row, side) {
    var p = state.problem;
    if (!p || state.stage >= 3 || opt().mode !== 'practice') return;
    if (row !== state.answers.length || state.stage < ROW_STAGE[p.gimmick][row]) return;
    var now = performance.now();
    state.answers.push(Rules.CHOICES[p.gimmick][row].options[side]);
    if (row === 0 && p.gimmick === 'statue') state.firstMs = now - state.t1;
    if (state.answers.length === 3) {
      state.lastMs = now - state.t2;
      reveal();
    } else {
      updateRows();
    }
  }

  function reveal() {
    var p = state.problem, o = opt();
    clearTimers();
    // 「同時に表示」で第1判断を飛ばした場合にも全要素を出す
    if (state.stage < 2) setStage(2);
    state.stage = 3;
    draw();
    cast('', 0);
    var practice = o.mode === 'practice';
    var res = practice ? Rules.judge(p, state.answers) : null;
    if (practice) recordStats(p.gimmick, res.correct, state.lastMs);
    var html = '';
    if (practice) html += '<div class="verdict ' + (res.correct ? 'ok' : 'ng') + '">' + (res.correct ? '正解！' : '不正解') + '</div>';
    html += '<div class="answer">' + p.answer.join('・') + '</div><ol>';
    p.explanation.forEach(function (line, i) {
      var ng = practice && !res.items[i].ok;
      html += '<li class="' + (ng ? 'ng' : '') + '">' + line + (ng ? '（あなた: ' + (res.items[i].given || '—') + '）' : '') + '</li>';
    });
    html += '</ol>';
    if (practice) {
      var t = [];
      if (state.firstMs != null) t.push('線→1つ目: ' + (state.firstMs / 1000).toFixed(2) + '秒');
      if (state.lastMs != null) t.push('玉→全回答: ' + (state.lastMs / 1000).toFixed(2) + '秒');
      if (t.length) html += '<div class="time">' + t.join('　') + '</div>';
    }
    $('result').innerHTML = html;
    $('result').hidden = false;
    updateRows();
    renderStats();
    if (!practice && !state.paused) later(nextProblem, CONFIRM_NEXT);
  }

  function togglePause() {
    if (opt().mode !== 'confirm' || !state.running) return;
    state.paused = !state.paused;
    $('pauseBtn').textContent = state.paused ? '再開' : '一時停止';
    if (state.paused) { if (state.stage >= 3) clearTimers(); }
    else if (state.stage >= 3) later(nextProblem, 1500);
  }

  // ---- 成績 ----
  function loadStats() {
    try { return JSON.parse(localStorage.getItem(STATS_KEY)) || {}; } catch (e) { return {}; }
  }
  var session = { statue: { n: 0, ok: 0, ms: 0, msN: 0 }, teleport: { n: 0, ok: 0, ms: 0, msN: 0 } };
  function recordStats(g, ok, ms) {
    [session, null].forEach(function (target) {
      var all = target || loadStats();
      var s = all[g] || { n: 0, ok: 0, ms: 0, msN: 0 };
      s.n++; if (ok) s.ok++;
      if (ok && ms != null) { s.ms += ms; s.msN++; }
      all[g] = s;
      if (!target) { try { localStorage.setItem(STATS_KEY, JSON.stringify(all)); } catch (e) { /* 保存できなくても続行 */ } }
    });
  }
  function fmt(s) {
    if (!s || !s.n) return '—';
    return '<b>' + s.ok + '/' + s.n + '</b>（' + Math.round(s.ok / s.n * 100) + '%）' +
      (s.msN ? ' 正解時平均 ' + (s.ms / s.msN / 1000).toFixed(2) + '秒' : '');
  }
  function renderStats() {
    var all = loadStats();
    $('stats').innerHTML =
      '今回　神々の像: ' + fmt(session.statue) + '<br>今回　テレポ後: ' + fmt(session.teleport) +
      '<br>累計　神々の像: ' + fmt(all.statue) + '<br>累計　テレポ後: ' + fmt(all.teleport);
  }

  // ---- イベント ----
  $('startBtn').addEventListener('click', start);
  $('nextBtn').addEventListener('click', function () { if (state.running) nextProblem(); });
  $('restartBtn').addEventListener('click', function () { if (state.running) restartProblem(); });
  $('pauseBtn').addEventListener('click', togglePause);
  $('resetStats').addEventListener('click', function () {
    if (!confirm('成績をリセットしますか？')) return;
    try { localStorage.removeItem(STATS_KEY); } catch (e) { /* noop */ }
    session.statue = { n: 0, ok: 0, ms: 0, msN: 0 }; session.teleport = { n: 0, ok: 0, ms: 0, msN: 0 };
    renderStats();
  });
  $('scope').addEventListener('change', function () { newBag(); if (state.running) nextProblem(); });
  $('mode').addEventListener('change', function () { if (state.running) nextProblem(); });
  $('keepFirst').addEventListener('change', draw);
  $('view').addEventListener('change', draw);
  ['view', 'mode', 'scope', 'speed', 'keepFirst'].forEach(function (id) {
    $(id).addEventListener('change', function () { $(id).blur(); });
  });

  document.addEventListener('keydown', function (e) {
    if (e.target && e.target.tagName === 'SELECT') return;
    var k = e.key;
    if (k === ' ' || k === 'Enter') {
      e.preventDefault();
      if (!state.running) start();
      else if (state.stage >= 3) nextProblem();
      else if (opt().mode === 'confirm') togglePause();
      return;
    }
    if ((k === 'r' || k === 'R') && state.running) { e.preventDefault(); restartProblem(); return; }
    if ((k === 'n' || k === 'N') && state.running) { e.preventDefault(); nextProblem(); return; }
    var side = (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'f' || k === 'F') ? 0 : (k === 'ArrowDown' || k === 'ArrowRight' || k === 'j' || k === 'J') ? 1 : -1;
    if (side >= 0 && state.running) { e.preventDefault(); answer(state.answers.length, side); }
  });

  if (compact.addEventListener) compact.addEventListener('change', draw);
  if (!compact.matches) $('settings').open = true;
  draw();
  renderStats();
})();
