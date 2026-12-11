/**
 * 오행 데일리 음식 판별 엔진 자동 검증 스크립트 (Golden Benchmark)
 * 실행 방법: node verify_food.mjs
 * - 황제내경 육장육부·오행식 기준표(SSOT) 일관성 검증
 * - 조리법·온도 보정 방향성 및 상생·상극 점수 단조성 검증
 */

import { analyzeFoodTextLocal, evaluateHarmony, ELEMENT_KEYS } from './api/analyze.js';

const GOLDEN_BENCHMARK = [
  // 1) 정화·상화(火) 주축 대표 식품
  { query: '아메리카노', expectedDom: ['fire'] },
  { query: '고사리나물', expectedDom: ['fire'] },
  { query: '양꼬치', expectedDom: ['fire'] },
  { query: '토마토', expectedDom: ['fire'] },
  { query: '오리고기', expectedDom: ['fire'] },
  { query: '옥수수', expectedDom: ['fire'] },

  // 2) 토(土) 주축 대표 식품
  { query: '소고기 스테이크', expectedDom: ['earth'] },
  { query: '비빔밥', expectedDom: ['earth'] },
  { query: '설렁탕', expectedDom: ['earth'] },
  { query: '단호박', expectedDom: ['earth'] },
  { query: '시금치나물', expectedDom: ['earth'] },
  { query: '잡채', expectedDom: ['earth'] },
  { query: '떡볶이', expectedDom: ['earth'] },
  { query: '초밥', expectedDom: ['earth'] },

  // 3) 금(金) 주축 대표 식품
  { query: '배춧국', expectedDom: ['metal'] },
  { query: '표고버섯', expectedDom: ['metal'] },
  { query: '광어 회', expectedDom: ['metal'] },
  { query: '현미', expectedDom: ['metal'] },
  { query: '무국', expectedDom: ['metal'] },
  { query: '마라탕', expectedDom: ['metal'] },

  // 4) 수(水) 주축 대표 식품
  { query: '삼겹살 구이', expectedDom: ['water'] },
  { query: '된장찌개', expectedDom: ['water'] },
  { query: '순두부찌개', expectedDom: ['water'] },
  { query: '미역국', expectedDom: ['water'] },
  { query: '메밀국수', expectedDom: ['water'] },
  { query: '두부', expectedDom: ['water'] },
  { query: '제육볶음', expectedDom: ['water'] },
  { query: '돈까스', expectedDom: ['water'] },

  // 5) 목(木) 주축 대표 식품
  { query: '삼계탕', expectedDom: ['wood'] },
  { query: '치킨', expectedDom: ['wood'] },
  { query: '짬뽕', expectedDom: ['wood'] },
  { query: '짜장면', expectedDom: ['wood'] },
  { query: '칼국수', expectedDom: ['wood'] },
  { query: '부추', expectedDom: ['wood'] },
  { query: '고등어', expectedDom: ['wood'] },
  { query: '김치찌개', expectedDom: ['wood', 'water'] }
];

let passed = 0;
const failures = [];

console.log('=== [1] 대표 음식 36종 SSOT 주축 오행 검증 ===');
for (const tc of GOLDEN_BENCHMARK) {
  const res = analyzeFoodTextLocal(tc.query);
  const sum = ELEMENT_KEYS.reduce((acc, k) => acc + (res.ratios[k] || 0), 0);
  const dom = Object.entries(res.ratios).sort((a, b) => b[1] - a[1])[0][0];
  const ok = res.matched && sum === 100 && tc.expectedDom.includes(dom);

  if (ok) {
    passed++;
  } else {
    failures.push({ query: tc.query, expected: tc.expectedDom, actual: dom, sum, ratios: res.ratios });
  }
}

console.log(`통과: ${passed} / ${GOLDEN_BENCHMARK.length} (${Math.round((passed / GOLDEN_BENCHMARK.length) * 100)}%)`);
if (failures.length > 0) {
  console.log('실패 항목:', failures);
}

console.log('\n=== [2] 조리법 · 온도 보정 방향성 검증 ===');
const porkGrill = analyzeFoodTextLocal('삼겹살 구이');
const porkBoil = analyzeFoodTextLocal('돼지고기 수육');
const hotCoffee = analyzeFoodTextLocal('아메리카노', { servingTemp: 'hot' });
const coldCoffee = analyzeFoodTextLocal('아메리카노', { servingTemp: 'cold' });

const checks = [
  {
    name: '삼겹살 구이 화(火) > 돼지고기 수육 화(火)',
    ok: porkGrill.ratios.fire > porkBoil.ratios.fire,
    detail: `구이 화=${porkGrill.ratios.fire}% vs 수육 화=${porkBoil.ratios.fire}%`
  },
  {
    name: '뜨거운 아메리카노 화(火) > 아이스 아메리카노 화(火)',
    ok: hotCoffee.ratios.fire > coldCoffee.ratios.fire,
    detail: `hot 화=${hotCoffee.ratios.fire}% vs cold 화=${coldCoffee.ratios.fire}%`
  },
  {
    name: '상생 점수: 수(水) 보완 시 금생수(광어 회) > 화 과잉(아메리카노)',
    ok: evaluateHarmony(analyzeFoodTextLocal('광어 회').ratios, 'water', 'fire').score >
        evaluateHarmony(analyzeFoodTextLocal('아메리카노').ratios, 'water', 'fire').score,
    detail: `광어 회=${evaluateHarmony(analyzeFoodTextLocal('광어 회').ratios, 'water', 'fire').score}점 vs 아메리카노=${evaluateHarmony(analyzeFoodTextLocal('아메리카노').ratios, 'water', 'fire').score}점`
  }
];

let dirPass = 0;
for (const c of checks) {
  console.log(`${c.ok ? '✅' : '❌'} ${c.name} (${c.detail})`);
  if (c.ok) dirPass++;
}

if (failures.length > 0 || dirPass < checks.length) {
  process.exitCode = 1;
} else {
  console.log('\n🎉 모든 SSOT 기준 검증 및 물리 방향성 테스트를 통과했습니다!');
}