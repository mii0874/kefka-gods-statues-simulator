/*
 * ゲーム視点（疑似3D）描画。遠近法でフィールドを投影してSVGに描く。
 * ワールド座標: x=東, y=南, z=上。フィールド半径 210、中心にケフカ。
 * 神々の像: D4はマーカー2、南向き。テレポ後: D4はA、南向き。
 * stage 0: 何もなし / 1: 第1判断 / 2: なぞなぞマジック / 3: 正解表示
 * opts.showFirst: 線・目を表示するか（表示時間の制御は app.js 側）
 */
(function (root) {
  'use strict';

  var W = 960, H = 600, R_FIELD = 210;
  var COLORS = { tank: '#3b78e7', healer: '#3faa4f', dps: '#d2463c' };
  var ROLE = { MT: 'tank', ST: 'tank', H1: 'healer', H2: 'healer', D1: 'dps', D2: 'dps', D3: 'dps', D4: 'dps' };
  var TH = ['MT', 'ST', 'H1', 'H2'], DPS = ['D1', 'D2', 'D3', 'D4'];
  var WAYMARKS = [
    { t: 'A', x: 0, y: -180, c: '#ff5a7a' }, { t: 'B', x: 180, y: 0, c: '#ffd54a' },
    { t: 'C', x: 0, y: 180, c: '#5ab4ff' }, { t: 'D', x: -180, y: 0, c: '#c58bff' },
    { t: '1', x: -127, y: -127, c: '#ff5a7a' }, { t: '2', x: 127, y: -127, c: '#ffd54a' },
    { t: '3', x: 127, y: 127, c: '#5ab4ff' }, { t: '4', x: -127, y: 127, c: '#c58bff' }
  ];
  var dg = Math.SQRT1_2;
  var SCENES = {
    statue: {
      cam: { pos: [160, -350, 185], target: [30, 20, 0] },
      players: {
        D4: [112, -112], D1: [58, -58], D2: [92, -10], D3: [62, 52],
        MT: [-58, -58], ST: [-92, -10], H1: [-62, 52], H2: [-120, -70]
      }
    },
    teleport: {
      cam: { pos: [0, -400, 205], target: [0, 30, 0] },
      players: {
        D4: [0, -172],
        MT: [-112 * dg, -112 * dg], ST: [112 * dg, -112 * dg], D2: [112 * dg, 112 * dg], D1: [-112 * dg, 112 * dg],
        D3: [-172 * dg, -172 * dg], H2: [172 * dg, 172 * dg], H1: [-172 * dg, 172 * dg]
      }
    }
  };
  var RING_UP_Z = 82, RING_DOWN_Z = 44, RING_R = 40;

  // ---- ベクトルとカメラ ----
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.sqrt(dot(a, a)); return [a[0] / l, a[1] / l, a[2] / l]; }

  function makeCam(c) {
    var f = norm(sub(c.target, c.pos));
    var right = norm(cross([0, 0, 1], f));
    var up = cross(f, right);
    return { pos: c.pos, f: f, right: right, up: up, focal: 720, cx: W / 2, cy: H * 0.5 };
  }
  function P(cam, x, y, z) {
    var d = sub([x, y, z || 0], cam.pos);
    var zc = Math.max(dot(d, cam.f), 1);
    var s = cam.focal / zc;
    return { x: cam.cx + dot(d, cam.right) * s, y: cam.cy - dot(d, cam.up) * s, s: s, depth: zc };
  }
  function pts(cam, poly, z) {
    return poly.map(function (p) { var q = P(cam, p[0], p[1], z); return q.x.toFixed(1) + ',' + q.y.toFixed(1); }).join(' ');
  }

  // ---- 幾何 ----
  function circlePoly(cx, cy, r, n) {
    var out = [];
    for (var i = 0; i < n; i++) { var t = i / n * Math.PI * 2; out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
    return out;
  }
  // 凸多角形 subject を凸多角形 clip（数学的に反時計回り）で切り抜く（Sutherland–Hodgman）
  function clipPoly(subject, clip) {
    var out = subject;
    for (var i = 0; i < clip.length && out.length; i++) {
      var a = clip[i], b = clip[(i + 1) % clip.length], input = out;
      out = [];
      var inside = function (p) { return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0; };
      for (var j = 0; j < input.length; j++) {
        var cur = input[j], prev = input[(j + input.length - 1) % input.length];
        var ci = inside(cur), pi = inside(prev);
        if (ci !== pi) {
          var dx = cur[0] - prev[0], dy = cur[1] - prev[1];
          var den = (b[0] - a[0]) * dy - (b[1] - a[1]) * dx;
          var t = ((b[0] - a[0]) * (a[1] - prev[1]) - (b[1] - a[1]) * (a[0] - prev[0])) / den;
          out.push([prev[0] + t * dx, prev[1] + t * dy]);
        }
        if (ci) out.push(cur);
      }
    }
    return out;
  }
  var DISC = circlePoly(0, 0, R_FIELD, 72);

  // ---- 部品 ----
  function defs() {
    return '<defs>' +
      '<linearGradient id="d-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05060a"/><stop offset="1" stop-color="#161a24"/></linearGradient>' +
      '<radialGradient id="d-floor" cx="0.5" cy="0.5" r="0.6"><stop offset="0" stop-color="#4a5163"/><stop offset="1" stop-color="#252a36"/></radialGradient>' +
      '<radialGradient id="d-real" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="#eaf7ff"/><stop offset="0.35" stop-color="#5cb8ff"/><stop offset="1" stop-color="#0d2f75"/></radialGradient>' +
      '<radialGradient id="d-fake" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="#ffb595"/><stop offset="0.45" stop-color="#dc2a24"/><stop offset="1" stop-color="#5c0a0a"/></radialGradient>' +
      '<filter id="d-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '</defs>';
  }

  function floor(cam) {
    var s = '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#d-sky)"/>';
    s += '<polygon points="' + pts(cam, circlePoly(0, 0, R_FIELD + 8, 96)) + '" fill="#0c0e13" stroke="#6d7891" stroke-width="2"/>';
    s += '<polygon points="' + pts(cam, DISC) + '" fill="url(#d-floor)"/>';
    // 床の模様（同心円と放射線）
    [70, 140].forEach(function (r) {
      s += '<polygon points="' + pts(cam, circlePoly(0, 0, r, 72)) + '" fill="none" stroke="#5a637a" stroke-width="1" opacity="0.6"/>';
    });
    for (var i = 0; i < 16; i++) {
      var t = i / 16 * Math.PI * 2;
      var a = P(cam, 30 * Math.cos(t), 30 * Math.sin(t)), b = P(cam, R_FIELD * Math.cos(t), R_FIELD * Math.sin(t));
      s += '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '" stroke="#5a637a" stroke-width="1" opacity="0.45"/>';
    }
    return s;
  }

  function floorAoe(cam, problem) {
    var polys = [];
    if (problem.gimmick === 'statue') {
      var quads = problem.visual.floorVariant === 0 ? [[-90, 0], [90, 180]] : [[180, 270], [0, 90]];
      quads.forEach(function (q) {
        var poly = [[0, 0]];
        for (var k = 0; k <= 18; k++) {
          var t = (q[0] + (q[1] - q[0]) * k / 18) * Math.PI / 180;
          poly.push([R_FIELD * Math.cos(t), R_FIELD * Math.sin(t)]);
        }
        polys.push(poly);
      });
    } else {
      var ang = (problem.visual.floorVariant === 0 ? 45 : -45) * Math.PI / 180;
      var c = Math.cos(ang), sn = Math.sin(ang), w = 56;
      for (var u = -280 + (problem.visual.bandShift ? w : 0); u < 300; u += w * 2) {
        var rect = [[u, -320], [u + w, -320], [u + w, 320], [u, 320]].map(function (p) {
          return [p[0] * c - p[1] * sn, p[0] * sn + p[1] * c];
        });
        // 回転後も反時計回りになるよう並べ替え不要（回転は向きを保つ）
        var clipped = clipPoly(rect.slice().reverse(), DISC);
        if (clipped.length < 3) clipped = clipPoly(rect, DISC);
        if (clipped.length >= 3) polys.push(clipped);
      }
    }
    return '<g>' + polys.map(function (p) {
      return '<polygon points="' + pts(cam, p) + '" fill="rgba(170,40,220,0.45)" stroke="#e57aff" stroke-width="2"/>';
    }).join('') + '</g>';
  }

  // 頭割りマーク: 対象の頭上に浮かぶ赤白の縞の輪
  var STACK_Z = 40, STACK_R = 24;
  function stackRing(cam, pos) {
    var poly = circlePoly(pos[0], pos[1], STACK_R, 48);
    var sw = (2.2 * P(cam, pos[0], pos[1], STACK_Z).s).toFixed(1);
    return '<polygon points="' + pts(cam, poly, STACK_Z) + '" fill="rgba(255,90,60,0.15)" stroke="#fff" stroke-width="' + sw + '" filter="url(#d-glow)"/>' +
      '<polygon points="' + pts(cam, poly, STACK_Z) + '" fill="none" stroke="#e8282f" stroke-width="' + sw + '" stroke-dasharray="' + (sw * 1.8).toFixed(1) + ' ' + (sw * 1.3).toFixed(1) + '"/>';
  }

  // フィールドマーカー: 床に描いた ○（ABCD）と □（1234）と文字。
  // 文字はその地点の床の傾きに合わせたアフィン変換で、床に書いたように見せる。
  function floorMark(cam, w) {
    var g = P(cam, w.x, w.y, 0);
    var shape = /[A-D]/.test(w.t)
      ? circlePoly(w.x, w.y, 19, 40)
      : [[w.x - 17, w.y - 17], [w.x + 17, w.y - 17], [w.x + 17, w.y + 17], [w.x - 17, w.y + 17]];
    var sw = (1.6 * g.s).toFixed(2);
    var out = '<polygon points="' + pts(cam, shape) + '" fill="' + w.c + '" fill-opacity="0.22" stroke="' + w.c + '" stroke-width="' + sw + '" filter="url(#d-glow)"/>';
    // 文字の向き: 左右はカメラの右方向、下はカメラ側（床に投影した向き）
    var rx = cam.right[0], ry = cam.right[1], rl = Math.hypot(rx, ry);
    var fx = cam.f[0], fy = cam.f[1], fl = Math.hypot(fx, fy);
    rx /= rl; ry /= rl; fx /= fl; fy /= fl;
    var px = P(cam, w.x + rx, w.y + ry, 0), py = P(cam, w.x - fx, w.y - fy, 0);
    var m = [px.x - g.x, px.y - g.y, py.x - g.x, py.y - g.y, g.x, g.y].map(function (v) { return v.toFixed(3); }).join(' ');
    out += '<g transform="matrix(' + m + ')"><text x="0" y="9" text-anchor="middle" font-size="26" font-weight="900" fill="' + w.c + '" stroke="#000" stroke-width="1" paint-order="stroke">' + w.t + '</text></g>';
    return out;
  }

  function player(cam, id, p, overhead) {
    var g = P(cam, p[0], p[1], 0), body = P(cam, p[0], p[1], 20), head = P(cam, p[0], p[1], 27);
    var s = g.s, me = id === 'D4', c = COLORS[ROLE[id]];
    var out = '<ellipse cx="' + g.x.toFixed(1) + '" cy="' + g.y.toFixed(1) + '" rx="' + (9 * s).toFixed(1) + '" ry="' + (3.5 * s).toFixed(1) + '" fill="#000" opacity="0.45"/>';
    if (me) out += '<ellipse cx="' + g.x.toFixed(1) + '" cy="' + g.y.toFixed(1) + '" rx="' + (13 * s).toFixed(1) + '" ry="' + (5 * s).toFixed(1) + '" fill="none" stroke="#ffe14d" stroke-width="' + (1.4 * s).toFixed(1) + '"/>';
    out += '<path d="M' + (g.x - 6 * s).toFixed(1) + ' ' + g.y.toFixed(1) + ' L' + (g.x - 4 * s).toFixed(1) + ' ' + body.y.toFixed(1) +
      ' L' + (g.x + 4 * s).toFixed(1) + ' ' + body.y.toFixed(1) + ' L' + (g.x + 6 * s).toFixed(1) + ' ' + g.y.toFixed(1) + ' Z" fill="' + c + '" stroke="#111" stroke-width="' + (0.6 * s).toFixed(2) + '"/>';
    out += '<circle cx="' + head.x.toFixed(1) + '" cy="' + head.y.toFixed(1) + '" r="' + (4.5 * s).toFixed(1) + '" fill="#e9cfb5" stroke="#111" stroke-width="' + (0.5 * s).toFixed(2) + '"/>';
    var lbl = P(cam, p[0], p[1], -2);
    out += '<text x="' + lbl.x.toFixed(1) + '" y="' + (lbl.y + 11 * s).toFixed(1) + '" text-anchor="middle" font-size="' + ((me ? 9 : 7) * s).toFixed(1) + '" font-weight="bold" fill="' + (me ? '#ffe14d' : '#cfd5e2') + '" stroke="#000" stroke-width="' + (0.5 * s).toFixed(2) + '" paint-order="stroke">' + id + '</text>';
    if (overhead) {
      var m = P(cam, p[0], p[1], 46), base = P(cam, p[0], p[1], 38);
      out += '<ellipse cx="' + base.x.toFixed(1) + '" cy="' + base.y.toFixed(1) + '" rx="' + (8 * s).toFixed(1) + '" ry="' + (2.5 * s).toFixed(1) + '" fill="#d8a838" stroke="#fff2b0" stroke-width="' + (0.5 * s).toFixed(2) + '"/>' +
        '<path d="M' + (m.x - 7 * s).toFixed(1) + ' ' + (m.y - 6 * s).toFixed(1) + ' L' + (m.x + 7 * s).toFixed(1) + ' ' + (m.y - 6 * s).toFixed(1) + ' L' + m.x.toFixed(1) + ' ' + (m.y + 7 * s).toFixed(1) + ' Z" fill="#c2185b" stroke="#ff9cc2" stroke-width="' + (0.7 * s).toFixed(2) + '"/>';
    }
    return { depth: g.depth, svg: out };
  }

  function kefkaBody(cam) {
    var g = P(cam, 0, 0, 0), hip = P(cam, 0, 0, 30), sh = P(cam, 0, 0, 58), hd = P(cam, 0, 0, 68), s = g.s;
    return '<ellipse cx="' + g.x.toFixed(1) + '" cy="' + g.y.toFixed(1) + '" rx="' + (22 * s).toFixed(1) + '" ry="' + (7 * s).toFixed(1) + '" fill="#000" opacity="0.5"/>' +
      '<path d="M' + (g.x - 20 * s).toFixed(1) + ' ' + g.y.toFixed(1) + ' L' + (sh.x - 11 * s).toFixed(1) + ' ' + sh.y.toFixed(1) + ' L' + (sh.x + 11 * s).toFixed(1) + ' ' + sh.y.toFixed(1) + ' L' + (g.x + 20 * s).toFixed(1) + ' ' + g.y.toFixed(1) + ' Z" fill="#b3262a" stroke="#ffcf4a" stroke-width="' + (1 * s).toFixed(1) + '"/>' +
      '<path d="M' + (hip.x - 13 * s).toFixed(1) + ' ' + hip.y.toFixed(1) + ' L' + (hip.x + 13 * s).toFixed(1) + ' ' + hip.y.toFixed(1) + ' L' + (sh.x + 9 * s).toFixed(1) + ' ' + sh.y.toFixed(1) + ' L' + (sh.x - 9 * s).toFixed(1) + ' ' + sh.y.toFixed(1) + ' Z" fill="#d9a72c"/>' +
      '<circle cx="' + hd.x.toFixed(1) + '" cy="' + hd.y.toFixed(1) + '" r="' + (7 * s).toFixed(1) + '" fill="#f2e6dc"/>' +
      '<path d="M' + (hd.x - 7 * s).toFixed(1) + ' ' + (hd.y - 4 * s).toFixed(1) + ' l' + (7 * s).toFixed(1) + ' ' + (-12 * s).toFixed(1) + ' l' + (7 * s).toFixed(1) + ' ' + (12 * s).toFixed(1) + ' Z" fill="#e0473f"/>';
  }

  // 輪と玉: 奥半分→ケフカ→手前半分 の順に描く
  function ringParts(cam, z, color, real) {
    var back = '', front = '';
    var poly = circlePoly(0, 0, RING_R, 48);
    var projected = poly.map(function (p) { return P(cam, p[0], p[1], z); });
    var center = P(cam, 0, 0, z);
    for (var i = 0; i < projected.length; i++) {
      var a = projected[i], b = projected[(i + 1) % projected.length];
      var seg = '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '" stroke="' + color + '" stroke-width="' + (2.4 * center.s).toFixed(1) + '" stroke-linecap="round" filter="url(#d-glow)"/>';
      if ((a.depth + b.depth) / 2 > center.depth) back += seg; else front += seg;
    }
    [30, 120, 210, 300].forEach(function (deg) {
      var t = deg * Math.PI / 180;
      var o = P(cam, RING_R * Math.cos(t), RING_R * Math.sin(t), z);
      var svg = orbSvg(o, real);
      if (o.depth > center.depth) back += svg; else front += svg;
    });
    return { back: back, front: front, center: center };
  }

  function orbSvg(o, real) {
    var r = 9.5 * o.s;
    if (real) {
      return '<g><circle cx="' + o.x.toFixed(1) + '" cy="' + o.y.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="url(#d-real)" stroke="#c6e9ff" stroke-width="' + (0.6 * o.s).toFixed(2) + '"/>' +
        '<path d="M' + (o.x - r * 0.55).toFixed(1) + ' ' + (o.y + r * 0.15).toFixed(1) + ' q' + (r * 0.55).toFixed(1) + ' ' + (-r * 0.7).toFixed(1) + ' ' + (r * 1.1).toFixed(1) + ' 0" stroke="#eaf8ff" stroke-width="' + (0.7 * o.s).toFixed(2) + '" fill="none"/></g>';
    }
    return '<g><circle cx="' + o.x.toFixed(1) + '" cy="' + o.y.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="url(#d-fake)" stroke="#ffb3a0" stroke-width="' + (0.6 * o.s).toFixed(2) + '"/>' +
      '<text x="' + o.x.toFixed(1) + '" y="' + (o.y + r * 0.45).toFixed(1) + '" text-anchor="middle" font-size="' + (r * 1.35).toFixed(1) + '" font-weight="900" fill="#ffe15a">?</text></g>';
  }

  // 神々の像の金色の線: 画面右（西）の外にある像から伸びる
  function tethers(cam, problem, players) {
    var group = problem.tether === 'dps' ? DPS : TH;
    return '<g filter="url(#d-glow)">' + group.map(function (id) {
      var p = players[id], a = P(cam, p[0], p[1], 22), b = P(cam, -420, p[1] * 0.4 - 40, 140);
      return '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '" stroke="#ffd23f" stroke-width="3.5" stroke-linecap="round"/>';
    }).join('') + '</g>';
  }

  // テレポ後の目: 本当は振り向いて見るが、画面右上に小窓で出す
  function eyeInset(kind, vb) {
    var b = { x: vb.x + vb.w - 204, y: vb.y + 10, w: 194, h: 132 }, cx = b.x + b.w / 2, cy = b.y + 74;
    var purple = kind === 'purple';
    var s = '<g><rect x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '" rx="10" fill="rgba(8,10,16,0.85)" stroke="#6d7891"/>' +
      '<text x="' + (b.x + 10) + '" y="' + (b.y + 20) + '" font-size="13" fill="#aab3c5">背後の像（A方向）</text>' +
      '<path d="M' + (cx - 46) + ' ' + (b.y + 128) + ' Q' + cx + ' ' + (b.y + 10) + ' ' + (cx + 46) + ' ' + (b.y + 128) + ' Z" fill="#6f7482" stroke="#a9aebb"/>';
    s += '<g filter="url(#d-glow)"><path d="M' + (cx - 40) + ' ' + cy + ' Q' + cx + ' ' + (cy - 32) + ' ' + (cx + 40) + ' ' + cy + ' Q' + cx + ' ' + (cy + 32) + ' ' + (cx - 40) + ' ' + cy + ' Z" fill="' + (purple ? '#9b2cf0' : '#ffb21f') + '" stroke="' + (purple ? '#e8b4ff' : '#ff5b2e') + '" stroke-width="3"/>';
    if (purple) s += '<circle cx="' + cx + '" cy="' + cy + '" r="11" fill="#f3d9ff"/><circle cx="' + cx + '" cy="' + cy + '" r="5" fill="#4b0a7a"/>';
    else s += '<text x="' + cx + '" y="' + (cy + 12) + '" text-anchor="middle" font-size="34" font-weight="900" fill="#c0151b">?</text>';
    return s + '</g></g>';
  }

  function render(svg, problem, stage, opts) {
    opts = opts || {};
    // スマホでは中央を切り出して拡大する
    var vb = opts.compact ? { x: 110, y: 70, w: 740, h: 462 } : { x: 0, y: 0, w: W, h: H };
    svg.setAttribute('viewBox', vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h);
    var g = problem ? problem.gimmick : 'statue';
    var scene = SCENES[g], cam = makeCam(scene.cam), players = scene.players;
    var s = defs() + floor(cam);
    if (problem && stage >= 2) s += floorAoe(cam, problem);
    s += WAYMARKS.map(function (w) { return floorMark(cam, w); }).join('');

    var items = [];
    var spread = problem && stage >= 2 && problem.fire.marker === 'down';
    Object.keys(players).forEach(function (id) {
      var it = player(cam, id, players[id], spread);
      if (problem && stage >= 2 && problem.fire.marker === 'ring' && id === problem.visual.ringTarget) it.svg += stackRing(cam, players[id]);
      items.push(it);
    });
    var up = null, down = null;
    var kef = { depth: P(cam, 0, 0, 0).depth, svg: '' };
    if (problem && stage >= 2) {
      up = ringParts(cam, RING_UP_Z, '#ff9a2e', problem.fire.real);
      down = ringParts(cam, RING_DOWN_Z, '#8f73ff', problem.floor.real);
      kef.svg = down.back + up.back + kefkaBody(cam) + down.front + up.front;
    } else {
      kef.svg = kefkaBody(cam);
    }
    items.push(kef);
    items.sort(function (a, b) { return b.depth - a.depth; });
    s += items.map(function (it) { return it.svg; }).join('');

    if (problem && g === 'statue' && opts.showFirst) s += tethers(cam, problem, players);
    if (problem && g === 'teleport' && opts.showFirst) s += eyeInset(problem.eye, vb);

    svg.innerHTML = s;
  }

  root.KRender3D = { render: render, _clipPoly: clipPoly };
})(this);
