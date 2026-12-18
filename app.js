(() => {
  'use strict';
  const { TIERS, ROLES, ROLE_LABEL, toScore, fromScore, scoreLabel, solve, roleCounts } = window.Balancer;

  const KEY = 'ow-scrim-balancer-v1';
  const $ = (id) => document.getElementById(id);

  let state = load(); // { players: [{id, name, ratings}], selected: [id] }
  let editingId = null;
  let results = [];
  let current = 0;
  let lastPlayers = [];

  // ---------- 저장/불러오기 ----------
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.players)) return { players: s.players, selected: s.selected || [] };
    } catch (e) { /* 무시 */ }
    return { players: [], selected: [] };
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 무시 */ }
  }
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- 등록 폼 ----------
  function buildRoleInputs() {
    $('roleInputs').innerHTML = ROLES.map((role) => `
      <div class="role-box">
        <label>${ROLE_LABEL[role]}</label>
        <div class="sels">
          <select class="tier" data-role="${role}">
            <option value="">플레이 안 함</option>
            ${TIERS.map((t, i) => `<option value="${i}">${t}</option>`).join('')}
          </select>
          <select class="div" data-role="${role}" disabled>
            ${[5, 4, 3, 2, 1].map((d) => `<option value="${d}">${d}</option>`).join('')}
          </select>
        </div>
      </div>`).join('');

    document.querySelectorAll('select.tier').forEach((sel) => {
      sel.addEventListener('change', () => {
        document.querySelector(`select.div[data-role="${sel.dataset.role}"]`).disabled = sel.value === '';
      });
    });
  }

  function readRatings() {
    const ratings = {};
    ROLES.forEach((role) => {
      const t = document.querySelector(`select.tier[data-role="${role}"]`).value;
      const d = document.querySelector(`select.div[data-role="${role}"]`).value;
      ratings[role] = t === '' ? null : toScore(Number(t), Number(d));
    });
    return ratings;
  }

  function fillForm(player) {
    $('name').value = player ? player.name : '';
    ROLES.forEach((role) => {
      const tier = document.querySelector(`select.tier[data-role="${role}"]`);
      const div = document.querySelector(`select.div[data-role="${role}"]`);
      const score = player ? player.ratings[role] : null;
      if (score == null) {
        tier.value = ''; div.value = '5'; div.disabled = true;
      } else {
        const f = fromScore(score);
        tier.value = String(f.tier); div.value = String(f.div); div.disabled = false;
      }
    });
  }

  function resetForm() {
    editingId = null;
    fillForm(null);
    $('saveBtn').textContent = '추가';
    $('cancelBtn').hidden = true;
  }

  $('playerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('name').value.trim();
    const ratings = readRatings();
    if (!name) return;
    if (ROLES.every((r) => ratings[r] == null)) {
      alert('최소 한 포지션의 티어를 선택해주세요.');
      return;
    }
    const dup = state.players.some((p) => p.id !== editingId && p.name.toLowerCase() === name.toLowerCase());
    if (dup) { alert('이미 같은 닉네임이 있습니다.'); return; }

    if (editingId) {
      const p = state.players.find((x) => x.id === editingId);
      p.name = name; p.ratings = ratings;
    } else {
      state.players.push({ id: newId(), name, ratings });
    }
    save();
    resetForm();
    renderRoster();
  });
  $('cancelBtn').addEventListener('click', resetForm);

  // ---------- 로스터 ----------
  function chip(role, score) {
    if (score == null) return `<span class="chip off">${ROLE_LABEL[role]} -</span>`;
    return `<span class="chip t${fromScore(score).tier}">${ROLE_LABEL[role]} ${scoreLabel(score)}</span>`;
  }

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function renderRoster() {
    // 삭제된 선수는 선택에서 제거
    const ids = new Set(state.players.map((p) => p.id));
    state.selected = state.selected.filter((id) => ids.has(id));

    const box = $('roster');
    if (!state.players.length) {
      box.innerHTML = '<div class="empty">등록된 선수가 없습니다. 위에서 추가하거나 “예시 10명”을 눌러보세요.</div>';
    } else {
      box.innerHTML = state.players.map((p) => {
        const checked = state.selected.includes(p.id);
        return `
        <div class="player ${checked ? 'checked' : ''}" data-id="${p.id}">
          <input type="checkbox" ${checked ? 'checked' : ''} aria-label="${esc(p.name)} 선택">
          <div class="nm" title="${esc(p.name)}">${esc(p.name)}</div>
          <div class="badges">${ROLES.map((r) => chip(r, p.ratings[r])).join('')}</div>
          <div class="acts">
            <button type="button" data-act="edit">수정</button>
            <button type="button" data-act="del" class="danger">삭제</button>
          </div>
        </div>`;
      }).join('');
    }
    updateSelectionUI();
    save();
  }

  function updateSelectionUI() {
    const n = state.selected.length;
    $('selCount').textContent = `${n} / 10`;
    $('balanceBtn').disabled = n !== 10;
    $('msg').textContent = n > 10 ? '참가자는 정확히 10명이어야 합니다.' : '';
  }

  $('roster').addEventListener('click', (e) => {
    const row = e.target.closest('.player');
    if (!row) return;
    const id = row.dataset.id;

    if (e.target.matches('input[type="checkbox"]')) {
      if (e.target.checked) state.selected.push(id);
      else state.selected = state.selected.filter((x) => x !== id);
      row.classList.toggle('checked', e.target.checked);
      updateSelectionUI();
      save();
      return;
    }
    const act = e.target.dataset.act;
    if (act === 'edit') {
      const p = state.players.find((x) => x.id === id);
      editingId = id;
      fillForm(p);
      $('saveBtn').textContent = '수정 저장';
      $('cancelBtn').hidden = false;
      $('name').focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (act === 'del') {
      const p = state.players.find((x) => x.id === id);
      if (!confirm(`“${p.name}” 선수를 삭제할까요?`)) return;
      state.players = state.players.filter((x) => x.id !== id);
      if (editingId === id) resetForm();
      renderRoster();
    }
  });

  // ---------- 밸런스 ----------
  function runBalance() {
    const players = state.selected.map((id) => state.players.find((p) => p.id === id));
    lastPlayers = players;
    results = solve(players, { top: 30 });

    if (!results.length) {
      const c = roleCounts(players);
      $('resultCard').hidden = true;
      $('msg').textContent =
        `가능한 조합이 없습니다. 포지션별 가능 인원 — 탱커 ${c.tank}명(최소 2), 딜러 ${c.dps}명(최소 4), 힐러 ${c.support}명(최소 4). ` +
        '선수들의 포지션을 더 열어주세요.';
      return;
    }
    $('msg').textContent = '';
    current = 0;
    renderResult();
  }

  function renderResult() {
    $('resultCard').hidden = false;
    const r = results[current];
    const P = lastPlayers;

    $('tabs').innerHTML = results.slice(0, 5).map((_, i) =>
      `<button type="button" data-i="${i}" class="${i === current ? 'active' : ''}">추천 ${i + 1}</button>`).join('');

    const winner = r.teamA.total === r.teamB.total ? null : (r.teamA.total > r.teamB.total ? 'A' : 'B');
    $('summary').innerHTML =
      `총점 A <b>${r.teamA.total}</b> vs B <b>${r.teamB.total}</b> (차이 <b>${r.diff.total}</b>점` +
      `${winner ? `, ${winner}팀이 약간 높음` : ''}) · ` +
      `탱커 차이 ${r.diff.tank} · 딜러 합 차이 ${r.diff.dps} · 힐러 합 차이 ${r.diff.support}` +
      `<br><span>※ 1단계 = 1점 (브론즈 5 = 0점 ~ 챔피언 1 = 44점)</span>`;

    const slot = (idx, role) => {
      const p = P[idx];
      const s = p.ratings[role];
      return `<div class="slot"><span class="role">${ROLE_LABEL[role]}</span>
        <span class="who">${esc(p.name)}</span>
        <span class="chip t${fromScore(s).tier}">${scoreLabel(s)}</span></div>`;
    };
    const team = (t, cls, name) => `
      <div class="team ${cls}">
        <h3>${name} <span>총점 ${t.total}</span></h3>
        ${slot(t.tank, 'tank')}
        ${t.dps.map((i) => slot(i, 'dps')).join('')}
        ${t.support.map((i) => slot(i, 'support')).join('')}
      </div>`;
    $('teams').innerHTML = team(r.teamA, 'a', '팀 A') + team(r.teamB, 'b', '팀 B');
  }

  $('balanceBtn').addEventListener('click', runBalance);
  $('rerollBtn').addEventListener('click', runBalance); // 동점 조합이 무작위로 다시 섞임
  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    current = Number(b.dataset.i);
    renderResult();
  });

  $('copyBtn').addEventListener('click', async () => {
    const r = results[current];
    const P = lastPlayers;
    const line = (idx, role) => `${ROLE_LABEL[role]}: ${P[idx].name} (${scoreLabel(P[idx].ratings[role])})`;
    const block = (t, name) =>
      [`[${name}] 총점 ${t.total}`, line(t.tank, 'tank'), ...t.dps.map((i) => line(i, 'dps')),
        ...t.support.map((i) => line(i, 'support'))].join('\n');
    const text = block(r.teamA, '팀 A') + '\n\n' + block(r.teamB, '팀 B');
    try {
      await navigator.clipboard.writeText(text);
      $('copyBtn').textContent = '복사됨!';
    } catch (e) {
      prompt('아래 내용을 복사하세요', text);
    }
    setTimeout(() => ($('copyBtn').textContent = '텍스트 복사'), 1500);
  });

  // ---------- 예시 / 내보내기 / 불러오기 / 전체 삭제 ----------
  const SAMPLE = [
    ['탱고수', { tank: [5, 3] }], ['탱서브', { tank: [4, 1], dps: [3, 2] }],
    ['딜러A', { dps: [5, 4], support: [3, 1] }], ['딜러B', { dps: [4, 2] }],
    ['딜러C', { dps: [3, 5], tank: [3, 4] }], ['딜러D', { dps: [6, 5] }],
    ['힐러A', { support: [5, 2] }], ['힐러B', { support: [4, 3], dps: [2, 1] }],
    ['힐러C', { support: [3, 4] }], ['힐러D', { support: [6, 3], tank: [5, 5] }],
  ];
  $('sampleBtn').addEventListener('click', () => {
    if (state.players.length && !confirm('현재 목록에 예시 선수를 추가합니다. 계속할까요?')) return;
    SAMPLE.forEach(([name, rs]) => {
      if (state.players.some((p) => p.name === name)) return;
      const ratings = { tank: null, dps: null, support: null };
      Object.keys(rs).forEach((role) => { ratings[role] = toScore(rs[role][0], rs[role][1]); });
      const id = newId();
      state.players.push({ id, name, ratings });
      state.selected.push(id);
    });
    state.selected = state.selected.slice(0, 10);
    renderRoster();
  });

  $('exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ players: state.players }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ow-scrim-players.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const list = Array.isArray(data) ? data : data.players;
      if (!Array.isArray(list)) throw new Error('형식 오류');
      const valid = list.filter((p) => p && typeof p.name === 'string' && p.ratings)
        .map((p) => ({
          id: newId(),
          name: p.name.slice(0, 20),
          ratings: Object.fromEntries(ROLES.map((r) => [r, Number.isInteger(p.ratings[r]) && p.ratings[r] >= 0 && p.ratings[r] <= 44 ? p.ratings[r] : null])),
        }));
      if (!valid.length) throw new Error('선수 없음');
      if (!confirm(`${valid.length}명을 불러옵니다. 현재 목록은 대체됩니다. 계속할까요?`)) return;
      state = { players: valid, selected: [] };
      resetForm();
      renderRoster();
    } catch (err) {
      alert('불러오기에 실패했습니다. 이 사이트에서 내보낸 JSON 파일인지 확인해주세요.');
    }
  });

  $('clearBtn').addEventListener('click', () => {
    if (!state.players.length || !confirm('모든 선수를 삭제할까요?')) return;
    state = { players: [], selected: [] };
    $('resultCard').hidden = true;
    resetForm();
    renderRoster();
  });

  // ---------- 시작 ----------
  buildRoleInputs();
  fillForm(null);
  renderRoster();
})();
