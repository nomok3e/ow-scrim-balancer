/*
 * 오버워치 내전 밸런서 - 핵심 알고리즘
 *
 * 점수 체계: 브론즈 5 = 0점 ... 챔피언 1 = 44점 (티어당 5단계, 1이 가장 높음)
 * 팀 구성: 탱커 1 / 딜러 2 / 힐러 2 (5v5)
 * 선수는 포지션별로 티어를 따로 가지며, 티어가 없는 포지션은 플레이하지 않는 것으로 취급합니다.
 */
(function (root) {
  'use strict';

  const TIERS = ['브론즈', '실버', '골드', '플래티넘', '에메랄드', '다이아몬드', '마스터', '그랜드마스터', '챔피언'];
  const ROLES = ['tank', 'dps', 'support'];
  const ROLE_LABEL = { tank: '탱커', dps: '딜러', support: '힐러' };

  // tier: 0(브론즈) ~ 8(챔피언), div: 5 ~ 1 (1이 더 높음)
  function toScore(tier, div) {
    return tier * 5 + (5 - div);
  }
  function fromScore(score) {
    return { tier: Math.floor(score / 5), div: 5 - (score % 5) };
  }
  function scoreLabel(score) {
    const { tier, div } = fromScore(score);
    return TIERS[tier] + ' ' + div;
  }

  // 가능한 모든 k개 조합 (인덱스 배열)
  function combos(arr, k) {
    const out = [];
    (function rec(start, cur) {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (let i = start; i < arr.length; i++) {
        cur.push(arr[i]);
        rec(i + 1, cur);
        cur.pop();
      }
    })(0, []);
    return out;
  }

  /*
   * 10명의 선수로 가능한 모든 팀 조합을 탐색해 비용이 낮은(=균형이 맞는) 순으로 반환합니다.
   * players: [{ id, name, ratings: { tank, dps, support } }]  (ratings 값은 점수 또는 null)
   * 비용 = wTotal * |팀 총점 차이| + wRole * (|탱커 차이| + |딜러 합 차이| + |힐러 합 차이|)
   */
  function solve(players, opts) {
    const { top = 30, wTotal = 1, wRole = 0.5 } = opts || {};
    if (players.length !== 10) throw new Error('정확히 10명이 필요합니다.');

    const r = players.map((p) => p.ratings);
    const can = (i, role) => r[i][role] != null;
    const all = players.map((_, i) => i);
    const results = [];

    for (let a = 0; a < 10; a++) {
      if (!can(a, 'tank')) continue;
      for (let b = a + 1; b < 10; b++) {
        if (!can(b, 'tank')) continue; // a가 항상 A팀 탱커 (팀 교환 중복 제거)
        const rest = all.filter((i) => i !== a && i !== b);

        for (const dpsSet of combos(rest, 4)) {
          if (!dpsSet.every((i) => can(i, 'dps'))) continue;
          const supSet = rest.filter((i) => !dpsSet.includes(i));
          if (!supSet.every((i) => can(i, 'support'))) continue;

          for (const dA of combos(dpsSet, 2)) {
            const dB = dpsSet.filter((i) => !dA.includes(i));
            for (const sA of combos(supSet, 2)) {
              const sB = supSet.filter((i) => !sA.includes(i));

              const tankA = r[a].tank, tankB = r[b].tank;
              const dpsA = r[dA[0]].dps + r[dA[1]].dps;
              const dpsB = r[dB[0]].dps + r[dB[1]].dps;
              const supA = r[sA[0]].support + r[sA[1]].support;
              const supB = r[sB[0]].support + r[sB[1]].support;
              const totalA = tankA + dpsA + supA;
              const totalB = tankB + dpsB + supB;

              const cost =
                wTotal * Math.abs(totalA - totalB) +
                wRole * (Math.abs(tankA - tankB) + Math.abs(dpsA - dpsB) + Math.abs(supA - supB));

              results.push({
                cost,
                tie: Math.random(), // 동점일 때 무작위 순서
                teamA: { tank: a, dps: dA, support: sA, total: totalA },
                teamB: { tank: b, dps: dB, support: sB, total: totalB },
                diff: {
                  total: Math.abs(totalA - totalB),
                  tank: Math.abs(tankA - tankB),
                  dps: Math.abs(dpsA - dpsB),
                  support: Math.abs(supA - supB),
                },
              });
            }
          }
        }
      }
    }

    results.sort((x, y) => x.cost - y.cost || x.tie - y.tie);
    return results.slice(0, top);
  }

  // 포지션별로 플레이 가능한 인원수 (안내 메시지용)
  function roleCounts(players) {
    const c = { tank: 0, dps: 0, support: 0 };
    players.forEach((p) => ROLES.forEach((role) => { if (p.ratings[role] != null) c[role]++; }));
    return c;
  }

  const api = { TIERS, ROLES, ROLE_LABEL, toScore, fromScore, scoreLabel, solve, roleCounts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Balancer = api;
})(typeof window !== 'undefined' ? window : globalThis);
