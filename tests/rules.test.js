// 実行: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/rules.js');

// 期待値は判定式から計算せず、docs/design.md の一覧表を手で書き写したもの。
// [marker, fireReal, floorReal, fireAns, floorAns]
const FIRE_FLOOR = [
  ['ring', true, true, '頭割り', '踏まない'],
  ['ring', true, false, '頭割り', '踏む'],
  ['ring', false, true, '散開', '踏まない'],
  ['ring', false, false, '散開', '踏む'],
  ['down', true, true, '散開', '踏まない'],
  ['down', true, false, '散開', '踏む'],
  ['down', false, true, '頭割り', '踏まない'],
  ['down', false, false, '頭割り', '踏む']
];

test('神々の像: 全16パターン', () => {
  for (const [tether, knock] of [['dps', '飛ぶ'], ['th', '飛ばない']]) {
    for (const [marker, fr, flr, fa, fla] of FIRE_FLOOR) {
      const p = { gimmick: 'statue', tether, fire: { marker, real: fr }, floor: { real: flr } };
      assert.deepEqual(R.solve(p), [knock, fa, fla], JSON.stringify(p));
    }
  }
});

test('テレポ後: 全16パターン（見る／見ないは最後）', () => {
  for (const [eye, gaze] of [['question', '見る'], ['purple', '見ない']]) {
    for (const [marker, fr, flr, fa, fla] of FIRE_FLOOR) {
      const p = { gimmick: 'teleport', eye, fire: { marker, real: fr }, floor: { real: flr } };
      assert.deepEqual(R.solve(p), [fa, fla, gaze], JSON.stringify(p));
    }
  }
});

test('動画で検証した実戦4パターン', () => {
  const cases = [
    // 像1: 線はタンヒラ組、大きな輪、上=本当、下=本当
    [{ gimmick: 'statue', tether: 'th', fire: { marker: 'ring', real: true }, floor: { real: true } }, ['飛ばない', '頭割り', '踏まない']],
    // 像2: 線はDPS組、▼、上=本当、下=嘘
    [{ gimmick: 'statue', tether: 'dps', fire: { marker: 'down', real: true }, floor: { real: false } }, ['飛ぶ', '散開', '踏む']],
    // テレポ1: ？の目、▼、上=本当、下=本当
    [{ gimmick: 'teleport', eye: 'question', fire: { marker: 'down', real: true }, floor: { real: true } }, ['散開', '踏まない', '見る']],
    // テレポ2: 紫の目、大きな輪、上=嘘、下=嘘
    [{ gimmick: 'teleport', eye: 'purple', fire: { marker: 'ring', real: false }, floor: { real: false } }, ['散開', '踏む', '見ない']]
  ];
  for (const [p, exp] of cases) assert.deepEqual(R.solve(p), exp);
});

test('judge: 完全一致で正解、間違えた項目が分かる', () => {
  const p = { gimmick: 'statue', tether: 'dps', fire: { marker: 'down', real: true }, floor: { real: false } };
  assert.equal(R.judge(p, ['飛ぶ', '散開', '踏む']).correct, true);
  const r = R.judge(p, ['飛ぶ', '頭割り', '踏む']);
  assert.equal(r.correct, false);
  assert.deepEqual(r.items.map(i => i.ok), [true, false, true]);
  assert.equal(R.judge(p, ['飛ぶ']).correct, false);
});

test('回答の選択肢に正解が必ず含まれる', () => {
  for (const g of ['statue', 'teleport']) {
    for (const [marker, fr, flr] of FIRE_FLOOR) {
      const base = { gimmick: g, fire: { marker, real: fr }, floor: { real: flr } };
      const firsts = g === 'statue' ? [{ tether: 'dps' }, { tether: 'th' }] : [{ eye: 'question' }, { eye: 'purple' }];
      for (const f of firsts) {
        const ans = R.solve({ ...base, ...f });
        R.CHOICES[g].forEach((c, i) => assert.ok(c.options.includes(ans[i]), `${g} ${i} ${ans[i]}`));
      }
    }
  }
});

test('explain: 3行で、各行の結論が正解と一致する', () => {
  const p = { gimmick: 'teleport', eye: 'purple', fire: { marker: 'ring', real: false }, floor: { real: false } };
  const lines = R.explain(p);
  const ans = R.solve(p);
  assert.equal(lines.length, 3);
  lines.forEach((l, i) => assert.ok(l.includes('→ ' + ans[i]), l));
});

test('不正な問題は例外', () => {
  assert.throws(() => R.solve({ gimmick: 'x' }));
  assert.throws(() => R.solve({ gimmick: 'statue', fire: { marker: 'ring', real: true }, floor: { real: true } }));
});
