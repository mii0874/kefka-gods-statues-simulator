/*
 * 正解判定ロジック（DOMに依存しない純粋関数のみ）
 * 根拠: docs/gimmick-rules-draft.md
 */
(function (root) {
  'use strict';

  // 各ギミックの回答欄（体を動かす順）。左右は画面のボタン配置。
  var CHOICES = {
    statue: [
      { key: 'knock', label: 'ノックバック', options: ['飛ぶ', '飛ばない'] },
      { key: 'fire', label: 'ファイガ', options: ['頭割り', '散開'] },
      { key: 'floor', label: 'ブリザガ（扇）', options: ['踏む', '踏まない'] }
    ],
    teleport: [
      { key: 'fire', label: 'ファイガ', options: ['頭割り', '散開'] },
      { key: 'floor', label: 'サンダガ（帯）', options: ['踏む', '踏まない'] },
      { key: 'gaze', label: '視線', options: ['見る', '見ない'] }
    ]
  };

  var GIMMICK_NAME = { statue: '神々の像（1回目）', teleport: 'ずびずばテレポ後' };

  function assertProblem(p) {
    if (!p || !CHOICES[p.gimmick]) throw new Error('unknown gimmick: ' + (p && p.gimmick));
    if (!p.fire || (p.fire.marker !== 'ring' && p.fire.marker !== 'down') || typeof p.fire.real !== 'boolean') {
      throw new Error('invalid fire');
    }
    if (!p.floor || typeof p.floor.real !== 'boolean') throw new Error('invalid floor');
    if (p.gimmick === 'statue' && p.tether !== 'dps' && p.tether !== 'th') throw new Error('invalid tether');
    if (p.gimmick === 'teleport' && p.eye !== 'purple' && p.eye !== 'question') throw new Error('invalid eye');
  }

  // ファイガ: 大きな輪×本当=頭割り / 大きな輪×嘘=散開 / ▼×本当=散開 / ▼×嘘=頭割り
  function fireAnswer(fire) {
    return (fire.marker === 'ring') === fire.real ? '頭割り' : '散開';
  }

  // ブリザガ・サンダガ: 本当=踏まない / 嘘=踏む
  function floorAnswer(floor) {
    return floor.real ? '踏まない' : '踏む';
  }

  // 金色の線はグループ単位。DPS組につけばD4にも必ずつく。
  function knockAnswer(tether) {
    return tether === 'dps' ? '飛ぶ' : '飛ばない';
  }

  // 紫の目=見ない / 「？」つきの目=見る
  function gazeAnswer(eye) {
    return eye === 'question' ? '見る' : '見ない';
  }

  function solve(p) {
    assertProblem(p);
    if (p.gimmick === 'statue') return [knockAnswer(p.tether), fireAnswer(p.fire), floorAnswer(p.floor)];
    return [fireAnswer(p.fire), floorAnswer(p.floor), gazeAnswer(p.eye)];
  }

  function explain(p) {
    assertProblem(p);
    var orb = function (real) { return real ? '本当（青い玉）' : '嘘（赤い「？」玉）'; };
    var fireLine = '上の玉が' + orb(p.fire.real) + '、頭上は' +
      (p.fire.marker === 'ring' ? 'DPSに大きな輪（頭割りマーク）' : '全員に▼（散開マーク）') +
      ' → ' + fireAnswer(p.fire) +
      (p.fire.real ? '' : '（嘘なのでマークの逆）');
    var floorName = p.gimmick === 'statue' ? '扇（ブリザガ）' : '帯（サンダガ）';
    var floorLine = '下の玉が' + orb(p.floor.real) + '、床の' + floorName + ' → ' + floorAnswer(p.floor);
    if (p.gimmick === 'statue') {
      var knockLine = p.tether === 'dps'
        ? '金色の線がDPS組についた（D4にもつく） → 飛ぶ'
        : '金色の線がタンヒラ組についた（D4にはつかない） → 飛ばない';
      return [knockLine, fireLine, floorLine];
    }
    var gazeLine = p.eye === 'question' ? '像に「？」つきの目 → 見る' : '像に紫の目 → 見ない';
    return [fireLine, floorLine, gazeLine];
  }

  // answers: 回答の配列（順番どおり）。完全一致で正解。
  function judge(p, answers) {
    var expected = solve(p);
    var items = expected.map(function (exp, i) {
      var given = answers && answers[i] !== undefined ? answers[i] : null;
      return { expected: exp, given: given, ok: given === exp };
    });
    return { correct: items.every(function (it) { return it.ok; }), items: items };
  }

  var api = {
    CHOICES: CHOICES,
    GIMMICK_NAME: GIMMICK_NAME,
    fireAnswer: fireAnswer,
    floorAnswer: floorAnswer,
    knockAnswer: knockAnswer,
    gazeAnswer: gazeAnswer,
    solve: solve,
    explain: explain,
    judge: judge
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KRules = api;
})(this);
