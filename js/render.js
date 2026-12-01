/*
 * SVG描画: 問題の状態から毎回まるごと再描画する。
 * stage 0: フィールドのみ / 1: 第1判断（線 or 目） / 2: なぞなぞマジック（玉・頭上マーク・床） / 3: 正解表示
 * 座標系: 北が上。フィールド半径 210。
 */
(function (root) {
  'use strict';

  var R_FIELD = 210;
  var STATUE = { x: 0, y: -250 };
  var COLORS = { tank: '#3b78e7', healer: '#3faa4f', dps: '#d2463c' };

  var WAYMARKS = [
    { t: 'A', x: 0, y: -180, c: '#ff5a7a' }, { t: 'B', x: 180, y: 0, c: '#ffd54a' },
    { t: 'C', x: 0, y: 180, c: '#5ab4ff' }, { t: 'D', x: -180, y: 0, c: '#c58bff' },
    { t: '1', x: -127, y: -127, c: '#ff5a7a' }, { t: '2', x: 127, y: -127, c: '#ffd54a' },
    { t: '3', x: 127, y: 127, c: '#5ab4ff' }, { t: '4', x: -127, y: 127, c: '#c58bff' }
  ];

  // 神々の像1回目: 東西一列（攻略サイトの図の並び）
  var POS_STATUE = {
    H2: [-168, 105], H1: [-128, 105], ST: [-88, 105], MT: [-48, 105],
    D1: [48, 105], D2: [88, 105], D3: [128, 105], D4: [168, 105]
  };
  // テレポ後: 近接が内、遠隔が外（攻略サイトのテレポ散開図）
  var d = Math.SQRT1_2;
  function diag(sx, sy, r) { return [Math.round(sx * d * r), Math.round(sy * d * r)]; }
  var POS_TELEPORT = {
    MT: diag(-1, -1, 112), D3: diag(-1, -1, 172),
    ST: diag(1, -1, 112), D4: diag(1, -1, 172),
    D2: diag(1, 1, 112), H2: diag(1, 1, 172),
    D1: diag(-1, 1, 112), H1: diag(-1, 1, 172)
  };
  var ROLE = { MT: 'tank', ST: 'tank', H1: 'healer', H2: 'healer', D1: 'dps', D2: 'dps', D3: 'dps', D4: 'dps' };
  var TH = ['MT', 'ST', 'H1', 'H2'];
  var DPS = ['D1', 'D2', 'D3', 'D4'];

  // ケフカの上下の輪
  var ORB_UP = { x: 0, y: -62 };
  var ORB_DOWN = { x: 0, y: 46 };

  function defs() {
    return '<defs>' +
      '<radialGradient id="g-floor" cx="0" cy="0" r="1" gradientUnits="objectBoundingBox" fx="0.5" fy="0.5">' +
      '<stop offset="0" stop-color="#3a4150"/><stop offset="1" stop-color="#1c2029"/></radialGradient>' +
      '<radialGradient id="g-orb-real" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#e6f6ff"/>' +
      '<stop offset="0.35" stop-color="#58b6ff"/><stop offset="1" stop-color="#0f3e8c"/></radialGradient>' +
      '<radialGradient id="g-orb-fake" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#ffb08a"/>' +
      '<stop offset="0.45" stop-color="#e0302a"/><stop offset="1" stop-color="#6a0d0d"/></radialGradient>' +
      '<clipPath id="clip-field"><circle cx="0" cy="0" r="' + R_FIELD + '"/></clipPath>' +
      '<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/>' +
      '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '</defs>';
  }

  function field() {
    var s = '<circle cx="0" cy="0" r="' + (R_FIELD + 6) + '" fill="#0d0f14" stroke="#566075" stroke-width="2"/>';
    s += '<circle cx="0" cy="0" r="' + R_FIELD + '" fill="url(#g-floor)"/>';
    // 床の格子模様
    s += '<g clip-path="url(#clip-field)" stroke="#2e3442" stroke-width="1">';
    for (var i = -200; i <= 200; i += 40) {
      s += '<line x1="' + i + '" y1="-220" x2="' + i + '" y2="220"/><line x1="-220" y1="' + i + '" x2="220" y2="' + i + '"/>';
    }
    s += '</g>';
    s += '<circle cx="0" cy="0" r="105" fill="none" stroke="#3d4557" stroke-dasharray="4 6"/>';
    return s;
  }

  function waymarks() {
    return WAYMARKS.map(function (w) {
      var shape = /[A-D]/.test(w.t)
        ? '<circle cx="' + w.x + '" cy="' + w.y + '" r="13" fill="none" stroke="' + w.c + '" stroke-width="2" opacity="0.8"/>'
        : '<rect x="' + (w.x - 12) + '" y="' + (w.y - 12) + '" width="24" height="24" fill="none" stroke="' + w.c + '" stroke-width="2" opacity="0.8"/>';
      return shape + '<text x="' + w.x + '" y="' + (w.y + 6) + '" text-anchor="middle" class="wm" fill="' + w.c + '">' + w.t + '</text>';
    }).join('');
  }

  // ブリザガ: 扇（対角の90度扇2つ）
  function fans(variant) {
    var r = R_FIELD + 10;
    var quads = variant === 0 ? [[-90, 0], [90, 180]] : [[180, 270], [0, 90]];
    return '<g clip-path="url(#clip-field)" class="floor-aoe">' + quads.map(function (q) {
      var a0 = q[0] * Math.PI / 180, a1 = q[1] * Math.PI / 180;
      return '<path d="M0 0 L' + (r * Math.cos(a0)).toFixed(1) + ' ' + (r * Math.sin(a0)).toFixed(1) +
        ' A' + r + ' ' + r + ' 0 0 1 ' + (r * Math.cos(a1)).toFixed(1) + ' ' + (r * Math.sin(a1)).toFixed(1) + ' Z"/>';
    }).join('') + '</g>';
  }

  // サンダガ: 斜めの帯
  function bands(variant, shift) {
    var rot = variant === 0 ? 45 : -45;
    var w = 56, start = -280 + (shift ? w : 0);
    var s = '<g clip-path="url(#clip-field)" class="floor-aoe"><g transform="rotate(' + rot + ')">';
    for (var x = start; x < 300; x += w * 2) {
      s += '<rect x="' + x + '" y="-320" width="' + w + '" height="640"/>';
    }
    return s + '</g></g>';
  }

  function statueFigure(problem, stage) {
    var x = STATUE.x, y = STATUE.y;
    var s = '<g class="statue">' +
      '<path d="M' + (x - 34) + ' ' + (y + 30) + ' Q' + x + ' ' + (y - 46) + ' ' + (x + 34) + ' ' + (y + 30) + ' Z" fill="#8a8f9c" stroke="#c9ced8" stroke-width="1.5"/>' +
      '<circle cx="' + x + '" cy="' + (y - 20) + '" r="11" fill="#9da2ae" stroke="#c9ced8"/>' +
      '<text x="' + (x + 46) + '" y="' + (y + 8) + '" class="lbl-sm" fill="#aab">像</text></g>';
    if (problem.gimmick === 'teleport' && stage >= 1 && problem.eye) s += eyeMark(problem.eye, x, y + 4);
    return s;
  }

  function eyeMark(kind, x, y) {
    var purple = kind === 'purple';
    var fill = purple ? '#9b2cf0' : '#ffb21f';
    var edge = purple ? '#e0a6ff' : '#ff5b2e';
    var s = '<g class="eye" filter="url(#glow)">' +
      '<path d="M' + (x - 30) + ' ' + y + ' Q' + x + ' ' + (y - 24) + ' ' + (x + 30) + ' ' + y + ' Q' + x + ' ' + (y + 24) + ' ' + (x - 30) + ' ' + y + ' Z" fill="' + fill + '" stroke="' + edge + '" stroke-width="2.5"/>';
    if (purple) {
      s += '<circle cx="' + x + '" cy="' + y + '" r="8" fill="#f3d9ff"/><circle cx="' + x + '" cy="' + y + '" r="4" fill="#4b0a7a"/>';
    } else {
      s += '<text x="' + x + '" y="' + (y + 9) + '" text-anchor="middle" class="q" fill="#c0151b">?</text>';
    }
    return s + '</g>';
  }

  function tethers(problem, pos) {
    var group = problem.tether === 'dps' ? DPS : TH;
    return '<g class="tether" filter="url(#glow)">' + group.map(function (id) {
      var p = pos[id];
      return '<line x1="' + STATUE.x + '" y1="' + (STATUE.y + 24) + '" x2="' + p[0] + '" y2="' + p[1] + '"/>';
    }).join('') + '</g>';
  }

  function kefka() {
    return '<g class="kefka"><circle cx="0" cy="-8" r="17" fill="#c9a227" stroke="#ffe48a" stroke-width="2"/>' +
      '<path d="M-8 -14 L0 -26 L8 -14 Z" fill="#e24a4a"/>' +
      '<text x="0" y="-3" text-anchor="middle" class="lbl-sm" fill="#2b1d00">K</text></g>';
  }

  function ring(cx, cy, color) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="36" ry="10" fill="none" stroke="' + color + '" stroke-width="3" opacity="0.85"/>';
  }

  function orb(cx, cy, real) {
    if (real) {
      return '<g class="orb"><circle cx="' + cx + '" cy="' + cy + '" r="13" fill="url(#g-orb-real)" stroke="#bfe6ff" stroke-width="1.5"/>' +
        '<path d="M' + (cx - 7) + ' ' + (cy + 2) + ' q7 -9 14 0 M' + (cx - 5) + ' ' + (cy + 6) + ' q5 -5 10 0" stroke="#e8f7ff" stroke-width="1.4" fill="none"/>' +
        '<circle cx="' + (cx - 2) + '" cy="' + (cy - 4) + '" r="2.2" fill="#fff"/></g>';
    }
    return '<g class="orb"><circle cx="' + cx + '" cy="' + cy + '" r="13" fill="url(#g-orb-fake)" stroke="#ffb3a0" stroke-width="1.5"/>' +
      '<text x="' + cx + '" y="' + (cy + 6) + '" text-anchor="middle" class="q-sm" fill="#ffe15a">?</text></g>';
  }

  function orbs(problem) {
    var s = ring(ORB_UP.x, ORB_UP.y, '#ff8c2a') + ring(ORB_DOWN.x, ORB_DOWN.y, '#8a6bff');
    s += orb(ORB_UP.x, ORB_UP.y + 6, problem.fire.real);
    s += orb(ORB_DOWN.x, ORB_DOWN.y + 6, problem.floor.real);
    s += '<text x="-58" y="' + (ORB_UP.y + 10) + '" text-anchor="end" class="lbl-sm" fill="#ffb27a">上</text>';
    s += '<text x="-58" y="' + (ORB_DOWN.y + 10) + '" text-anchor="end" class="lbl-sm" fill="#b7a6ff">下</text>';
    return s;
  }

  function overheadMarkers(problem, pos) {
    if (problem.fire.marker === 'ring') {
      var p = pos[problem.visual.ringTarget];
      return '<g class="stack-ring"><circle cx="' + p[0] + '" cy="' + p[1] + '" r="50" fill="rgba(255,80,60,0.10)" stroke="#fff" stroke-width="6"/>' +
        '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="50" fill="none" stroke="#e8282f" stroke-width="6" stroke-dasharray="10 8"/></g>';
    }
    return '<g class="spread">' + Object.keys(pos).map(function (id) {
      var p = pos[id], x = p[0], y = p[1] - 24;
      return '<ellipse cx="' + x + '" cy="' + (y + 3) + '" rx="9" ry="3" fill="#d8a838"/>' +
        '<path d="M' + (x - 8) + ' ' + (y - 13) + ' L' + (x + 8) + ' ' + (y - 13) + ' L' + x + ' ' + (y + 1) + ' Z" fill="#c2185b" stroke="#ff8fb8" stroke-width="1.2"/>';
    }).join('') + '</g>';
  }

  function players(pos) {
    return Object.keys(pos).map(function (id) {
      var p = pos[id], me = id === 'D4';
      var c = COLORS[ROLE[id]];
      var s = '';
      if (me) s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="16" fill="none" stroke="#ffe14d" stroke-width="2.5"/>';
      s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (me ? 12 : 9) + '" fill="' + c + '" stroke="#111" stroke-width="1.5"/>';
      s += '<text x="' + p[0] + '" y="' + (p[1] + (me ? 4 : 3.5)) + '" text-anchor="middle" class="' + (me ? 'pl-me' : 'pl') + '">' + id + '</text>';
      return s;
    }).join('');
  }

  function highlight(x, y, r, n) {
    return '<g class="hl"><circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>' +
      '<circle cx="' + (x + r * 0.75) + '" cy="' + (y - r * 0.75) + '" r="10" class="hl-badge"/>' +
      '<text x="' + (x + r * 0.75) + '" y="' + (y - r * 0.75 + 4.5) + '" text-anchor="middle" class="hl-num">' + n + '</text></g>';
  }

  function highlights(problem, pos) {
    var s = '';
    var markerPos = problem.fire.marker === 'ring' ? pos[problem.visual.ringTarget] : pos.D4;
    if (problem.gimmick === 'statue') {
      s += highlight(STATUE.x, STATUE.y, 40, 1);
      s += highlight(ORB_UP.x, ORB_UP.y + 6, 22, 2) + highlight(markerPos[0], markerPos[1] - (problem.fire.marker === 'ring' ? 0 : 20), problem.fire.marker === 'ring' ? 56 : 20, 2);
      s += highlight(ORB_DOWN.x, ORB_DOWN.y + 6, 22, 3);
    } else {
      s += highlight(ORB_UP.x, ORB_UP.y + 6, 22, 1) + highlight(markerPos[0], markerPos[1] - (problem.fire.marker === 'ring' ? 0 : 20), problem.fire.marker === 'ring' ? 56 : 20, 1);
      s += highlight(ORB_DOWN.x, ORB_DOWN.y + 6, 22, 2);
      s += highlight(STATUE.x, STATUE.y, 40, 3);
    }
    return s;
  }

  // opts.showFirst: 線・目を表示するか（表示時間の制御は app.js 側）
  function render(svg, problem, stage, opts) {
    opts = opts || {};
    var pos = problem && problem.gimmick === 'teleport' ? POS_TELEPORT : POS_STATUE;
    var s = defs() + field();
    if (problem && stage >= 2) {
      s += problem.gimmick === 'statue'
        ? fans(problem.visual.floorVariant)
        : bands(problem.visual.floorVariant, problem.visual.bandShift);
    }
    s += waymarks();
    s += statueFigure(problem || { gimmick: 'none' }, opts.showFirst ? 1 : 0);
    s += kefka();
    var showFirst = !!opts.showFirst;
    if (problem && problem.gimmick === 'statue' && showFirst) s += tethers(problem, pos);
    if (problem && stage >= 2) s += overheadMarkers(problem, pos);
    s += players(pos);
    if (problem && stage >= 2) s += orbs(problem);
    // 正解表示時の強調表示は使わない（ユーザー要望）
    svg.setAttribute('viewBox', '-260 -300 520 560');
    svg.innerHTML = s;
  }

  root.KRender = { render: render };
})(this);
