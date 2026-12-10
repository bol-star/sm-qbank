{
const $ = s => document.querySelector(s);
const DIFFS = ['상', '중', '하'];
const MM = 96 / 25.4;
const LS = 'qbank52.v1';
const PAGE = {top: 15, foot: 17, colH: 297 - 15 - 17, gap: 5, gGap: 1.5};

let IDX = [];
const cache = {};
const SCHOOL = '생명초등학교';
let st = {subj: '국어', units: {국어: [1], 수학: [1]}, n: 25, mode: 'auto', man: {상: 4, 중: 13, 하: 8}, fs: '1', withAns: true, withExp: true, vary: true};
let test = null;

try { Object.assign(st, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) {}
if (!['1', '1.08', '1.16'].includes(String(st.fs))) st.fs = '1';
delete st.school; delete st.title;
function persist() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) {} }

const unitLabel = u => u.key === 'k7' ? '매체' : u.unit + '단원';
const unitTitle = u => (u.key === 'k7' ? '매체' : u.unit) + '. ' + u.name;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// ---------- 난이도 비율 16 : 52 : 32 (나머지는 큰 순서, 같으면 중 → 상 → 하) ----------
function ratio(n) {
  const w = {상: 16, 중: 52, 하: 32}, out = {}, rem = [];
  let s = 0;
  for (const d of DIFFS) { const v = n * w[d]; out[d] = Math.floor(v / 100); s += out[d]; rem.push([d, v % 100]); }
  const pri = {중: 0, 상: 1, 하: 2};
  rem.sort((a, b) => b[1] - a[1] || pri[a[0]] - pri[b[0]]);
  for (let k = n - s, i = 0; k > 0; k--, i++) out[rem[i % 3][0]]++;
  return out;
}

// ---------- 데이터 ----------
// 그림은 단원마다 한 파일(img/<단원>.json)로 묶어 두고, 문항 글의 img/이름 자리를 data URL로 바꿔 넣는다
// 잠금판(lock.js)이 있으면 암호를 풀어 읽고, 없으면 그냥 읽는다
const getText = p => window.QB_FETCH ? window.QB_FETCH(p) : fetch(p).then(r => { if (!r.ok) throw new Error(p); return r.text(); });
const imgPacks = {};
function loadPack(key) {
  if (!imgPacks[key]) imgPacks[key] = getText('img/' + key + '.json').then(JSON.parse).catch(() => ({}));
  return imgPacks[key];
}
window.QB_IMG = name => { const m = /^([km]\d)/.exec(name); return m ? loadPack(m[1]).then(p => p[name] || null) : Promise.resolve(null); };
function loadUnit(key) {
  if (!cache[key]) cache[key] = Promise.all([
    getText('data/' + key + '.json')
  ]).then(async ([txt]) => {
    if (txt.includes('img/')) {
      const pack = await loadPack(key);
      txt = txt.replace(/img\/([A-Za-z0-9_.\-]+\.(?:png|jpe?g|gif|bmp|svg))/g, (m, n) => pack[n] || m);
    }
    const d = prep(JSON.parse(txt));
    // 숫자 바꾸기 틀이 있는 단원(수학)만: 없으면 조용히 넘어간다
    if (window.QBV && window.QBV.units.includes(key)) {
      try { new Function('QBV', await getText('vary/' + key + '.js'))(window.QBV); } catch (e) {}
      d.nVary = d.pool.filter(q => window.QBV.has(q)).length;
    }
    return d;
  });
  return cache[key];
}
// 숫자 바꾸기: 틀이 있는 문항은 새 숫자로 (실패하면 원래 문항)
function varyQ(q, seed) {
  const base = q.orig || q;
  if (!st.vary || st.subj !== '수학' || !window.QBV || !window.QBV.has(base)) return base;
  const v = window.QBV.make(base, seed == null ? (Math.random() * 2 ** 31) >>> 0 : seed);
  if (!v) return base;
  v.orig = base;
  return v;
}
// 시험지 전체를 바꿀 때: 같은 묶음 지문의 문항은 같은 seed를 써야 표의 숫자가 맞는다
function varyAll(items) {
  const seeds = new Map();
  return items.map(q => { if (!seeds.has(q.ck)) seeds.set(q.ck, (Math.random() * 2 ** 31) >>> 0); return varyQ(q, seeds.get(q.ck)); });
}
// 같은 지문(기호 ㉠·㉡ 위치만 다른 판)을 한 시험지에 두 번 넣지 않으려고 지문 글자로 열쇠를 만든다
function psigOf(g) {
  if (!g) return '';
  const t = (g.ptext || g.body || '').replace(/<[^>]+>/g, '')   // ptext: 그림으로 바꾼 매체 자료의 원래 글.replace(/&[a-z#0-9]+;/gi, '').replace(/[^가-힣0-9a-zA-Z]/g, '');
  return t.length >= 20 ? t : '';
}
// 이미 고른 지문과 첫머리가 같거나, 한쪽이 다른 쪽을 품고 있으면(같은 글의 다른 판·발췌) 건너뛴다
const psigBusy = (used, cl) => {
  if (!cl.psig || !used.psig) return false;
  const a = cl.psig, ha = a.slice(0, 24);
  for (const [b, key] of used.psig) {
    if (key === cl.key) continue;
    if (b.slice(0, 24) === ha || b.includes(ha) || a.includes(b.slice(0, 24))) return true;
  }
  return false;
};

function prep(d) {
  const meta = IDX.find(u => u.key === d.key);
  d.meta = meta;
  const seen = new Set();
  d.pool = [];
  const clusters = new Map();
  for (const q of d.qs) {
    if (q.bad || seen.has(q.sig)) continue;
    seen.add(q.sig);
    q.unitKey = d.key;
    const g = q.g ? d.groups[q.g] : null;
    q.ck = g ? d.key + ':' + g.sig : d.key + ':q' + q.n;
    if (!clusters.has(q.ck)) clusters.set(q.ck, {key: q.ck, g, qs: [], psig: psigOf(g)});
    clusters.get(q.ck).qs.push(q);
    q.cl = clusters.get(q.ck);
    d.pool.push(q);
  }
  d.clusters = [...clusters.values()];
  return d;
}

// ---------- 출제 ----------
const sumOf = o => DIFFS.reduce((s, d) => s + (o[d] || 0), 0);
const needOf = () => st.mode === 'manual' ? {상: st.man.상, 중: st.man.중, 하: st.man.하} : ratio(st.n);

function allocate(datas, need, warn) {
  const n = sumOf(need);
  const cap = datas.map(d => { const c = {상: 0, 중: 0, 하: 0}; d.pool.forEach(q => c[q.diff]++); return c; });
  const alloc = datas.map(() => ({상: 0, 중: 0, 하: 0}));
  const tot = datas.map(() => 0);
  const target = n / datas.length;
  const pickUnit = d => {
    let best = -1, bv = -Infinity;
    datas.forEach((_, i) => {
      if (cap[i][d] - alloc[i][d] <= 0) return;
      const v = target - tot[i] + Math.random() * 0.01;
      if (v > bv) { bv = v; best = i; }
    });
    return best;
  };
  const deficit = {상: 0, 중: 0, 하: 0};
  for (const d of DIFFS) for (let k = 0; k < need[d]; k++) {
    const u = pickUnit(d);
    if (u < 0) { deficit[d]++; continue; }
    alloc[u][d]++; tot[u]++;
  }
  const fb = {상: ['중', '하'], 중: ['하', '상'], 하: ['중', '상']};
  for (const d of DIFFS) {
    const moved = {};
    for (let k = 0; k < deficit[d]; k++) {
      for (const f of fb[d]) {
        const u = pickUnit(f);
        if (u >= 0) { alloc[u][f]++; tot[u]++; moved[f] = (moved[f] || 0) + 1; break; }
      }
    }
    if (deficit[d]) warn.push(`‘${d}’ 문제가 ${deficit[d]}개 모자라서 ${Object.entries(moved).map(([f, c]) => `${f} ${c}개`).join(', ')}로 채웠어요.`);
  }
  return {need, alloc};
}

function sampleUnit(d, counts, used) {
  const need = Object.assign({}, counts), out = [];
  used.psig = used.psig || new Map();
  const per = new Map();
  // 1차: 같은 지문 겹치지 않게, 지문 하나에 4문항까지 → 모자라면 2차: 지문 겹침 허용 → 3차: 개수 제한 없이
  for (const pass of [0, 1, 2]) {
    if (DIFFS.every(x => need[x] <= 0)) break;
    for (const cl of shuffle(d.clusters)) {
      if (pass === 0 && psigBusy(used, cl)) continue;
      let taken = per.get(cl.key) || 0;
      for (const q of shuffle(cl.qs)) {
        if (pass < 2 && taken >= 4) break;
        if (need[q.diff] > 0 && !used.has(q.sig)) { out.push(q); used.add(q.sig); need[q.diff]--; taken++; }
      }
      per.set(cl.key, taken);
      if (taken && cl.psig) used.psig.set(cl.psig, cl.key);
      if (DIFFS.every(x => need[x] <= 0)) break;
    }
  }
  return out;
}

// 단원 순 → 교과서 쪽수 순(묶음은 함께) → 원래 순서
function order(items) {
  const first = new Map(), fpg = new Map();
  items.forEach(q => {
    const k = q.ck;
    first.set(k, Math.min(first.has(k) ? first.get(k) : 1e9, q.n));
    fpg.set(k, Math.min(fpg.has(k) ? fpg.get(k) : 1e9, q.pg == null ? 999 : q.pg));
  });
  const uo = q => IDX.findIndex(u => u.key === q.unitKey);
  return items.sort((a, b) => uo(a) - uo(b) || fpg.get(a.ck) - fpg.get(b.ck) || first.get(a.ck) - first.get(b.ck) || a.n - b.n);
}

async function makeTest() {
  const units = IDX.filter(u => u.subject === st.subj && st.units[st.subj].includes(u.unit));
  if (!units.length) { flash('단원을 하나 이상 골라 주세요.'); return; }
  const datas = await Promise.all(units.map(u => loadUnit(u.key)));
  const warn = [];
  const avail = datas.reduce((s, d) => s + d.pool.length, 0);
  let need = needOf();
  let n = sumOf(need);
  if (!n) { flash('문항 수를 1개 이상으로 정해 주세요.'); return; }
  if (n > avail) {
    warn.push(`고른 단원의 문제가 ${avail}개라서 ${avail}문항으로 만들었어요.`);
    if (st.mode === 'manual') { for (const d of ['중', '하', '상']) while (sumOf(need) > avail && need[d] > 0) need[d]--; }
    else need = ratio(avail);
    n = avail;
  }
  const {alloc} = allocate(datas, need, warn);
  const used = new Set();
  let items = [];
  datas.forEach((d, i) => { items = items.concat(sampleUnit(d, alloc[i], used)); });
  test = {subj: st.subj, units, datas, items: order(varyAll(items)), need, warn};
  await render();
}

function swapQ(idx) {
  const q = test.items[idx];
  const d = test.datas.find(x => x.key === q.unitKey);
  const used = new Set(test.items.map(x => x.sig));
  used.psig = new Map();
  test.items.forEach(x => { if (x !== q && x.cl && x.cl.psig) used.psig.set(x.cl.psig, x.cl.key); });
  const inTest = new Set(test.items.map(x => x.ck));
  const cands = d.pool.filter(x => x.diff === q.diff && !used.has(x.sig) && !psigBusy(used, x.cl));
  if (!cands.length) { flash(`${unitLabel(d.meta)}에는 바꿀 수 있는 ‘${q.diff}’ 문제가 더 없어요.`); return; }
  const near = cands.filter(x => x.ck === q.ck || inTest.has(x.ck));
  const pool = near.length && Math.random() < 0.6 ? near : cands;
  const pickQ = pool[Math.floor(Math.random() * pool.length)];
  const sib = test.items.find((x, k) => k !== idx && x.ck === pickQ.ck && x.vseed != null);
  const nq = varyQ(pickQ, sib ? sib.vseed : undefined);
  test.items[idx] = nq;
  test.items = order(test.items);
  test.flash = nq.sig;
  render();
}

// 긴 지문 나누기: .gb의 문단(또는 글상자 안 문단)을 단위로 삼는다
function splitUnits(el) {
  const gb = el.querySelector('.gb'), gh = el.querySelector('.gh');
  const units = [];
  let k = 0;
  [...gb.children].forEach(ch => {
    const bxs = ch.matches('.p') ? ch.querySelectorAll(':scope > .bx') : [];
    const outside = bxs.length === 1 ? ch.textContent.trim().length - bxs[0].textContent.trim().length : 1;
    if (bxs.length === 1 && outside < 3 && bxs[0].children.length > 1) {
      const key = 'b' + (k++);
      [...bxs[0].children].forEach(p => units.push({kind: 'box', node: p, wrap: ch, box: bxs[0], key}));
    } else units.push({kind: 'top', node: ch});
  });
  return {gh, units};
}
function buildPart(sp, avail, withHead, meas) {
  const el = document.createElement('div');
  el.className = 'gblk';
  if (withHead && sp.gh) el.appendChild(sp.gh);
  const gb = document.createElement('div');
  gb.className = 'gb';
  el.appendChild(gb);
  meas.appendChild(el);
  let wrap = null, box = null, key = null, n = 0;
  const used = [];
  const H = () => el.getBoundingClientRect().height / MM;
  while (sp.units.length) {
    const u = sp.units[0];
    let fresh = false;
    if (u.kind === 'top') gb.appendChild(u.node);
    else {
      if (key !== u.key) {
        wrap = u.wrap.cloneNode(false); box = u.box.cloneNode(false);
        box.style.minHeight = '0';
        wrap.appendChild(box); gb.appendChild(wrap); key = u.key; fresh = true;
      }
      box.appendChild(u.node);
    }
    if (n > 0 && H() > avail) {
      u.node.remove();
      if (fresh) { wrap.remove(); key = null; }
      break;
    }
    used.push(sp.units.shift());
    n++;
  }
  return {el, h: H(), used};
}

// ---------- 점수: 100점을 문항 수로 나누고 남는 점수는 상 → 중 → 하 순으로 1점씩 ----------
function scores(items) {
  const n = items.length, base = Math.floor(100 / n);
  let r = 100 - base * n;
  const s = items.map(() => base);
  for (const d of DIFFS) items.forEach((q, i) => { if (r > 0 && q.diff === d) { s[i]++; r--; } });
  return s;
}

// ---------- 렌더 ----------
function headerTitle() {
  const names = test.units.map(unitTitle);
  const n = names.length;
  const lines = [];
  if (n <= 3) names.forEach(t => lines.push(t));
  else for (let i = 0; i < n; i += 2) lines.push(names.slice(i, i + 2).join('\u2003'));
  return `<div class="tt n${Math.min(n, 4)}">${lines.map(t => `<span>${esc(t)}</span>`).join('')}</div>`;
}
function unitRange(us) {
  const nums = us.map(u => u.unit).filter(v => !(st.subj === '국어' && v === 7));
  const media = us.some(u => u.key === 'k7');
  let t = '';
  if (nums.length) {
    const contiguous = nums.every((v, i) => i === 0 || v === nums[i - 1] + 1);
    t = (contiguous && nums.length > 2 ? nums[0] + '~' + nums[nums.length - 1] : nums.join(', ')) + '단원';
  }
  if (media) t = t ? t + ', 매체' : '매체';
  return t;
}

// 객관식이면 발문 끝에 답 쓰는 괄호를 붙인다 (원본에 빈 괄호가 이미 있으면 그대로)
function withBlank(q) {
  if (q._ab !== undefined) return q._ab;
  const mc = q.html.includes('class="chs"') || /^\s*[①②③④⑤]/.test(q.ans || '');
  if (!mc) return (q._ab = q.html);
  const t = document.createElement('div');
  t.innerHTML = q.html;
  const c = t.cloneNode(true);
  c.querySelectorAll('.chs').forEach(e => e.remove());
  c.querySelectorAll('table').forEach(tb => { if (!tb.textContent.trim()) tb.replaceWith('\u2002\u2002'); }); // '( [빈 칸] )' 괄호
  if (/\([\s\u2002\u3000\u00a0]{2,}\)/.test(c.textContent)) return (q._ab = q.html);
  const p = [...t.querySelectorAll(':scope > .p')].find(x => !x.classList.contains('e') && x.textContent.trim());
  if (!p) return (q._ab = q.html);
  p.insertAdjacentHTML('beforeend', '<span class="ab">(<i></i>)</span>');
  return (q._ab = t.innerHTML);
}

// 원본 그림틀보다 그림 조각이 삐져나간 연결선 그림은 틀을 넓히고, 단보다 넓은 글상자·그림은 들여쓰기를 줄이거나 줄여서 맞춘다
function fitWide(root) {
  root.querySelectorAll('svg.cn').forEach(sv => {
    const vb = sv.viewBox && sv.viewBox.baseVal;
    if (!vb || !vb.width) return;
    let bb; try { bb = sv.getBBox(); } catch (e) { return; }
    if (!bb || !bb.width) return;
    const x0 = Math.min(vb.x, bb.x - 40), y0 = Math.min(vb.y, bb.y - 40);
    const x1 = Math.max(vb.x + vb.width, bb.x + bb.width + 40), y1 = Math.max(vb.y + vb.height, bb.y + bb.height + 40);
    const W = x1 - x0, H = y1 - y0;
    if (W <= vb.width * 1.01 && H <= vb.height * 1.01) return;
    const wmm = parseFloat(sv.style.width) || 0;
    sv.setAttribute('viewBox', `${x0} ${y0} ${W} ${H}`);
    if (wmm) sv.style.width = (wmm * W / vb.width).toFixed(2) + 'mm';
    sv.style.aspectRatio = `${W}/${H}`;
  });
  root.querySelectorAll('.qb > .qc, .gblk > .gb').forEach(box => {
    const lim = box.getBoundingClientRect().right + 0.5;
    box.querySelectorAll('.bx, table.tb, svg.cn, img.im').forEach(el => {
      if (el.closest('.ch') || el.parentElement.closest('.bx, table.tb')) return;
      if (el.getBoundingClientRect().right <= lim) return;
      const p = el.closest('.p');
      if (p) { p.style.textIndent = '0'; p.style.paddingLeft = '0'; }
      const r = el.getBoundingClientRect();
      if (r.right > lim && r.width > 0) el.style.zoom = Math.max(0.6, (lim - r.left) / r.width).toFixed(3);
    });
  });
}

function blocksHTML() {
  const its = test.items, out = [];
  for (let i = 0; i < its.length; i++) {
    const q = its[i];
    if (q.cl.g && (i === 0 || its[i - 1].ck !== q.ck)) {
      let j = i; while (j + 1 < its.length && its[j + 1].ck === q.ck) j++;
      const rng = j > i ? ` (${i + 1}~${j + 1})` : '';
      const gg = (its.slice(i, j + 1).find(x => x.gv) || {}).gv || q.cl.g;
      out.push({type: 'g', ck: q.ck, html: `<div class="gh">${gg.head}${rng}</div><div class="gb">${gg.body}</div>`});
    }
    out.push({type: 'q', idx: i, html: `<div class="qn">${i + 1}</div><div class="qc">${withBlank(q)}</div><button type="button" class="sw" data-i="${i}">바꾸기</button>${q.vx ? '<span class="vx" title="원래 문제에서 숫자를 바꾼 문항">숫자 바뀜</span>' : ''}`});
  }
  return out;
}

async function render() {
  persist();
  const fs = st.fs;
  const sheets = $('#sheets');
  const meas = $('#measure');
  meas.style.width = '87mm';
  meas.style.setProperty('--fs', fs);
  meas.innerHTML = '';
  const blocks = blocksHTML();
  blocks.forEach(b => {
    const el = document.createElement('div');
    el.className = b.type === 'g' ? 'gblk' : 'qb';
    el.innerHTML = b.html;
    if (b.type === 'q' && test.flash === test.items[b.idx].sig) el.classList.add('flash');
    meas.appendChild(el);
    b.el = el;
  });
  // 1쪽 머리
  const ph = document.createElement('div');
  ph.className = 'ph';
  ph.innerHTML = `<div class="sj">${esc(st.subj)}<br>5-2</div>${headerTitle()}<div class="who"><span>${esc(SCHOOL)}</span><span>5학년        반        번</span><span>이름:                    </span></div>`;
  const phWrap = document.createElement('div');
  phWrap.style.width = '184mm';
  phWrap.appendChild(ph);
  meas.appendChild(phWrap);
  try { await document.fonts.ready; } catch (e) {}
  layoutChoices(meas);
  fitWide(meas);
  const hmm = el => el.getBoundingClientRect().height / MM;
  blocks.forEach(b => { b.h = hmm(b.el); });
  // 묶음 지문 높이(한글 파일에서 긴 지문은 단이 바뀌어도 되게 하려고)
  test.gh = {};
  blocks.forEach((b, i) => { if (b.type === 'g') test.gh[b.ck] = {g: b.h, q: blocks[i + 1] ? blocks[i + 1].h : 0}; });
  const phH = hmm(ph) + 4;

  // 쪽 나누기
  const pages = [];
  let page = null, col = null, ci = 0;
  const newPage = () => { page = {cols: [[], []], first: !pages.length}; pages.push(page); ci = 0; col = {list: page.cols[0], used: 0}; };
  const colH = () => PAGE.colH - (page.first ? phH : 0);
  const nextCol = () => { if (ci === 0) { ci = 1; col = {list: page.cols[1], used: 0}; } else newPage(); };
  newPage();
  const place = (b, gap) => { b.gapTop = gap; col.list.push(b); col.used += gap + b.h; };
  const gapAfter = () => !col.list.length ? 0 : (col.list[col.list.length - 1].type === 'g' ? PAGE.gGap : PAGE.gap);
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    b.zoom = 1;
    // 한 단보다 긴 지문은 문단 단위로 나눠서 다음 단으로 이어 싣기
    const firstQ = b.type === 'g' && blocks[i + 1] ? PAGE.gGap + blocks[i + 1].h : 0;
    const remain = colH() - col.used - gapAfter();
    if (b.type === 'g' && (b.h > colH() - 0.5 || (b.h + firstQ > remain && remain >= 70 && b.h >= 110))) {
      if (col.list.length && remain < 70) nextCol();
      const sp = splitUnits(b.el);
      let first = true;
      while (sp.units.length) {
        const gap = gapAfter();
        const avail = colH() - col.used - gap;
        const part = buildPart(sp, avail, first, meas);
        if (part.h > avail + 0.5 && col.list.length) { sp.units.unshift(...part.used); part.el.remove(); nextCol(); continue; }
        first = false;
        const pb = {type: sp.units.length ? 'gp' : 'g', el: part.el, h: part.h, zoom: 1};
        if (pb.h > avail) { pb.zoom = avail / pb.h; pb.h = avail; }
        place(pb, gap);
        if (sp.units.length) nextCol();
      }
      continue;
    }
    const needH = b.h + (b.type === 'g' && blocks[i + 1] ? PAGE.gGap + blocks[i + 1].h : 0);
    if (col.list.length && col.used + gapAfter() + needH > colH()) nextCol();
    if (b.h > colH()) { b.zoom = colH() / b.h; b.h = colH(); }
    place(b, gapAfter());
  }
  if (!pages[pages.length - 1].cols[0].length) pages.pop();

  // 화면 구성
  sheets.innerHTML = '';
  const lastP = pages.length - 1;
  pages.forEach((p, pi) => {
    const sc = document.createElement('div');
    sc.className = 'scaler';
    const pg = document.createElement('div');
    pg.className = 'page qz' + (pi === lastP && !st.withAns ? ' last' : '');
    pg.style.setProperty('--fs', fs);
    if (p.first) pg.appendChild(ph);
    const cols = document.createElement('div');
    cols.className = 'cols';
    const H = PAGE.colH - (p.first ? phH : 0);
    cols.style.height = H + 'mm';
    p.cols.forEach((list, k) => {
      const c = document.createElement('div');
      c.className = 'col';
      const used = list.reduce((s, b) => s + b.gapTop + b.h, 0);
      const isLast = pi === lastP && (k === 1 || !p.cols[1].length);
      const nq = list.filter(b => b.type === 'q').length || 1;
      const extra = Math.max(0, Math.min((H - used) / nq, isLast ? 6 : 16) - 0.2);
      list.forEach(b => {
        b.el.style.marginTop = b.gapTop + 'mm';
        if (b.zoom < 1) b.el.style.zoom = b.zoom;
        if (b.type === 'q') b.el.style.paddingBottom = extra + 'mm';
        c.appendChild(b.el);
      });
      cols.appendChild(c);
    });
    pg.appendChild(cols);
    const pf = document.createElement('div');
    pf.className = 'pf';
    pg.appendChild(pf);
    sc.appendChild(pg);
    sheets.appendChild(sc);
  });
  meas.innerHTML = '';
  let ansPages = 0;
  if (st.withAns) {
    const sc = document.createElement('div');
    sc.className = 'scaler';
    sc.innerHTML = answerDoc();
    sheets.appendChild(sc);
    ansPages = Math.max(1, Math.round(sc.firstElementChild.getBoundingClientRect().height / MM / 297 + 0.3));
  }
  fitScale();
  // 정보 줄
  const c = {상: 0, 중: 0, 하: 0};
  test.items.forEach(q => c[q.diff]++);
  const nv = test.items.filter(q => q.vx).length;
  $('#info').innerHTML = `<b>${esc(st.subj)} ${esc(unitRange(test.units))}</b> · ${test.items.length}문항 (상 ${c.상} · 중 ${c.중} · 하 ${c.하}) · 시험지 ${pages.length}쪽${st.withAns ? ' + 답안' : ''}${nv ? ` · 숫자 바꾼 문항 ${nv}개` : ''}`;
  $('#renum').hidden = !test.items.some(q => (q.orig || q) && window.QBV && window.QBV.has(q.orig || q)) || !st.vary || st.subj !== '수학';
  $('#bar').hidden = false;
  $('#empty').hidden = true;
  const m = $('#msg');
  m.hidden = !test.warn.length;
  m.textContent = test.warn.join(' ');
  test.flash = null;
}

function answerDoc() {
  const its = test.items, sc = scores(its), multi = test.units.length > 1;
  const beh = test.datas[0].beh;
  const behOrder = st.subj === '수학' ? ['이해', '계산', '추론', '문제해결'] : beh;
  const unitOf = q => test.units.find(u => u.key === q.unitKey);
  const long = [];
  const rows = its.map((q, i) => {
    const plain = (q.ans || '').trim();
    const rich = /<img|<svg|class="eq"/.test(q.ansH || '');
    const ansHTML = rich ? q.ansH : esc(plain).replace(/\n/g, ' ');
    const foot = h => long.push(`<tr class="foot"><td colspan="${8 + behOrder.length + (multi ? 1 : 0)}"><div class="fq"><b>${i + 1}.</b><div class="qz" style="--fs:.95">${h}</div></div></td></tr>`);
    let cell;
    if (/(풀이|아래|그림)\s*참조/.test(plain)) {
      if (q.exp && st.withExp && st.subj === '수학') cell = '풀이 참조';
      else if (q.exp) { foot(q.exp); cell = '아래 참조'; }
      else cell = esc(plain);
    } else if (plain.length > 26 || plain.includes('\n')) { foot(ansHTML); cell = '아래 참조'; }
    else cell = rich ? `<span class="qz" style="--fs:.95">${q.ansH}</span>` : esc(plain);
    return `<tr><td>${i + 1}</td>${multi ? `<td>${esc(unitLabel(unitOf(q)))}</td>` : ''}<td class="l">${esc(q.eval)}</td><td class="ans">${cell}</td><td>${sc[i]}</td><td class="l">${esc(q.crit || '')}</td>${behOrder.map(b => `<td>${q.beh.includes(b) ? '○' : ''}</td>`).join('')}<td>${q.diff}</td><td>${esc(q.pages)}</td></tr>`;
  }).join('');
  const cols = `<colgroup><col style="width:7%">${multi ? '<col style="width:7%">' : ''}<col style="width:${multi ? 17 : 20}%"><col style="width:15%"><col style="width:5%"><col style="width:${multi ? 11 : 13}%">${behOrder.map(() => `<col style="width:${(multi ? 22 : 24) / behOrder.length}%">`).join('')}<col style="width:6%"><col style="width:10%"></colgroup>`;
  let html = `<div class="ansdoc"><h3>2학기 단원평가 문항 이원 분류 및 모범 답안</h3><p class="sub">( 5 )학년 ( ${esc(st.subj)} )과 ${esc(unitRange(test.units))}</p>
  <table class="at${its.length > 30 ? ' dense' : ''}">${cols}<thead><tr><th rowspan="2">문항<br>번호</th>${multi ? '<th rowspan="2">단원</th>' : ''}<th rowspan="2">평가 내용</th><th rowspan="2">정답</th><th colspan="2">배점 및 채점 기준</th><th colspan="${behOrder.length}">행동 영역</th><th rowspan="2">난이도</th><th rowspan="2">교과서<br>관련 쪽수</th></tr>
  <tr><th>배점</th><th>채점 기준</th>${behOrder.map(b => `<th>${b}</th>`).join('')}</tr></thead><tbody>${rows}${long.join('')}</tbody></table>`;
  if (st.withExp && st.subj === '수학') {
    const ex = its.map((q, i) => q.exp ? `<div class="ex"><b>${i + 1}.</b><div class="qz" style="--fs:1">${q.exp}</div></div>` : '').join('');
    if (ex) html += `<div class="expl"><h3>5-2&nbsp;&nbsp;&nbsp;${esc(test.units.map(unitTitle).join(', '))}</h3>${ex}</div>`;
  }
  return html + '</div>';
}

function fitScale() {
  const avail = $('#sheets').clientWidth;
  const s = Math.min(1, (avail - 4) / (210 * MM));
  document.querySelectorAll('.scaler').forEach(el => { el.style.zoom = s < 1 ? s : ''; });
}

// ---------- UI ----------
function renderUnits() {
  const list = IDX.filter(u => u.subject === st.subj);
  const sel = st.units[st.subj];
  $('#units').innerHTML = list.map(u => `<label class="unit"><input type="checkbox" value="${u.unit}" ${sel.includes(u.unit) ? 'checked' : ''}><span class="nm">${esc(unitTitle(u))}</span><span class="ct">${u.n}문항<br>상 <i>${u.d.상}</i> · 중 ${u.d.중} · 하 ${u.d.하}</span></label>`).join('');
  $('#sub-k').setAttribute('aria-pressed', st.subj === '국어');
  $('#sub-m').setAttribute('aria-pressed', st.subj === '수학');
  $('#withExp').closest('label').style.display = st.subj === '수학' ? '' : 'none';
  $('#vary').closest('label').style.display = st.subj === '수학' ? '' : 'none';
  updateCount();
}
function updateCount() {
  const man = st.mode === 'manual';
  const r = needOf(), n = sumOf(r);
  if (man) st.n = Math.max(1, n);
  $('#nRange').value = Math.max(1, n); $('#nNum').value = n;
  $('#nRange').disabled = man; $('#nNum').disabled = man;
  $('#r-h').textContent = r.상; $('#r-m').textContent = r.중; $('#r-l').textContent = r.하;
  DIFFS.forEach(d => { const el = document.getElementById('m-' + d); if (document.activeElement !== el) el.value = st.man[d]; });
  $('#ratio').classList.toggle('manual', man);
  $('#mode-a').setAttribute('aria-pressed', !man);
  $('#mode-m').setAttribute('aria-pressed', man);
  const us = IDX.filter(u => u.subject === st.subj && st.units[st.subj].includes(u.unit));
  const tot = us.reduce((s, u) => s + u.n, 0);
  const dc = {상: 0, 중: 0, 하: 0};
  us.forEach(u => DIFFS.forEach(d => dc[d] += u.d[d]));
  $('#unitSum').textContent = us.length ? `${us.length}개 단원 · ${tot}문항에서 출제` : '단원을 골라 주세요';
  $('#toggleAll').textContent = us.length === IDX.filter(u => u.subject === st.subj).length ? '모두 해제' : '전체 선택';
  const short = DIFFS.filter(d => dc[d] < r[d]);
  const note = $('#availNote');
  if (us.length && tot < n) { note.className = 'note warn'; note.textContent = `고른 단원의 문제는 ${tot}개예요. ${tot}문항까지만 낼 수 있어요.`; }
  else if (us.length && short.length) { note.className = 'note warn'; note.textContent = short.map(d => `${d} ${dc[d]}개뿐`).join(', ') + ' — 모자란 만큼 가까운 난이도로 채워요.'; }
  else if (man) { note.className = 'note'; note.textContent = `직접 설정: 모두 ${n}문항 (최대 50문항)`; }
  else { note.className = 'note'; note.textContent = `난이도 비율 상 16% · 중 52% · 하 32% (${n}문항 → ${r.상} · ${r.중} · ${r.하})`; }
  $('#make').disabled = !us.length || !n;
}
function flash(t) { const m = $('#msg'); m.hidden = false; m.textContent = t; }

function bind() {
  $('#sub-k').onclick = () => { st.subj = '국어'; renderUnits(); persist(); };
  $('#sub-m').onclick = () => { st.subj = '수학'; renderUnits(); persist(); };
  $('#units').onchange = () => { st.units[st.subj] = [...document.querySelectorAll('#units input:checked')].map(x => +x.value); updateCount(); persist(); };
  $('#toggleAll').onclick = () => {
    const all = IDX.filter(u => u.subject === st.subj).map(u => u.unit);
    st.units[st.subj] = st.units[st.subj].length === all.length ? [] : all;
    renderUnits(); persist();
  };
  const setN = v => { st.n = Math.max(1, Math.min(50, Math.round(+v || 1))); updateCount(); persist(); };
  $('#nRange').oninput = e => setN(e.target.value);
  $('#mode-a').onclick = () => { st.mode = 'auto'; updateCount(); persist(); };
  $('#mode-m').onclick = () => { if (st.mode !== 'manual') { st.man = ratio(st.n); st.mode = 'manual'; } updateCount(); persist(); };
  const setMan = (d, v) => {
    const others = DIFFS.filter(x => x !== d).reduce((s, x) => s + st.man[x], 0);
    st.man[d] = Math.max(0, Math.min(50 - others, Math.round(+v || 0)));
    updateCount(); persist();
  };
  $('#ratio').onclick = e => { const b = e.target.closest('button[data-d]'); if (b) setMan(b.dataset.d, st.man[b.dataset.d] + +b.dataset.v); };
  DIFFS.forEach(d => { const el = document.getElementById('m-' + d); el.onchange = () => { setMan(d, el.value); el.value = st.man[d]; }; el.onblur = () => updateCount(); });
  $('#nNum').onchange = e => setN(e.target.value);
  $('#fs').value = st.fs;
  $('#withAns').checked = st.withAns; $('#withExp').checked = st.withExp; $('#vary').checked = st.vary;
  const rerender = () => { if (test) render(); };
  $('#fs').onchange = e => { st.fs = e.target.value; rerender(); persist(); };
  $('#withAns').onchange = e => { st.withAns = e.target.checked; rerender(); persist(); };
  $('#withExp').onchange = e => { st.withExp = e.target.checked; rerender(); persist(); };
  // 숫자 바꾸기: 켜면 바꿀 수 있는 문항의 숫자를 새로 뽑고, 끄면 원래 문제로
  const revary = () => { if (test && test.subj === '수학') { test.items = order(varyAll(test.items)); render(); } };
  $('#vary').onchange = e => { st.vary = e.target.checked; persist(); revary(); };
  $('#renum').onclick = revary;
  $('#make').onclick = () => makeTest().catch(err => flash('문제를 불러오지 못했어요: ' + err.message));
  $('#redo').onclick = () => makeTest();
  $('#print').onclick = doPrint;
  $('#hwp').onclick = saveHwp;
  $('#sheets').onclick = e => { const b = e.target.closest('.sw'); if (b) swapQ(+b.dataset.i); };
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(fitScale, 120); });
}

// ---------- 인쇄 / 파일 ----------
function doPrint() {
  let fired = false;
  const on = () => { fired = true; };
  addEventListener('beforeprint', on, {once: true});
  try { window.print(); } catch (e) {}
  setTimeout(() => { removeEventListener('beforeprint', on); if (!fired) printFallback(); }, 800);
}
function printFallback() {
  const d = document.createElement('div');
  d.className = 'dlg';
  d.innerHTML = `<div role="dialog" aria-modal="true" aria-labelledby="dlgT"><h3 id="dlgT">이 창에서는 바로 인쇄가 막혀 있어요</h3><p>시험지를 HTML 파일로 받아서 브라우저로 열면 그 자리에서 인쇄할 수 있어요. 쪽 나눔은 지금 보이는 그대로예요.</p><div class="row"><button type="button" class="btn ghost" data-x>닫기</button><button type="button" class="btn main" style="width:auto" data-s>시험지 파일 받기</button></div></div>`;
  d.onclick = e => { if (e.target === d || e.target.closest('[data-x]')) d.remove(); else if (e.target.closest('[data-s]')) { d.remove(); saveFile(); } };
  document.body.appendChild(d);
  d.querySelector('[data-s]').focus();
}
async function toDataURL(url) {
  const r = await fetch(url);
  const b = await r.blob();
  return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
}
async function buildFile() {
  const clone = $('#sheets').cloneNode(true);
  clone.querySelectorAll('.sw').forEach(b => b.remove());
  clone.querySelectorAll('.scaler').forEach(s => { s.style.zoom = ''; });
  clone.querySelectorAll('.flash').forEach(s => s.classList.remove('flash'));
  const jobs = [];
  clone.querySelectorAll('img').forEach(im => { const src = im.getAttribute('src'); if (src && !src.startsWith('data:')) jobs.push(toDataURL(src).then(u => im.setAttribute('src', u))); });
  clone.querySelectorAll('image').forEach(im => { const src = im.getAttribute('href'); if (src && !src.startsWith('data:')) jobs.push(toDataURL(src).then(u => im.setAttribute('href', u))); });
  await Promise.all(jobs);
  let css = '';
  try { css = await (await fetch('q.css')).text(); } catch (e) {}
  document.querySelectorAll('style').forEach(s => { css += '\n' + s.textContent; });
  const title = `${st.subj} ${unitRange(test.units)} ${test.items.length}문항`;
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Nanum+Gothic:wght@400;700;800&family=Nanum+Myeongjo:wght@400;700;800&display=swap">
<style>${css}
.pbar{position:sticky;top:0;z-index:3;display:flex;justify-content:center;gap:10px;padding:12px;background:rgba(233,231,225,.95)}
@media print{.pbar{display:none}}</style></head><body><div class="pbar"><button class="btn main" style="width:auto" onclick="print()">인쇄하기</button></div><main class="main-area"><div class="sheets">${clone.innerHTML}</div></main></body></html>`;
}
async function saveFile() {
  if (!test) return;
  const btn = document.querySelector('.dlg [data-s]') || $('#hwp');
  btn.disabled = true; const old = btn.textContent; btn.textContent = '만드는 중…';
  try {
    const html = await buildFile();
    const name = `5-2 ${st.subj} ${unitRange(test.units)} ${test.items.length}문항.html`;
    let done = false;
    if (window.claude && typeof window.claude.use === 'function') {
      try {
        const dl = await window.claude.use('downloads');
        if (dl) { await dl.save({filename: name, data: new Blob([html], {type: 'text/html'})}); done = true; }
      } catch (e) { if (e && e.code === 'declined') done = true; }
    }
    if (!done) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([html], {type: 'text/html'}));
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
  } catch (e) { flash('파일을 만들지 못했어요: ' + (e.message || e)); }
  btn.disabled = false; btn.textContent = old;
}

// ---------- 한글 파일 ----------
async function saveHwp() {
  if (!test) return;
  const btn = $('#hwp');
  btn.disabled = true; const old = btn.textContent; btn.textContent = '한글 파일 만드는 중…';
  try {
    const chCols = test.items.map(() => []);
    const mc = test.items.map(() => false);
    document.querySelectorAll('#sheets .qb').forEach(qb => {
      const b = qb.querySelector('.sw');
      if (!b) return;
      const i = +b.dataset.i;
      chCols[i] = [...qb.querySelectorAll('.chs')].map(c => c.classList.contains('c3') ? 3 : c.classList.contains('c2') ? 2 : 1);
      mc[i] = !!qb.querySelector('.ab');
    });
    const T = {
      items: test.items, scores: scores(test.items), units: test.units, subj: st.subj,
      unitLabel: q => unitLabel(test.units.find(u => u.key === q.unitKey)), unitRange: unitRange(test.units),
      beh: test.datas[0].beh, withExp: st.withExp, withAns: st.withAns, fs: +st.fs,
      names: test.units.map(unitTitle), school: SCHOOL, choiceCols: chCols, mc,
      gLong: q => { const h = test.gh && test.gh[q.ck]; return !!h && (h.g >= 110 || h.g + h.q > 200); },
    };
    const xml = await HWP.build(T);
    const data = new TextEncoder().encode(xml);
    const base = `5-2 ${st.subj} ${unitRange(test.units)} ${test.items.length}문항`;
    let done = false;
    if (window.claude && typeof window.claude.use === 'function') {
      try {
        const dl = await window.claude.use('downloads');
        if (dl) { await dl.save({filename: base + '.zip', data: HWP.zip(base + '.hwp', data)}); done = true; }
      } catch (e) { if (e && e.code === 'declined') done = true; }
    }
    if (!done) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], {type: 'application/octet-stream'}));
      a.download = base + '.hwp';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    window.__lastHwp = xml;
  } catch (e) { flash('한글 파일을 만들지 못했어요: ' + (e.message || e)); }
  btn.disabled = false; btn.textContent = old;
}

// ---------- 시작 ----------
fetch('data/index.json').then(r => r.json()).then(idx => {
  IDX = idx;
  const k = idx.filter(u => u.subject === '국어').reduce((s, u) => s + u.n, 0);
  const m = idx.filter(u => u.subject === '수학').reduce((s, u) => s + u.n, 0);
  $('.brand p').textContent = `국어 ${k}문항 · 수학 ${m}문항 (원본 난이도 그대로)`;
  bind();
  renderUnits();
}).catch(() => flash('문제 목록을 불러오지 못했어요. 페이지를 새로 고쳐 주세요.'));
window.__qb = {ratio, scores, get test() { return test; }, st, makeTest};
}
