// 수학 문항 숫자 바꾸기
// 단원별 틀(vary/<단원>.js)이 문항마다 숫자를 새로 뽑는 규칙·정답·풀이를 갖고 있고,
// 이 파일은 그 규칙으로 발문 속 숫자를 차례대로 바꿔 넣고 정답·풀이를 새로 만든다.
(function (G) {
  'use strict';
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const lcm = (a, b) => a / gcd(a, b) * b;

  // ---------- 분수 ----------
  class Fr {
    constructor(n, d = 1) {
      if (!Number.isInteger(n) || !Number.isInteger(d) || d === 0) throw new Error('bad fraction ' + n + '/' + d);
      if (d < 0) { n = -n; d = -d; }
      const g = gcd(n, d) || 1;
      this.n = n / g; this.d = d / g;
    }
    get int() { return this.d === 1; }
    get w() { return Math.floor(this.n / this.d); }      // 자연수 부분
    get r() { return this.n - this.w * this.d; }          // 진분수 부분의 분자
    get v() { return this.n / this.d; }
    get kind() { return this.d === 1 ? 'i' : this.n < this.d ? 'f' : 'm'; }
    add(o) { o = F(o); return new Fr(this.n * o.d + o.n * this.d, this.d * o.d); }
    sub(o) { o = F(o); return new Fr(this.n * o.d - o.n * this.d, this.d * o.d); }
    mul(o) { o = F(o); return new Fr(this.n * o.n, this.d * o.d); }
    div(o) { o = F(o); return new Fr(this.n * o.d, this.d * o.n); }
    cmp(o) { o = F(o); return Math.sign(this.n * o.d - o.n * this.d); }
    eq(o) { return this.cmp(o) === 0; }
    lt(o) { return this.cmp(o) < 0; }
    gt(o) { return this.cmp(o) > 0; }
    toString() { return this.d === 1 ? String(this.n) : this.n + '/' + this.d; }
  }
  const F = (n, d) => n instanceof Fr ? n : new Fr(n, d === undefined ? 1 : d);
  const Mx = (w, a, b) => new Fr(w * b + a, b);               // 대분수 w a/b
  const prod = xs => xs.reduce((a, b) => a.mul(b), F(1));
  // 발문에 쓰는 숫자 묶음: 자연수 [n], 진분수 [분자, 분모], 대분수 [자연수, 분자, 분모]
  const nf = x => { x = F(x); return x.int ? [x.n] : x.n < x.d ? [x.n, x.d] : [x.w, x.r, x.d]; };
  const nfi = x => { x = F(x); return x.int ? [x.n] : [x.n, x.d]; };  // 가분수 그대로
  // ---------- 소수 ----------
  // 분모가 10의 거듭제곱(으로 나타낼 수 있는) 분수 → 소수 문자열 (끝의 0은 지움)
  const places = x => { x = F(x); let d = x.d, p = 0; while (d % 10 === 0 || d % 2 === 0 || d % 5 === 0) { if (d === 1) break; if (d % 10 === 0) d /= 10; else if (d % 2 === 0) d /= 2; else d /= 5; p++; } if (d !== 1) throw new Error('not decimal ' + x); let q = 0; while (!Number.isInteger(x.n * 10 ** q / x.d)) q++; return q; };
  const dc = x => { x = F(x); const p = places(x); if (!p) return String(x.n / x.d); const k = 10 ** p, n = Math.round(x.n * k / x.d), s = String(n).padStart(p + 1, '0'); return s.slice(0, -p) + '.' + s.slice(-p); };
  const Dec = s => { const [a, b = ''] = String(s).split('.'); return new Fr(+(a + b), 10 ** b.length); };   // '2.45' → 245/100
  // 세로셈처럼 자리마다 따로 적힌 수: 8.43 → [8, 4, 3]
  const digits = x => dc(x).replace('.', '').split('').map(Number);

  // ---------- 난수 (시드가 같으면 같은 숫자) ----------
  function RNG(seed) {
    let s = seed >>> 0;
    const f = () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const int = (a, b) => a + Math.floor(f() * (b - a + 1));
    const pick = a => a[Math.floor(f() * a.length)];
    const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    // 분모 목록에서 기약 진분수 하나
    const frac = (dens, lo = 1, hi = null) => {
      const d = pick(dens);
      const cands = [];
      for (let n = lo; n <= (hi == null ? d - 1 : Math.min(hi, d - 1)); n++) if (gcd(n, d) === 1) cands.push(n);
      if (!cands.length) return null;
      return new Fr(pick(cands), d);
    };
    // 대분수 하나 (자연수 부분 wl~wh)
    const mixed = (wl, wh, dens) => { const p = frac(dens); return p ? F(int(wl, wh)).add(p) : null; };
    // 서로 다른 값 k개
    const distinct = (k, gen, tries = 200) => {
      const out = [];
      for (let t = 0; t < tries && out.length < k; t++) { const x = gen(); if (x != null && !out.some(y => F(y).eq(F(x)))) out.push(x); }
      return out.length === k ? out : null;
    };
    // 소수 하나: lo~hi, 소수 p자리 (끝자리는 0이 아님)
    const dec = (lo, hi, p) => { const k = 10 ** p; for (let t = 0; t < 50; t++) { const n = int(Math.ceil(lo * k), Math.floor(hi * k)); if (p && n % 10 === 0) continue; return new Fr(n, k); } return null; };
    return {f, int, pick, shuffle, frac, mixed, distinct, dec, chance: p => f() < p};
  }

  // ---------- 수식 조각 (h: 화면, e: 한글 수식, p: 글자) ----------
  const node = (h, e, p) => ({h, e, p, m: 1});
  const NUM = k => node(String(k), String(k), String(k));
  const FRAC = (a, b) => node(`<span class="fr"><span class="nu">${a}</span><span class="de">${b}</span></span>`, `{${a}} over {${b}}`, `(${a}/${b})`);
  const MIXED = (w, a, b) => node(w + FRAC(a, b).h, `${w} {${a}} over {${b}}`, `${w}(${a}/${b})`);
  const OPS = {'×': ' times ', '÷': ' div ', '+': ' + ', '-': ' - ', '=': ' = ', '<': ' < ', '>': ' > ', '(': ' ( ', ')': ' ) ', ',': ' , ', '→': ' -> '};
  const OPH = {'<': '&lt;', '>': '&gt;', '-': '−'};
  const OP = s => node(`<span class="op">${OPH[s] || s}</span>`, OPS[s] || ` ${s} `, s === '-' ? '-' : s);
  const D = x => { x = F(x); return x.int ? NUM(x.n) : x.n < x.d ? FRAC(x.n, x.d) : MIXED(x.w, x.r, x.d); };  // 보통 꼴
  const I = x => { x = F(x); return x.int ? NUM(x.n) : FRAC(x.n, x.d); };                                      // 가분수 꼴
  const toNode = p => p && p.m ? p : p instanceof Fr ? D(p) : typeof p === 'number' || /^\d+(\.\d+)?$/.test(p) ? NUM(p) : OP(p);
  // 수식 하나: M(2, '×', F(3,4), '=', ...)
  const M = (...parts) => {
    const ns = parts.flat().filter(p => p !== null && p !== undefined && p !== '').map(toNode);
    return node(ns.map(n => n.h).join(''), ns.map(n => n.e).join(' ').replace(/\s+/g, ' ').trim(), ns.map(n => n.p).join(''));
  };
  const join = (xs, op) => xs.flatMap((x, i) => i ? [op, x] : [x]);
  // 분자·분모에 곱셈식이 들어간 분수: FRP([4, 3], [7]) → (4×3)/7
  const FRP = (tops, bots) => {
    const t = [].concat(tops), b = [].concat(bots);
    return node(`<span class="fr"><span class="nu">${t.join('<span class="op">×</span>')}</span><span class="de">${b.join('<span class="op">×</span>')}</span></span>`,
      `{${t.join(' times ')}} over {${b.join(' times ')}}`, `(${t.join('×')}/${b.join('×')})`);
  };
  // 곱셈 풀이: a × b = (가분수) × (가분수) = 결과(가분수) = 결과
  const mulChain = (xs, opts = {}) => {
    xs = xs.map(x => F(x));
    const res = prod(xs);
    const steps = [join(xs.map(x => opts.raw && opts.raw.has(x) ? x : D(x)), '×')];
    if (xs.some(x => x.kind === 'm')) steps.push(join(xs.map(I), '×'));
    if (res.kind === 'm') steps.push([I(res)]);
    steps.push([D(res)]);
    const out = [];
    steps.forEach(s => { const m = M(s); if (!out.length || out[out.length - 1].e !== m.e) out.push(m); });
    return M(join(out, '='));
  };

  // ---------- 화면 줄 ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const lineHTML = (line, center) => `<div class="p"${center ? ' style="text-align:center"' : ''}>` +
    line.map(s => typeof s === 'string' ? esc(s) : `<span class="eq">${s.h}</span>`).join('') + '</div>';
  const linePlain = line => line.map(s => typeof s === 'string' ? s : s.p).join('');

  // ---------- 발문 속 숫자 바꾸기 ----------
  const TOK = /(<[^>]*>|&#?[a-zA-Z0-9]+;)|(\d+(?:\.\d+)?)/g;
  const htmlNums = html => { const out = []; String(html || '').replace(TOK, (m, t, n) => { if (n) out.push(n); return m; }); return out; };
  const subText = (s, nums, st) => s.replace(TOK, (m, t, n) => { if (!n) return m; const v = nums[st.i++]; return v == null ? m : String(v); });
  const subHTML = (html, nums) => subText(html, nums, {i: 0});
  const XTOK = /<SCRIPT>([\s\S]*?)<\/SCRIPT>|<CHAR>([\s\S]*?)<\/CHAR>/g;
  const xmlNums = frags => { const out = []; frags.forEach(f => f.replace(XTOK, (m, a, b) => { (a != null ? a : b).replace(TOK, (mm, t, n) => { if (n) out.push(n); return mm; }); return m; })); return out; };
  const subXML = (frags, nums) => {
    const st = {i: 0};
    return frags.map(f => f.replace(XTOK, (m, a, b) => a != null ? `<SCRIPT>${subText(a, nums, st)}</SCRIPT>` : `<CHAR>${subText(b, nums, st)}</CHAR>`));
  };

  // ---------- 숫자 뒤 조사 맞추기 (15가 → 11이, 3/5을 → 2/5를) ----------
  // 숫자를 읽었을 때 끝소리에 받침이 있는지: 일 삼 육 칠 팔 십 백 천 만은 받침, 이 사 오 구는 없음
  const DJ = [1, 1, 0, 1, 0, 0, 1, 1, 1, 0];   // 영 일 이 삼 사 오 육 칠 팔 구
  const jong = v => {
    const t = String(v);
    if (t.includes('.')) { const d = +t[t.length - 1]; return {j: DJ[d] === 1, l: d === 1 || d === 7 || d === 8}; }   // 소수: 끝 숫자를 하나씩 읽음
    const n = Math.abs(Math.round(+t)), d = n % 10;
    if (d) return {j: DJ[d] === 1, l: d === 1 || d === 7 || d === 8};
    return {j: true, l: false};   // 0(영)·10(십)·100(백)…은 모두 받침이 있다
  };
  const PAIRS = [['이야', '야'], ['이라고', '라고'], ['으로', '로'], ['이', '가'], ['을', '를'], ['은', '는'], ['과', '와']];
  const josa = (p, n) => {
    const {j, l} = jong(n);
    for (const [a, b] of PAIRS) if (p === a || p === b) return a === '으로' ? (j && !l ? a : b) : (j ? a : b);
    return p;
  };
  const PRT = '(이야|이라고|으로|이|가|을|를|은|는|과|와|야|라고|로)(?=[\\s.,!?)<]|$)';
  // 분수는 '○분의 △'로 읽으니 분자가 끝소리
  const lastHTML = inner => { let v = null; inner.replace(/<span class="nu">([^<]*)<\/span><span class="de">[^<]*<\/span>|(\d+(?:\.\d+)?)/g, (m, nu, d) => { const t = nu != null ? nu.match(/\d+(?:\.\d+)?/g) : [d]; if (t) v = t[t.length - 1]; return m; }); return v; };
  const lastScript = sc => { let v = null; sc.replace(/\{([^{}]*)\}\s*(?:over|OVER)\s*\{[^{}]*\}|(\d+(?:\.\d+)?)/g, (m, nu, d) => { const t = nu != null ? nu.match(/\d+(?:\.\d+)?/g) : [d]; if (t) v = t[t.length - 1]; return m; }); return v; };
  function fixHTML(html) {
    // 수식 상자 뒤
    let out = '', i = 0;
    const open = '<span class="eq">';
    while (true) {
      const k = html.indexOf(open, i);
      if (k < 0) { out += html.slice(i); break; }
      let depth = 0, j = k;
      const re = /<span\b|<\/span>/g; re.lastIndex = k;
      let m;
      while ((m = re.exec(html))) { depth += m[0] === '</span>' ? -1 : 1; if (!depth) { j = re.lastIndex; break; } }
      if (depth) { out += html.slice(i); break; }
      const inner = html.slice(k + open.length, j - 7), n = lastHTML(inner);
      out += html.slice(i, j);
      const rest = html.slice(j), pm = rest.match(new RegExp('^(\\s*)' + PRT));
      if (pm && n != null) { out += pm[1] + josa(pm[2], n); i = j + pm[0].length; } else i = j;
    }
    // 글 속 숫자 뒤
    return out.replace(/(<[^>]*>)|([^<]+)/g, (m, tag, text) => tag ? tag : text.replace(new RegExp('(\\d+(?:\\.\\d+)?)(\\s*)' + PRT, 'g'), (mm, d, sp, p) => d + sp + josa(p, d)));
  }
  function fixXML(x) {
    x = x.replace(new RegExp('(<SCRIPT>([^<]*)</SCRIPT></EQUATION>(?:</TEXT><TEXT [^>]*>)?<CHAR>)((?:\\s|<NBSPACE/>|<FWSPACE/>)*)' + PRT, 'g'),
      (m, head, sc, sp, p) => { const n = lastScript(sc); return head + sp + (n == null ? p : josa(p, n)); });
    return x.replace(/<CHAR>([\s\S]*?)<\/CHAR>/g, (m, body) => '<CHAR>' + body.replace(new RegExp('(\\d+(?:\\.\\d+)?)((?:\\s|<NBSPACE/>)*)' + PRT, 'g'), (mm, d, sp, p) => d + sp + josa(p, d)) + '</CHAR>');
  }
  const fixText = t => String(t).replace(new RegExp('(\\d+(?:\\.\\d+)?)(\\s*)' + PRT, 'g'), (m, d, sp, p) => d + sp + josa(p, d));

  // ---------- 객관식 보기 ----------
  // kinds: 보기 칸마다 원래 꼴('i' 자연수, 'f' 진분수, 'm' 대분수). 정답과 꼴이 같은 칸 하나에 정답을 두고,
  // 나머지는 작은 것부터 큰 것 순서가 되게 가까운 수로 채운다.
  function choices(r, ans, kinds, opt = {}) {
    ans = F(ans);
    const dens = opt.dens || [ans.d === 1 ? r.pick([2, 3, 4, 5, 6]) : ans.d];
    const slots = kinds.map((k, i) => k === ans.kind ? i : -1).filter(i => i >= 0 && (opt.slot == null || opt.slot === i));
    if (!slots.length) return null;
    const span = opt.span || Math.max(ans.v * 0.15, 1.5);
    const gen = (kind, lo, hi) => {
      lo = Math.max(lo, 0);
      for (let t = 0; t < 40; t++) {
        let x;
        if (kind === 'i') { const a = Math.ceil(lo + 1e-9), b = Math.floor(hi - 1e-9); if (a > b) return null; x = F(r.int(Math.max(a, 1), b)); if (x.n < 1) continue; }
        else {
          const d = r.pick(dens);
          const nlo = Math.floor(lo * d) + 1, nhi = Math.ceil(hi * d) - 1;
          if (nlo > nhi) continue;
          x = new Fr(r.int(Math.max(nlo, 1), nhi), d);
          if (x.d !== d && !opt.anyDen) continue;
        }
        if (x.kind !== kind || x.n <= 0) continue;
        return x;
      }
      return null;
    };
    for (let t = 0; t < 60; t++) {
      const s = r.pick(slots);
      const vals = kinds.map(() => null); vals[s] = ans;
      let ok = true;
      for (let j = s - 1; j >= 0 && ok; j--) { const x = gen(kinds[j], vals[j + 1].v - span, vals[j + 1].v); if (!x || !x.lt(vals[j + 1])) ok = false; else vals[j] = x; }
      for (let j = s + 1; j < kinds.length && ok; j++) { const x = gen(kinds[j], vals[j - 1].v, vals[j - 1].v + span); if (!x || !x.gt(vals[j - 1])) ok = false; else vals[j] = x; }
      if (ok) return {vals, idx: s};
    }
    return null;
  }
  // 연속한 자연수 보기 (정답 자리는 아무 데나)
  const consec = (r, ans, n = 5, step = 1, lo = 1) => {
    const slots = []; for (let s = 0; s < n; s++) if (ans - s * step >= lo) slots.push(s);
    if (!slots.length) return null;
    const s = r.pick(slots);
    return {vals: Array.from({length: n}, (_, i) => ans + (i - s) * step), idx: s};
  };
  // 값들 중 가장 큰(작은) 것이 하나뿐일 때 그 자리
  const argBest = (vals, big = true) => {
    const vs = vals.map(x => F(x));
    let bi = 0;
    vs.forEach((v, i) => { if (big ? v.gt(vs[bi]) : v.lt(vs[bi])) bi = i; });
    return vs.filter(v => v.eq(vs[bi])).length === 1 ? bi : -1;
  };
  const allDiff = vals => vals.every((v, i) => vals.every((w, j) => i === j || !F(v).eq(F(w))));
  // L < □ < U 인 자연수
  const between = (L, U) => { L = F(L); U = F(U); const out = []; for (let x = Math.max(1, L.w + 1); F(x).lt(U); x++) out.push(x); return out; };
  // 소수 보기 다섯 (작은 것부터, 정답 자리는 아무 데나): 정답과 소수 자릿수가 비슷한 가까운 수
  const dchoices = (r, ans, opt = {}) => {
    ans = F(ans);
    const p = places(ans), n = opt.n || 5;
    const us = (opt.units || (p ? [10 ** -p, 10 ** -(p - 1)] : [1, 2, 5])).map(u => F(Math.round(u * 1000), 1000));
    const cand = new Map();
    for (const u of us) for (let j = 1; j <= (opt.reach || 12); j++) for (const sgn of [-1, 1]) { const v = ans.add(u.mul(sgn * j)); if (v.gt(0) && places(v) <= Math.max(p, opt.maxP || p)) cand.set(v.toString(), v); }
    const all = [...cand.values()];
    for (let t = 0; t < 40; t++) {
      const s = opt.slot != null ? opt.slot : r.int(0, n - 1);
      const lo = r.shuffle(all.filter(v => v.lt(ans))).slice(0, s), hi = r.shuffle(all.filter(v => v.gt(ans))).slice(0, n - 1 - s);
      if (lo.length !== s || hi.length !== n - 1 - s) continue;
      const vals = [...lo.sort((a, b) => a.cmp(b)), ans, ...hi.sort((a, b) => a.cmp(b))];
      return {vals, idx: s, strs: vals.map(dc)};
    }
    return null;
  };
  const CIRC = '①②③④⑤⑥⑦⑧⑨';
  const KOR = '㉠㉡㉢㉣㉤㉥';

  // ---------- 문항 하나 바꾸기 ----------
  const T = {};       // 단원 키 → {문항 번호: 틀}
  const def = (unit, tpls) => { T[unit] = Object.assign(T[unit] || {}, tpls); };
  const has = q => !!(T[q.unitKey] && T[q.unitKey][q.n]);
  function make(q, seed) {
    const tpl = T[q.unitKey] && T[q.unitKey][q.n];
    if (!tpl) return null;
    const orig = htmlNums(q.html);
    // 묶음 지문(표 등)을 함께 바꾸는 틀: 같은 묶음의 문항은 같은 seed → 같은 숫자
    const GT = tpl.G, grp = GT ? (q.grp || (q.cl && q.cl.g)) : null;
    if (GT && !grp) return null;
    const gorig = grp ? htmlNums(grp.head + grp.body) : null;
    for (let k = 0; k < 400; k++) {
      const r = RNG((seed + k * 2654435761) >>> 0);
      let v, nums, ans, ex, gnums = null;
      try {
        v = GT ? GT.g(r) : tpl.g(r);
        if (!v) continue;
        if (GT) {
          gnums = GT.gn(v).map(x => x instanceof Fr ? dc(x) : x);
          if (gnums.length !== gorig.length) continue;
          if (gnums.every((x, i) => x == null || String(x) === gorig[i])) continue;
        }
        nums = tpl.n(v).map(x => x instanceof Fr ? dc(x) : x);   // 소수는 그대로 적기
        if (nums.length !== orig.length) continue;   // 꼴이 원래와 다르게 뽑혔으면 다시
        if (!GT && nums.every((x, i) => x == null || String(x) === orig[i])) continue;    // 원래 문제와 같으면 다시
        ans = tpl.a === 'keep' ? null : tpl.a(v);   // 'keep': 답은 원래대로 (묶음 지문만 바뀌는 문항)
        ex = tpl.x === 'keep' ? 'keep' : tpl.x ? tpl.x(v) : null;
      } catch (e) { if (G.QBV_DEBUG) console.warn(q.unitKey, q.n, e); continue; }
      const ansLine = ans == null ? null : typeof ans === 'string' ? [ans] : ans;
      const exLines = ex === 'keep' ? null : ex ? ex.map(l => typeof l === 'string' ? [l] : l) : null;
      const out = Object.assign({}, q, {
        html: fixHTML(subHTML(q.html, nums)),
        ans: ansLine ? fixText(linePlain(ansLine)) : q.ans,
        ansH: ansLine ? fixHTML(lineHTML(ansLine, true)) : q.ansH,
        exp: ex === 'keep' ? q.exp : exLines ? fixHTML(exLines.map(l => lineHTML(l)).join('')) : '',
        vx: {nums, ans: ansLine, exp: exLines, keepExp: ex === 'keep', gnums},
        _ab: undefined,
      });
      if (GT) { const st = {i: 0}; out.gv = {head: fixHTML(subText(grp.head, gnums, st)), body: fixHTML(subText(grp.body, gnums, st))}; out.vseed = seed; }
      // 분모가 너무 큰 수(5학년 시험에 어색한 수)가 나오면 다시
      const lim = tpl.maxDen || 60;
      if (!GT && [...(out.html + out.ansH + out.exp).matchAll(/class="de">(\d+)</g)].some(m => +m[1] > lim)) continue;
      return out;
    }
    return null;
  }

  const units = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];   // 숫자 바꾸기 틀이 있는 단원
  G.QBV = {units, Fr, F, Mx, gcd, lcm, prod, nf, nfi, places, dc, Dec, digits, dchoices, RNG, NUM, FRAC, FRP, MIXED, OP, D, I, M, join, mulChain, choices, consec, argBest, allDiff, between, CIRC, KOR,
    lineHTML, linePlain, htmlNums, xmlNums, subHTML, subXML, fixHTML, fixXML, fixText, josa, def, has, make, T};
})(typeof window !== 'undefined' ? window : globalThis);
