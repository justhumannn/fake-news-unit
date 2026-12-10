/* 가짜 뉴스 수사대 — 게임 로직
 * 문제(사건)·선택지·정답·해설은 data/cases.json,
 * 점수·등급·Google Form 링크 등 운영 설정은 data/config.json 에 있다.
 * 이 사이트는 학번·이름을 묻거나 저장하지 않는다. */
(async function () {
  const app = document.getElementById('app');
  const dlg = document.getElementById('dlg');

  const getJSON = async url => {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
  };

  let DATA, CFG;
  try {
    [DATA, CFG] = await Promise.all([getJSON('data/cases.json'), getJSON('data/config.json')]);
  } catch (e) {
    app.innerHTML = `<section class="paper"><h2>자료를 불러오지 못했습니다</h2>
      <p class="muted">data/cases.json, data/config.json 파일을 읽을 수 없습니다. 파일을 더블클릭해 연 경우에는 동작하지 않으니,
      GitHub Pages 주소로 접속하거나 로컬 서버(python3 -m http.server)로 실행하세요.</p>
      <p class="muted"><code>${e.message}</code></p></section>`;
    return;
  }

  const { types: TYPES, verdicts: VERDICTS, books: BOOKS, cases: CASES } = DATA;
  const PT = CFG.scoring;
  const TITLE = CFG.title || '가짜 뉴스 수사대';
  const PER_PLAY = Math.max(1, Math.min(CASES.length, CFG.casesPerPlay || 1));
  document.title = TITLE;

  let S;

  function reset() {
    // 다시 플레이할 때는 방금 푼 사건을 뒤로 미뤄 다른 사건이 먼저 나오게 한다.
    const played = new Set(S ? S.queue : []);
    const order = CASES.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    order.sort((a, b) => played.has(a) - played.has(b));
    S = { queue: order.slice(0, PER_PLAY), qi: 0, results: [], items: {}, flags: {}, seen: new Set(), tab: 0, t0: 0 };
  }
  const cur = () => CASES[S.queue[S.qi]];
  const maxOf = c => Object.values(buildItems(c)).filter(i => i.f).length * (PT.find + PT.type) + PT.verdict;
  const total = () => S.results.reduce((a, r) => a + r.score, 0);
  const brand = sub => `<div class="brand"><b>${TITLE}</b>${sub}</div>`;

  function buildItems(c) {
    const items = {};
    c.docs.forEach((d, di) => {
      let n = 0;
      d.blocks.forEach(b => {
        const add = raw => {
          const it = typeof raw === 'string' ? { t: raw } : raw;
          const id = `i${di}_${n++}`;
          items[id] = { ...it, id, doc: d.tab };
          return id;
        };
        if (b.k === 'p') b.ids = b.s.map(add);
        if (b.k === 'chart') b.id = add(b.item);
      });
    });
    return items;
  }

  /* ───────── 화면: 시작 ───────── */
  function viewIntro() {
    app.innerHTML = `
    <div class="bar">${brand('Fact Check Unit')}</div>
    <section class="paper">
      <div class="stamp">수사 지침</div>
      <p class="eyebrow">신입 수사관 배치 안내</p>
      <h1>읽고, 의심하고,<br>근거로 판단하라</h1>
      <p class="lead">당신은 가짜 뉴스 수사대의 수사관입니다. 사건 하나에 기사와 통계, 인터뷰, 참고 도서 메모가 주어집니다. 자료를 직접 읽고 서로 맞춰 보며 거짓과 왜곡을 찾아내세요.</p>
      <ol class="steps">
        <li><div><strong>자료를 모두 읽는다.</strong> 탭을 눌러 기사, 통계, 인터뷰, 독서 메모를 확인합니다.</div></li>
        <li><div><strong>수상한 문장에 표시한다.</strong> 문장이나 그래프를 누르고 어떤 문제인지 고릅니다. 표시할 수 있는 횟수는 정해져 있고, 멀쩡한 문장에 표시하면 감점입니다.</div></li>
        <li><div><strong>최종 판정을 내린다.</strong> 사실인지, 왜곡·과장인지, 근거 없는 거짓인지 결정합니다. 모든 뉴스가 가짜는 아닙니다.</div></li>
        <li><div><strong>결과 인증 화면을 받는다.</strong> 해설을 확인한 뒤 완료 코드를 Google Form에 제출하면 참여 완료입니다.</div></li>
      </ol>
      <p class="muted">사건 ${PER_PLAY}건 무작위 배정 · 약 3~5분 소요 · 등장하는 기관, 인물, 제품, 수치는 모두 지어낸 것입니다.</p>
      <p><button class="btn" id="go">수사 시작</button></p>
    </section>`;
    document.getElementById('go').onclick = () => { S.t0 = Date.now(); startCase(); };
  }

  /* ───────── 화면: 수사 ───────── */
  function startCase() {
    S.items = buildItems(cur());
    S.flags = {}; S.seen = new Set([0]); S.tab = 0;
    S.maxTags = Object.values(S.items).filter(i => i.f).length + (CFG.extraTags ?? 2);
    viewCase();
    window.scrollTo(0, 0);
  }

  function sentence(id) {
    const it = S.items[id];
    return `<span class="s${S.flags[id] ? ' flag' : ''}" role="button" tabindex="0" data-id="${id}">${it.t}</span> `;
  }

  function renderBlock(b) {
    if (b.k === 'h') return `<h3 class="hl">${b.t}</h3>`;
    if (b.k === 'meta') return `<p class="meta">${b.t}</p>`;
    if (b.k === 'p') return `<p>${b.who ? `<span class="who">${b.who}</span>` : ''}${b.ids.map(sentence).join('')}</p>`;
    if (b.k === 'table') return `<table><thead><tr>${b.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
      b.rows.map(r => `<tr>${r.map((x, i) => `<td class="${i ? 'n' : ''}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    if (b.k === 'chart') {
      const h = v => Math.round((v - b.min) / (b.max - b.min) * 100);
      return `<button class="chart${S.flags[b.id] ? ' flag' : ''}" data-id="${b.id}">
        <b>${b.title}</b>
        <div class="plot">
          <div class="axis">${b.ticks.map(t => `<span>${t.toLocaleString()}${b.unit}</span>`).join('')}</div>
          <div class="bars">${b.bars.map(([, v]) => `<div class="bar-col"><span>${v.toLocaleString()}</span><i style="height:${h(v)}%"></i></div>`).join('')}</div>
        </div>
        <div class="xlabels">${b.bars.map(([l]) => `<span>${l}</span>`).join('')}</div>
        <em>${b.cap} 그래프가 수상하면 눌러서 표시하세요.</em>
      </button>`;
    }
    if (b.k === 'memo') return `<div class="memo"><h4>${b.title}</h4><span class="muted">${b.sub}</span><ul>${b.lines.map(l => `<li>${l}</li>`).join('')}</ul></div>`;
    return '';
  }

  function viewCase() {
    const c = cur(), d = c.docs[S.tab];
    const flagged = Object.keys(S.flags);
    const left = S.maxTags - flagged.length;
    const allSeen = S.seen.size === c.docs.length;
    const prog = S.queue.length > 1 ? ` · ${S.qi + 1} / ${S.queue.length}` : '';
    app.innerHTML = `
    <div class="bar">
      ${brand(`${c.no}${prog}`)}
      <div class="score">누적 점수 <strong>${total()}</strong></div>
    </div>
    <section class="paper">
      <div class="case-head">
        <p class="eyebrow">${c.no}</p>
        <h2>${c.title}</h2>
        <p class="muted" style="max-width:70ch">${c.brief}</p>
        <div class="claim"><small>판정 대상 · ${c.target}</small><strong>${c.claim}</strong></div>
      </div>
      <div class="layout">
        <div>
          <div class="tabs" role="tablist">${c.docs.map((x, i) =>
            `<button class="tab${S.seen.has(i) ? ' seen' : ''}" role="tab" aria-selected="${i === S.tab}" data-tab="${i}">${x.tab}<span class="dot"></span></button>`).join('')}</div>
          <article class="doc ${d.cls}">
            <p class="kind">${d.kind}</p>
            ${d.blocks.map(renderBlock).join('')}
          </article>
        </div>
        <aside class="note">
          <h3>수사 수첩</h3>
          <div class="tags">남은 표시 <strong>${left}</strong> / ${S.maxTags}</div>
          ${flagged.length ? `<ol>${flagged.map(id => `<li><q>${S.items[id].t}</q><span>${S.items[id].doc} · ${TYPES[S.flags[id]][0]}</span></li>`).join('')}</ol>`
            : `<p class="empty">아직 표시한 곳이 없습니다. 자료에서 수상한 문장을 눌러 보세요.</p>`}
          <button class="btn" id="judge" ${allSeen ? '' : 'disabled'}>최종 판정하기</button>
          <p class="hint">${allSeen ? '표시를 마쳤다면 판정을 내리세요.' : '아직 열어 보지 않은 자료가 있습니다. 빨간 점이 있는 탭을 확인하세요.'}</p>
        </aside>
      </div>
    </section>`;
    app.querySelectorAll('[data-tab]').forEach(t => t.onclick = () => { S.tab = +t.dataset.tab; S.seen.add(S.tab); viewCase(); });
    app.querySelectorAll('[data-id]').forEach(el => {
      el.onclick = () => openFlag(el.dataset.id);
      if (el.tagName === 'SPAN') el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFlag(el.dataset.id); } };
    });
    document.getElementById('judge').onclick = openVerdict;
  }

  function openFlag(id) {
    const it = S.items[id], picked = S.flags[id];
    const full = !picked && Object.keys(S.flags).length >= S.maxTags;
    dlg.innerHTML = full ? `
      <h3>표시를 모두 썼습니다</h3>
      <p>다른 곳에 표시하려면 수첩에 있는 표시 중 하나를 먼저 해제하세요. 이미 표시한 문장을 다시 누르면 해제할 수 있습니다.</p>
      <div class="dlg-foot"><span></span><button class="btn" data-x>확인</button></div>` : `
      <h3>이 부분의 무엇이 문제인가요?</h3>
      <blockquote>${it.t}</blockquote>
      <div class="opts">${Object.entries(TYPES).map(([k, [n, d]]) =>
        `<button class="opt${picked === k ? ' on' : ''}" data-type="${k}">${n}<small>${d}</small></button>`).join('')}</div>
      <div class="dlg-foot">
        ${picked ? `<button class="link" data-rm>표시 해제</button>` : '<span></span>'}
        <button class="link" data-x>닫기</button>
      </div>`;
    dlg.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { S.flags[id] = b.dataset.type; dlg.close(); viewCase(); });
    dlg.querySelector('[data-rm]')?.addEventListener('click', () => { delete S.flags[id]; dlg.close(); viewCase(); });
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    dlg.showModal();
  }

  function openVerdict() {
    const c = cur();
    dlg.innerHTML = `
      <h3>최종 판정</h3>
      <p class="muted" style="margin:0 0 12px">${c.target}: ${c.claim}</p>
      <div class="opts">${Object.entries(VERDICTS).map(([k, [n, d]]) =>
        `<button class="opt" data-v="${k}">${n}<small>${d}</small></button>`).join('')}</div>
      <div class="dlg-foot"><span></span><button class="link" data-x>자료를 더 살펴보기</button></div>`;
    dlg.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { dlg.close(); finishCase(b.dataset.v); });
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    dlg.showModal();
  }

  /* ───────── 화면: 사건 보고서 ───────── */
  function finishCase(v) {
    const c = cur();
    const rows = [];
    let score = 0;
    for (const it of Object.values(S.items)) {
      const picked = S.flags[it.id];
      if (it.f) {
        if (!picked) rows.push({ it, kind: 'miss', pt: 0 });
        else {
          const typeOk = it.f.includes(picked);
          const pt = PT.find + (typeOk ? PT.type : 0);
          score += pt; rows.push({ it, kind: typeOk ? 'hit' : 'half', pt, picked });
        }
      } else if (picked) { score += PT.wrong; rows.push({ it, kind: 'wrong', pt: PT.wrong, picked }); }
    }
    const vOk = v === c.answer;
    if (vOk) score += PT.verdict;
    score = Math.max(0, score);
    S.results.push({ id: c.id, score, max: maxOf(c), vOk, title: c.title, no: c.no,
      found: rows.filter(r => r.kind === 'hit' || r.kind === 'half').length, flaws: rows.filter(r => r.kind !== 'wrong').length });

    const order = { hit: 0, half: 1, miss: 2, wrong: 3 };
    rows.sort((a, b) => order[a.kind] - order[b.kind]);
    const row = r => {
      const { it } = r;
      const ic = { hit: ['✔', 'good'], half: ['✔', 'good'], miss: ['✘', 'bad'], wrong: ['!', 'bad'] }[r.kind];
      const label = {
        hit: `찾음 · ${TYPES[r.picked]?.[0]}`,
        half: `찾음 · 유형은 "${it.f?.map(k => TYPES[k][0]).join('" 또는 "')}"에 더 가깝습니다`,
        miss: `놓침 · ${it.f?.map(k => TYPES[k][0]).join(' / ')}`,
        wrong: '문제없는 문장에 표시함',
      }[r.kind];
      const why = it.f ? it.why : (it.ok || '자료끼리 서로 일치하는 사실 문장이거나, 한계와 불확실함을 솔직하게 밝힌 문장입니다.');
      return `<div class="find"><span class="ic ${ic[1]}">${ic[0]}</span>
        <div><span class="t">${it.doc} · ${label}</span><q>${it.t}</q><p>${why}</p></div>
        <span class="pt ${r.pt < 0 ? 'bad' : r.pt > 0 ? 'good' : ''}">${r.pt > 0 ? '+' : ''}${r.pt}</span></div>`;
    };
    const last = S.qi === S.queue.length - 1;
    app.innerHTML = `
    <div class="bar">
      ${brand(`${c.no} 수사 보고서`)}
      <div class="score">누적 점수 <strong>${total()}</strong></div>
    </div>
    <section class="paper">
      <div class="stamp">${vOk ? '판정 적중' : '판정 오류'}</div>
      <p class="eyebrow">${c.no} · 수사 결과</p>
      <h2>${c.title}</h2>
      <div class="verdict-box">
        <div><small>나의 판정</small><strong class="${vOk ? 'good' : 'bad'}">${VERDICTS[v][0]}</strong></div>
        <div><small>실제 결론</small><strong>${VERDICTS[c.answer][0]}</strong></div>
      </div>
      <div class="find" style="border-top:0"><span class="ic ${vOk ? 'good' : 'bad'}">${vOk ? '✔' : '✘'}</span>
        <div><p style="margin:0;font-size:15px">${c.verdictWhy}</p></div>
        <span class="pt ${vOk ? 'good' : ''}">${vOk ? '+' + PT.verdict : '0'}</span></div>
      <h3>자료별 단서 해설</h3>
      ${rows.map(row).join('')}
      <div class="total">
        <span>이번 사건 점수 <strong>${score}</strong> / ${maxOf(c)}</span>
        <button class="btn" id="next">${last ? '결과 인증 받기' : '다음 사건으로'}</button>
      </div>
    </section>`;
    document.getElementById('next').onclick = () => { if (last) viewFinal(); else { S.qi++; startCase(); } };
    window.scrollTo(0, 0);
  }

  /* ───────── 화면: 결과 인증 ───────── */
  function formLink(code) {
    const url = (CFG.form?.url || '').trim();
    if (!url) return '';
    const entry = (CFG.form.codeEntry || '').trim();
    if (!entry) return url;
    const key = entry.startsWith('entry.') ? entry : `entry.${entry}`;
    const u = new URL(url);
    u.searchParams.set('usp', 'pp_url');
    u.searchParams.set(key, code);
    return u.toString();
  }

  function viewFinal() {
    const sum = total(), max = S.results.reduce((a, r) => a + r.max, 0), pct = max ? sum / max : 0;
    const rank = CFG.ranks.find(r => pct >= r.min) || CFG.ranks[CFG.ranks.length - 1];
    const ids = S.results.map(r => r.id).join('');
    const code = FNCode.make(CFG.codeSalt || '', ids, sum);
    const secs = Math.round((Date.now() - S.t0) / 1000);
    const dur = `${Math.floor(secs / 60)}분 ${String(secs % 60).padStart(2, '0')}초`;
    const now = new Date();
    const stamp = `${now.getMonth() + 1}월 ${now.getDate()}일 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const link = formLink(code);

    app.innerHTML = `
    <div class="bar">${brand('결과 인증')}</div>
    <section class="paper">
      <div class="stamp">수사 종결</div>
      <p class="eyebrow">결과 인증 페이지</p>
      <p class="rank">${rank.name}</p>
      <p class="big">${sum} / ${max}점</p>
      <p class="lead">${rank.msg}</p>

      <div class="cert" aria-label="결과 인증서">
        <div class="cert-code">
          <small>완료 코드</small>
          <strong id="code">${code}</strong>
          <button class="btn ghost sm" id="copy">코드 복사</button>
        </div>
        <dl class="cert-meta">
          <div><dt>수사한 사건</dt><dd>${S.results.map(r => `${r.no} ${r.title}`).join('<br>')}</dd></div>
          <div><dt>점수</dt><dd>${sum} / ${max}점 (${Math.round(pct * 100)}%)</dd></div>
          <div><dt>등급</dt><dd>${rank.name}</dd></div>
          <div><dt>소요 시간</dt><dd>${dur}</dd></div>
          <div><dt>완료 시각</dt><dd>${stamp}</dd></div>
        </dl>
        <div class="cert-submit">
          <p>${CFG.form?.notice || ''}</p>
          ${link
            ? `<a class="btn" href="${link}" target="_blank" rel="noopener">Google Form으로 결과 제출하기 ↗</a>`
            : `<button class="btn" disabled>Google Form 링크 준비 중</button><p class="muted">운영진이 아직 제출 링크를 설정하지 않았습니다. 이 화면을 캡처해 두세요.</p>`}
        </div>
      </div>

      <h3>사건별 기록</h3>
      <table class="rows"><thead><tr><th>사건</th><th>찾은 단서</th><th>판정</th><th>점수</th></tr></thead><tbody>
        ${S.results.map(r => `<tr><td>${r.no} ${r.title}</td><td class="n">${r.found} / ${r.flaws}</td><td class="${r.vOk ? 'good' : 'bad'}">${r.vOk ? '적중' : '오류'}</td><td class="n">${r.score} / ${r.max}</td></tr>`).join('')}
      </tbody></table>
      <h3>수사에 쓰인 책</h3>
      <ul class="books">${BOOKS.map(([t, d]) => `<li><strong>${t}</strong><br><span class="muted">${d}</span></li>`).join('')}</ul>
      <p style="margin-top:24px"><button class="btn ghost" id="again">다른 사건 수사하기</button></p>
      <p class="muted">다시 플레이하면 새 완료 코드가 발급됩니다. 제출은 한 번만 하세요.</p>
    </section>`;

    document.getElementById('copy').onclick = async e => {
      try { await navigator.clipboard.writeText(code); e.target.textContent = '복사됨'; }
      catch { getSelection().selectAllChildren(document.getElementById('code')); e.target.textContent = '선택됨 · 길게 눌러 복사'; }
    };
    document.getElementById('again').onclick = () => { reset(); viewIntro(); window.scrollTo(0, 0); };
    window.scrollTo(0, 0);
  }

  reset();
  viewIntro();
})();
