/*
 * 出題ロジック: 全パターン列挙、シャッフルバッグ、見た目のランダム要素
 * 正解は出題時に rules.solve で確定させる。
 */
(function (root) {
  'use strict';

  var Rules = (typeof module !== 'undefined' && module.exports) ? require('./rules.js') : root.KRules;

  var DPS = ['D1', 'D2', 'D3', 'D4'];

  function allPatterns(gimmick) {
    var firsts = gimmick === 'statue'
      ? [{ tether: 'dps' }, { tether: 'th' }]
      : gimmick === 'teleport'
        ? [{ eye: 'question' }, { eye: 'purple' }]
        : null;
    if (!firsts) throw new Error('unknown gimmick: ' + gimmick);
    var out = [];
    firsts.forEach(function (first) {
      ['ring', 'down'].forEach(function (marker) {
        [true, false].forEach(function (fireReal) {
          [true, false].forEach(function (floorReal) {
            var p = { gimmick: gimmick, fire: { marker: marker, real: fireReal }, floor: { real: floorReal } };
            if (first.tether) p.tether = first.tether;
            if (first.eye) p.eye = first.eye;
            p.key = patternKey(p);
            out.push(p);
          });
        });
      });
    });
    return out;
  }

  function patternKey(p) {
    return [
      p.gimmick,
      p.gimmick === 'statue' ? 'tether=' + p.tether : 'eye=' + p.eye,
      'marker=' + p.fire.marker,
      'fire=' + (p.fire.real ? 'T' : 'F'),
      'floor=' + (p.floor.real ? 'T' : 'F')
    ].join('|');
  }

  function patternsForScope(scope) {
    if (scope === 'statue' || scope === 'teleport') return allPatterns(scope);
    return allPatterns('statue').concat(allPatterns('teleport'));
  }

  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // 全パターンを1周ずつ均等に出す。周の切れ目で同じパターンが連続しないようにする。
  function ShuffleBag(patterns, rng) {
    this.patterns = patterns.slice();
    this.rng = rng || Math.random;
    this.queue = [];
    this.last = null;
  }
  ShuffleBag.prototype.next = function () {
    if (this.queue.length === 0) {
      this.queue = shuffle(this.patterns, this.rng);
      if (this.last && this.queue.length > 1 && this.queue[0].key === this.last.key) {
        var t = this.queue[0]; this.queue[0] = this.queue[1]; this.queue[1] = t;
      }
    }
    this.last = this.queue.shift();
    return this.last;
  };
  ShuffleBag.prototype.remaining = function () { return this.queue.length; };

  function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }

  // パターンに、判定に関係しない見た目を付けて問題を作る。
  function createProblem(pattern, rng) {
    rng = rng || Math.random;
    var p = JSON.parse(JSON.stringify(pattern));
    p.visual = {
      ringTarget: pick(DPS, rng),        // 大きな輪がつくDPS
      floorVariant: rng() < 0.5 ? 0 : 1, // 扇の対角／帯の向き
      bandShift: rng() < 0.5 ? 0 : 1     // 帯の位置ずらし
    };
    p.answer = Rules.solve(p);
    p.explanation = Rules.explain(p);
    return p;
  }

  var api = {
    allPatterns: allPatterns,
    patternKey: patternKey,
    patternsForScope: patternsForScope,
    ShuffleBag: ShuffleBag,
    createProblem: createProblem
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KGenerator = api;
})(this);
