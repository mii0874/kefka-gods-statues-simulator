const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../js/generator.js');
const R = require('../js/rules.js');

// 再現性のある乱数
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

test('各ギミック16通り、重複なし', () => {
  for (const g of ['statue', 'teleport']) {
    const ps = G.allPatterns(g);
    assert.equal(ps.length, 16);
    assert.equal(new Set(ps.map(p => p.key)).size, 16);
  }
  assert.equal(G.patternsForScope('both').length, 32);
});

test('シャッフルバッグ: 1周で全パターンを1回ずつ出す', () => {
  for (const scope of ['statue', 'teleport', 'both']) {
    const ps = G.patternsForScope(scope);
    const bag = new G.ShuffleBag(ps, seeded(42));
    for (let round = 0; round < 5; round++) {
      const seen = new Set();
      for (let i = 0; i < ps.length; i++) seen.add(bag.next().key);
      assert.equal(seen.size, ps.length, `${scope} round ${round}`);
    }
  }
});

test('シャッフルバッグ: 同じパターンが連続しない', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const bag = new G.ShuffleBag(G.allPatterns('statue'), seeded(seed));
    let prev = null;
    for (let i = 0; i < 16 * 6; i++) {
      const k = bag.next().key;
      assert.notEqual(k, prev, `seed ${seed} draw ${i}`);
      prev = k;
    }
  }
});

test('createProblem: 正解は出題時に確定し、rules.solve と一致', () => {
  const rng = seeded(7);
  for (const p of G.patternsForScope('both')) {
    const prob = G.createProblem(p, rng);
    assert.deepEqual(prob.answer, R.solve(p));
    assert.equal(prob.explanation.length, 3);
    assert.ok(['D1', 'D2', 'D3', 'D4'].includes(prob.visual.ringTarget));
    // 元のパターンを書き換えない
    assert.equal(p.visual, undefined);
  }
});
