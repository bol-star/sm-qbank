// 한글(HWPML) 시험지 만들기 — 예시 틀(5-2 수학 1단원 총괄평가 대비)을 그대로 바탕으로 쓴다.
// 틀의 글꼴·테두리·글자 모양·탭·문단 모양·스타일 목록, 머리 상자, 답안 제목, 이원 분류표 칸 모양을 그대로 쓰고
// 원본 문항의 글자는 틀의 본문 글자(바탕 12pt, 장평 95, 자간 -10)로, 문단은 틀의 문제 문단(왼쪽 7mm, 줄 간격 150%)으로 옮긴다.
const HWP = (() => {
  const LANGS = ['Hangul', 'Latin', 'Hanja', 'Japanese', 'Other', 'Symbol', 'User'];
  const TI = '<TYPEINFO ArmStyle="1" Contrast="0" FamilyType="2" Letterform="1" Midline="1" Proportion="0" StrokeVariation="1" Weight="6" XHeight="1"/>';
  const SANS = /고딕|돋움|굴림|헤드라인|Gothic|Dotum|Gulim|Arial|Malgun/i;
  const IND = 3968;            // 문제 문단 왼쪽 여백 7mm (HWPML 문단 여백 단위)
  const W_TEXT = 22677;        // 한 단(87mm)에서 문제 글 폭 80mm (HWPUNIT)
  const W_COL = 24662;         // 한 단 폭 87mm
  const W_SOL = 22395;         // <풀이 과정> 표 폭 (틀과 같음)
  const W_ANS = 51825;         // 이원 분류표 폭 (틀과 같음)
  // 틀의 서식 번호
  const C = {body: 1, num: 8, bold: 9, small: 11, title: 22, th: 23, a: 24, page: 26, expTitle: 31};
  const PSI = {num: 3, ghead: 9, choice: 11, stem: 12, title: 5, p6: 6, th: 35, cell: 36, cellC: 37, exp: 38, expObj: 42, expTitle: 41, solL: 1, solR: 13, solC: 30, foot: 40};
  const X = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const cache = {};
  const loadJ = p => cache[p] || (cache[p] = (typeof window !== 'undefined' && window.QB_FETCH ? window.QB_FETCH(p) : fetch(p).then(r => { if (!r.ok) throw new Error(p); return r.text(); })).then(JSON.parse));

  // ---------- xml 도우미 ----------
  const attr = (xml, n) => { const m = xml.match(new RegExp('\\b' + n + '="([^"]*)"')); return m ? m[1] : null; };
  const setAttr = (xml, n, v) => xml.replace(new RegExp('(\\b' + n + '=")[^"]*(")'), `$1${v}$2`);
  const allLang = (xml, tag, v) => xml.replace(new RegExp('<' + tag + '\\s[^>]*?/>'), `<${tag} ${LANGS.map(l => `${l}="${v}"`).join(' ')}/>`);

  function Reg(tpl, H, fs) {
    const R = {tpl, H, fs, tok: new Map(), imgs: [], imgIdx: new Map(), fontTI: new Map()};
    R.fontNames = tpl.fonts.Hangul.map(f => attr(f, 'Name'));
    R.fontLists = {};
    LANGS.forEach(l => { R.fontLists[l] = tpl.fonts[l].slice(); });
    R.font = name => {
      let i = R.fontNames.indexOf(name);
      if (i < 0) {
        i = R.fontNames.length;
        R.fontNames.push(name);
        const xml = `<FONT Name="${X(name)}" Type="ttf">${R.fontTI.get(name) || TI}</FONT>`;
        LANGS.forEach(l => R.fontLists[l].push(xml));
      }
      return i;
    };
    const list = (arr, base) => {
      const L = {arr: arr.slice(), idx: new Map()};
      L.arr.forEach((x, i) => { if (!L.idx.has(x)) L.idx.set(x, i + base); });
      L.add = x => { if (!L.idx.has(x)) { L.arr.push(x); L.idx.set(x, L.arr.length - 1 + base); } return L.idx.get(x); };
      return L;
    };
    R.bf = list(tpl.bf, 1);
    R.cs = list(tpl.cs, 0);
    R.tab = list(tpl.tab, 0);
    // 풀이·답 아래 참조 문단: 틀의 문단 모양이 가운데 정렬이라 번호 내어쓰기가 어긋난다 → 양쪽 정렬로
    R.ps = list(tpl.ps.map((p, i) => [PSI.exp, PSI.expObj, PSI.foot].includes(i) ? p.replace('Align="Center"', 'Align="Justify"') : p), 0);
    R.img = name => { if (!R.imgIdx.has(name)) { R.imgs.push(name); R.imgIdx.set(name, R.imgs.length); } return R.imgIdx.get(name); };
    // 글자 크기 단계(작게=틀과 같음)
    const sc = (id, h) => R.cs.add(setAttr(tpl.cs[id], 'Height', Math.round(h * fs)));
    R.CS = {body: sc(C.body, 1200), num: sc(C.num, 1200), bold: sc(C.bold, 1200)};
    const keep = id => R.ps.add(setAttr(setAttr(tpl.ps[id], 'KeepWithNext', 'true'), 'KeepLines', 'true')); // 다음 문단과 함께 + 문단 보호(두 단에 걸쳐 쪼개지지 않게)
    R.PS = {num: keep(PSI.num), ghead: keep(PSI.ghead), stem: PSI.stem, stemK: keep(PSI.stem)};
    // 보기 탭: 3칸 → 33mm·59mm, 2칸 → 47mm (틀의 보기 탭 위치)
    const tabs = pos => R.tab.add(`<TABDEF AutoTabLeft="false" AutoTabRight="false">${pos.map(p => `<TABITEM Leader="None" Pos="${p}" Type="Left"/>`).join('')}</TABDEF>`);
    const chTab = {1: 5, 2: tabs([26646]), 3: tabs([18708, 33448])};
    // 번호 + 탭(7mm) + 발문 … 점선 오른쪽 탭 + ( )
    R.numTab = R.tab.add('<TABDEF AutoTabLeft="false" AutoTabRight="false"><TABITEM Leader="None" Pos="3968" Type="Left"/><TABITEM Leader="Dot" Pos="49200" Type="Right"/></TABDEF>');
    R.choicePS = (k, keepNext) => R.ps.add(setAttr(setAttr(setAttr(tpl.ps[PSI.choice], 'TabDef', chTab[k] || 5), 'KeepWithNext', keepNext ? 'true' : 'false'), 'KeepLines', 'true')); // 긴 보기가 단 끝에서 쪼개지지 않게
    return R;
  }

  // ---------- 원본 서식 토큰 ----------
  // 토큰의 열쇠: 'm1'(원래 문제은행) 또는 'm1-b1q'(더한 단원평가 파일) → 단원 json 안의 subs
  const src = (R, key) => { const i = key.indexOf('-'); return i < 0 ? R.H[key] : R.H[key.slice(0, i)].subs[key.slice(i + 1)]; };
  function resolve(R, s) {
    return s.replace(/§([a-z]):([^§]+)§/g, (m, t, rest) => String(tokenId(R, t, rest)));
  }
  function tokenId(R, t, rest) {
    const k = t + ':' + rest;
    if (R.tok.has(k)) return R.tok.get(k);
    const p = rest.split(':');
    let id;
    if (t === 'f') id = R.font(rest);
    else if (t === 'b') id = R.bf.add(resolve(R, src(R, p[0]).bf[p[1]]));
    else if (t === 'i') id = R.img(rest);
    else if (t === 'c') id = csFor(R, p[0], p[1], p[2]);
    else if (t === 'p') id = psFor(R, p[0], p[1], p[2], p[3], p.slice(4));
    R.tok.set(k, id);
    return id;
  }
  const visibleBf = xml => /(LEFT|RIGHT|TOP|BOTTOM)BORDER[^>]*Type="(?!None)/.test(xml) || /FaceColor="(?!4294967295)\d+"/.test(xml);
  const CS_KIDS = ['ITALIC', 'BOLD', 'UNDERLINE', 'STRIKEOUT', 'OUTLINE', 'SHADOW', 'EMBOSS', 'ENGRAVE', 'SUPERSCRIPT', 'SUBSCRIPT'];
  function csFor(R, key, id, ctx) {
    const sx = src(R, key).cs[id];
    if (ctx === 'o') return R.cs.add(resolve(R, sx));
    const rel = +((sx.match(/<RELSIZE Hangul="(\d+)"/) || [0, 100])[1]);
    const h = +attr(sx, 'Height') * rel / 100;
    const base = ctx === 't' ? 1000 : 1200;
    const nh = Math.round((h >= 940 && h <= 1260 ? base : h < 940 ? Math.min(h, base) : h) * R.fs);
    const fname = (sx.match(/<FONTID Hangul="§f:([^§]*)§"/) || [0, '바탕'])[1];
    let xml = setAttr(R.tpl.cs[C.body], 'Height', nh);
    if (SANS.test(fname)) xml = allLang(xml, 'FONTID', R.font('돋움'));
    const tc = attr(sx, 'TextColor');
    if (tc && /^\d+$/.test(tc) && tc !== '0') xml = setAttr(xml, 'TextColor', tc);
    const sh = attr(sx, 'ShadeColor');
    if (sh && /^\d+$/.test(sh) && sh !== '4294967295') xml = setAttr(xml, 'ShadeColor', sh);
    const bft = attr(sx, 'BorderFillId');
    if (bft && bft.startsWith('§')) {
      const b = +resolve(R, bft);
      if (visibleBf(R.bf.arr[b - 1] || '')) xml = setAttr(xml, 'BorderFillId', b);
    }
    const off = sx.match(/<CHAROFFSET\s[^>]*?\/>/);
    if (off) xml = xml.replace(/<CHAROFFSET\s[^>]*?\/>/, off[0]);
    let kids = '';
    for (const tag of CS_KIDS) {
      const m = sx.match(new RegExp('<' + tag + '(\\s[^>]*?)?/>'));
      if (m) kids += m[0];
      else if (tag === 'BOLD' && ctx === 'h') kids += '<BOLD/>';
    }
    xml = xml.replace(/<\/CHARSHAPE>$/, kids + '</CHARSHAPE>');
    return R.cs.add(xml);
  }
  // mode: q(문제 본문) · g(묶음 지문) · 없음(표·글상자 안)
  function psFor(R, key, id, ctx, mode, args) {
    let xml = resolve(R, src(R, key).ps[id]);
    xml = setAttr(xml, 'TabDef', 0); // 원본 파일엔 탭 정의가 없어 기본 탭을 쓴다
    if (ctx === 'o' && !mode) return R.ps.add(xml);
    const pct = attr(xml, 'LineSpacingType') === 'Percent';
    const ls = +attr(xml, 'LineSpacing');
    xml = setAttr(xml, 'SnapToGrid', 'false');
    if (!mode) {
      if (pct && ls >= 110 && ls <= 220) xml = setAttr(xml, 'LineSpacing', ctx === 't' ? 130 : 150);
      return R.ps.add(xml);
    }
    const L = +attr(xml, 'Left'), I = +attr(xml, 'Indent');
    let nl, ni = I;
    const keepNext = args[2] === '1';
    if (mode === 'q') {
      const base = +args[0], stem = args[1], tabs = args[3] === '1';
      if (stem === '2') { nl = 0; ni = -IND; } else if (stem === '1') { nl = IND; ni = 0; } else nl = Math.max(0, IND + (L - base));
      xml = setAttr(xml, 'TabDef', stem === '2' ? R.numTab : tabs ? 0 : 2);
    } else {
      nl = Math.max(0, L - (+args[0]));
      if (args[3] === '1') xml = setAttr(xml, 'TabDef', 0);
    }
    xml = setAttr(setAttr(xml, 'Left', nl), 'Indent', ni);
    xml = setAttr(xml, 'KeepWithNext', keepNext ? 'true' : 'false');
    xml = setAttr(xml, 'KeepLines', 'true');   // 문단 보호: 한 문단이 두 단에 걸쳐 쪼개지지 않게
    if (pct && ls >= 110 && ls <= 220) xml = setAttr(xml, 'LineSpacing', 150);
    const al = attr(xml, 'Align');
    xml = setAttr(xml, 'BreakNonLatinWord', al === 'Justify' || al === 'Left' ? 'true' : 'false');
    xml = setAttr(xml, 'BreakLatinWord', 'KeepWord');
    xml = setAttr(xml, 'AutoSpaceEAsianEng', 'false');
    xml = setAttr(xml, 'AutoSpaceEAsianNum', 'false');
    xml = setAttr(xml, 'FontLineHeight', 'false');
    return R.ps.add(xml);
  }

  // ---------- 조각 ----------
  const hasText = x => { for (const m of x.matchAll(/<CHAR>([\s\S]*?)<\/CHAR>/g)) if (m[1].replace(/<[^>]*>/g, '').trim()) return true; return false; };
  const hasObj = x => /<(TABLE|PICTURE|CONTAINER|RECTANGLE|EQUATION|ELLIPSE|LINE|ARC|POLYGON|CURVE|TEXTART|SOLAREA)[\s>/]/.test(x);
  const hasContent = x => hasText(x) || hasObj(x);
  const P0 = (ps, cs, style = 0) => `<P ParaShape="${ps}" Style="${style}"><TEXT CharShape="${cs}"/></P>`;
  const PT = (ps, cs, text, style = 0, extra = '') => `<P${extra} ParaShape="${ps}" Style="${style}"><TEXT CharShape="${cs}"><CHAR>${X(text)}</CHAR></TEXT></P>`;
  // 맨 앞 문단 모양 토큰에 모드 붙이기 + 스타일 바꾸기
  function retag(f, suffix, style) {
    let x = f.replace(/^<P([^>]*?) ParaShape="§p:([^§]+)§"/, (m, pre, tok) => `<P${pre} ParaShape="§p:${tok}:${suffix}§"`);
    x = x.replace(/^<P([^>]*)>/, (m, at) => `<P${at.replace(/\s(Style|ColumnBreak|PageBreak)="[^"]*"/g, '')} Style="${style}">`);
    return x;
  }
  function setPS(f, ps, style) {
    return f.replace(/^<P([^>]*)>/, (m, at) => `<P${at.replace(/\s(ParaShape|Style|ColumnBreak|PageBreak)="[^"]*"/g, '')} ParaShape="${ps}" Style="${style}">`);
  }
  function srcLeftBase(R, f) {
    const m = f.match(/^<P[^>]*? ParaShape="§p:([^:§]+):(\d+)/);
    if (!m) return 0;
    const ps = src(R, m[1]).ps[m[2]];
    return +attr(ps, 'Left') + Math.max(0, -attr(ps, 'Indent'));
  }
  // 단 폭을 살짝 넘는 표 줄이기
  function fitTables(x, avail) {
    return x.replace(/<TABLE\b[\s\S]*?<\/TABLE>/g, t => {
      const m = t.match(/<SIZE\s[^>]*?Width="(\d+)"/);
      if (!m || +m[1] <= avail || +m[1] > avail * 1.06 || t.indexOf('<TABLE', 1) > 0) return t;
      const r = avail / +m[1];
      return t.replace(/(<SIZE\s[^>]*?Width=")(\d+)"/, (a, p, w) => `${p}${Math.floor(w * r)}"`)
        .replace(/(<CELL\s[^>]*?Width=")(\d+)"/g, (a, p, w) => `${p}${Math.floor(w * r)}"`);
    });
  }

  // 글자처럼 취급하지 않는(본문 옆에 떠 있는) 그림·표가 단 오른쪽 밖으로 나가면 안쪽으로 당긴다 (원본은 단이 더 넓었다)
  function fitFloats(x) {
    return x.replace(/(<SIZE\s[^>]*?Width=")(\d+)("[^>]*\/>\s*<POSITION\s)([^>]*?)(\/>)/g, (m, a, w, b, pos, e) => {
      if (!/TreatAsChar="false"/.test(pos) || !/HorzRelTo="Column"/.test(pos) || !/HorzAlign="Left"/.test(pos)) return m;
      const om = pos.match(/HorzOffset="(\d+)"/);
      if (!om || +om[1] + +w <= W_COL) return m;
      return a + w + b + pos.replace(/HorzOffset="\d+"/, `HorzOffset="${Math.max(0, W_COL - +w)}"`) + e;
    });
  }

  // 글자 크기 단계에 맞춰 수식 크기도 키우기 (한글이 열 때 수식을 다시 그린다)
  const eqScale = (R, x) => R.fs === 1 ? x : x.replace(/(<EQUATION\b[^>]*?BaseUnit=")(\d+)"/g, (m, p, b) => `${p}${Math.round(b * R.fs)}"`);

  // ---------- 표 ----------
  let iid = 1900000000;
  function cellXML({c, r, cs = 1, rs = 1, w, h, bf, m, va = 'Center', body, head}) {
    const mm = m || [141, 141, 141, 141];
    return `<CELL BorderFill="${bf}" ColAddr="${c}" ColSpan="${cs}" Dirty="false" Editable="false" HasMargin="${m ? 'true' : 'false'}" Header="${head ? 'true' : 'false'}" Height="${h}" Protect="false" RowAddr="${r}" RowSpan="${rs}" Width="${w}"><CELLMARGIN Bottom="${mm[2]}" Left="${mm[3]}" Right="${mm[1]}" Top="${mm[0]}"/><PARALIST LineWrap="Break" LinkListID="0" LinkListIDNext="0" TextDirection="0" VertAlign="${va}">${body}</PARALIST></CELL>`;
  }
  function tableXML({bf, cols, rows, H, inMargin = [141, 141, 141, 141], z = 0, flow = false}) {
    const W = cols.reduce((a, b) => a + b, 0);
    const im = inMargin;
    // flow: 글자처럼 취급하지 않고 본문 위아래로 배치 → 쪽이 넘어가면 표가 나뉜다(제목 줄 반복)
    const pos = flow
      ? `<SHAPEOBJECT InstId="${iid++}" Lock="false" NumberingType="Table" TextWrap="TopAndBottom" ZOrder="${z}"><SIZE Height="${H}" HeightRelTo="Absolute" Protect="false" Width="${W}" WidthRelTo="Absolute"/><POSITION AffectLSpacing="false" AllowOverlap="false" FlowWithText="true" HoldAnchorAndSO="false" HorzAlign="Center" HorzOffset="0" HorzRelTo="Column" TreatAsChar="false" VertAlign="Top" VertOffset="0" VertRelTo="Para"/>`
      : `<SHAPEOBJECT InstId="${iid++}" Lock="false" NumberingType="Table" ZOrder="${z}"><SIZE Height="${H}" HeightRelTo="Absolute" Protect="false" Width="${W}" WidthRelTo="Absolute"/><POSITION AffectLSpacing="false" AllowOverlap="false" FlowWithText="true" HoldAnchorAndSO="false" HorzAlign="Left" HorzOffset="0" HorzRelTo="Para" TreatAsChar="true" VertAlign="Top" VertOffset="0" VertRelTo="Para"/>`;
    return `<TABLE BorderFill="${bf}" CellSpacing="0" ColCount="${cols.length}" PageBreak="Cell" RepeatHeader="true" RowCount="${rows.length}">${pos}<OUTSIDEMARGIN Bottom="0" Left="0" Right="0" Top="0"/></SHAPEOBJECT><INSIDEMARGIN Bottom="${im[2]}" Left="${im[3]}" Right="${im[1]}" Top="${im[0]}"/>${rows.map(r => `<ROW>${r.join('')}</ROW>`).join('')}</TABLE>`;
  }

  // <풀이 과정> / <답> 칸 (틀의 11번·17번 표와 같은 모양)
  function solTable(R, n, unit) {
    const c0 = 6798, comma = 1232;
    const uw = unit ? Math.max(2083, 900 + 650 * [...unit].length) : 0;
    let aw = n === 1 ? 7841 : n === 2 ? 5478 : 4300;
    let lab = W_SOL - aw * n - comma * (n - 1) - uw;
    if (lab < c0 + 500) { aw = Math.floor((W_SOL - c0 - 500 - comma * (n - 1) - uw) / n); lab = W_SOL - aw * n - comma * (n - 1) - uw; }
    const cols = [c0, lab - c0];
    for (let i = 0; i < n; i++) { cols.push(aw); if (i < n - 1) cols.push(comma); }
    if (uw) cols.push(uw);
    const nc = cols.length;
    const cs = R.CS.body;
    const p = (ps, t) => t ? PT(ps, cs, t, 12) : P0(ps, cs, 12);
    const H = 2267;
    const r0 = [cellXML({c: 0, r: 0, cs: nc, w: W_SOL, h: H, bf: 3, va: 'Bottom', body: p(PSI.solL, '<풀이 과정>')})];
    const r1 = [cellXML({c: 0, r: 1, w: c0, h: H, bf: 3, va: 'Bottom', body: p(PSI.solR)}), cellXML({c: 1, r: 1, cs: nc - 1, w: W_SOL - c0, h: H, bf: 7, va: 'Bottom', body: p(PSI.solR)})];
    const r2 = [cellXML({c: 0, r: 2, cs: 2, w: lab, h: H, bf: 3, va: 'Bottom', body: p(PSI.solR, '<답>')})];
    let ci = 2;
    for (let i = 0; i < n; i++) {
      r2.push(cellXML({c: ci++, r: 2, w: aw, h: H, bf: 8, va: 'Bottom', body: p(PSI.solR)}));
      if (i < n - 1) r2.push(cellXML({c: ci++, r: 2, w: comma, h: H, bf: 3, va: 'Bottom', body: p(PSI.solC, ',')}));
    }
    if (uw) r2.push(cellXML({c: ci++, r: 2, w: uw, h: H, bf: 3, va: 'Bottom', body: p(PSI.solR, unit)}));
    return tableXML({bf: 4, cols, rows: [r0, r1, r2], H: H * 3});
  }
  const unq = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const solFix = (R, x) => x.replace(/<SOLAREA N="(\d)" U="([^"]*)"\/>/g, (m, n, u) => solTable(R, +n, unq(u)));

  // 보기 ①~⑤: 틀처럼 탭으로 줄 맞춤 (3칸·2칸·1칸)
  function choicesXML(R, inner, k, lastKeep) {
    const chs = [...inner.matchAll(/<CH>([\s\S]*?)<\/CH>/g)].map(m => m[1]);
    const out = [];
    const tab = `<TEXT CharShape="${R.CS.body}"><CHAR><TAB/></CHAR></TEXT>`;
    for (let i = 0; i < chs.length; i += k) {
      const row = chs.slice(i, i + k);
      const last = i + k >= chs.length;
      out.push(eqScale(R, `<P ParaShape="${R.choicePS(k, last ? lastKeep : true)}" Style="5">${row.join(tab)}</P>`));
    }
    return out.join('');
  }

  // ---------- 줄 끝 남은 폭 어림 (객관식 괄호를 같은 줄에 둘지 정하기) ----------
  // 바탕 장평 95·자간 -10: 한글 ≈ 0.85em, 숫자·영문 ≈ 0.55em, 빈칸 ≈ 0.46em (예시 틀의 줄 나눔으로 맞춘 값)
  const FULL = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF\u4E00-\u9FFF\u3000-\u303F\u2460-\u24FF\u25A0-\u27BF\u2190-\u21FF\u2200-\u22FF\uFF00-\uFFEF\u3200-\u32FF]/;
  // 수식 폭 어림: 분수는 분자·분모 중 긴 쪽, 연산 기호는 넓게
  function eqWidth(script, bu) {
    let s = script.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    s = s.replace(/\b(TIMES|times)\b/g, '×').replace(/\b(DIV|div)\b/g, '÷').replace(/\b(LEFT|RIGHT|left|right|rm|it|bold|BOLD|RM|IT)\b/g, '').replace(/\b(cdot|CDOT|cdots|CDOTS)\b/g, '·');
    const vis = t => t.replace(/[{}]/g, '').replace(/[\s~`]+/g, ' ').trim();
    let guard = 0;
    while (/\{[^{}]*\}\s*(over|OVER)\s*\{[^{}]*\}/.test(s) && guard++ < 20) {
      s = s.replace(/\{([^{}]*)\}\s*(?:over|OVER)\s*\{([^{}]*)\}/, (m, a, b) => '#'.repeat(Math.max(vis(a).length, vis(b).length)) + '%');
    }
    s = s.replace(/[{}]/g, '');
    let w = 0;
    for (const ch of s) {
      if (ch === '%') w += 0.6;
      else if (/[\s~`]/.test(ch)) w += 0.25;
      else if (/[×÷+\-−=<>≤≥]/.test(ch)) w += 1.0;
      else if (FULL.test(ch)) w += 1.0;
      else w += 0.55;
    }
    return w * bu;
  }
  // ---------- 숫자를 바꾼 문항 (vary.js) ----------
  const QV = () => (typeof window !== 'undefined' ? window : globalThis).QBV;
  const eqXML = (sc, bu = 1000) => {
    const frac = /\bover\b/i.test(sc);
    return `<EQUATION BaseLine="${frac ? 66 : 85}" BaseUnit="${bu}" LineMode="false" TextColor="0" Version="Equation Version 60"><SHAPEOBJECT InstId="${iid++}" Lock="false" NumberingType="Equation" ZOrder="0"><SIZE Height="${Math.round(bu * (frac ? 2.25 : 1.1))}" HeightRelTo="Absolute" Protect="false" Width="${Math.round(eqWidth(X(sc), bu) + bu * 0.2)}" WidthRelTo="Absolute"/><POSITION AffectLSpacing="false" AllowOverlap="false" FlowWithText="true" HoldAnchorAndSO="false" HorzAlign="Left" HorzOffset="0" HorzRelTo="Para" TreatAsChar="true" VertAlign="Top" VertOffset="0" VertRelTo="Para"/><OUTSIDEMARGIN Bottom="0" Left="56" Right="56" Top="0"/></SHAPEOBJECT><SCRIPT>${X(sc)}</SCRIPT></EQUATION>`;
  };
  // 줄 하나(글자·수식 조각) → 문단
  const lineXML = (line, ps, cs) => QV().fixXML(`<P ParaShape="${ps}" Style="0"><TEXT CharShape="${cs}">` +
    line.map(s => typeof s === 'string' ? (s ? `<CHAR>${X(s)}</CHAR>` : '') : eqXML(s.e)).join('') + '</TEXT></P>');
  const qFr = (R, q) => {
    const f = R.H[q.unitKey].q[String(q.n)] || [];
    return q.vx ? QV().subXML(f, q.vx.nums).map(x => QV().fixXML(x)) : f;
  };
  const ansFr = (R, q) => q.vx && q.vx.ans ? [lineXML(q.vx.ans, PSI.cell, C.a)] : R.H[q.unitKey].ans[String(q.n)];
  // 원본 풀이 조각은 원래 시험지의 문항 번호('17. ')로 시작하는 것이 많다 → 새 번호와 겹치지 않게 지운다
  const dropNum = frs => { let done = false; return (frs || []).map(f => {
    if (done || !f.startsWith('<P')) return f;
    const re = /<CHAR>([^<]*)/g; let m;
    while ((m = re.exec(f))) if (/\S/.test(m[1])) { done = true; return f.slice(0, m.index) + '<CHAR>' + m[1].replace(/^\s*\d{1,3}\s*\.\s+/, '') + f.slice(m.index + m[0].length); }
    return f;
  }); };
  const expFr = (R, q) => q.vx && !q.vx.keepExp ? (q.vx.exp || []).map(l => lineXML(l, PSI.exp, C.a)) : dropNum(R.H[q.unitKey].exp[String(q.n)]);

  function lastLineRemain(R, p, dbg, k = 1) {
    const LW = W_TEXT;
    const units = []; // [width, kind] kind: s(빈칸) b(끊을 수 있음) w(낱말 조각)
    for (const t of p.matchAll(/<TEXT CharShape="([^"]+)"(?:\/>|>([\s\S]*?)<\/TEXT>)/g)) {
      const id = +resolve(R, t[1]);
      const h = +(attr(R.cs.arr[id] || '', 'Height') || 1200);
      let body = t[2] || '';
      while (body) {
        if (body.startsWith('<CHAR/>')) { body = body.slice(7); continue; }
        if (body.startsWith('<CHAR>')) {
          const e = body.indexOf('</CHAR>');
          const inner = body.slice(6, e < 0 ? body.length : e);
          body = e < 0 ? '' : body.slice(e + 7);
          const parts = inner.split(/(<[A-Z]+\/>)/);
          for (const part of parts) {
            if (!part) continue;
            if (part === '<LINEBREAK/>') { units.push([0, 'n']); continue; }
            if (part === '<TAB/>') { units.push([h, 'b']); continue; }
            if (part === '<NBSPACE/>' || part === '<FWSPACE/>') { units.push([h * (part === '<FWSPACE/>' ? 0.55 : 0.46), 'w']); continue; }
            if (part.startsWith('<')) continue;
            const txt = part.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
            for (const ch of txt) {
              if (ch === ' ') units.push([h * 0.46, 's']);
              else if (FULL.test(ch)) units.push([h * 0.85, 'b']);
              else units.push([h * (/[A-Z]/.test(ch) ? 0.65 : /[.,:;'!|()\[\]]/.test(ch) ? 0.36 : 0.55), 'w']);
            }
          }
          continue;
        }
        const m = body.match(/^<([A-Z]+)[\s>/]/);
        if (!m) { body = body.slice(1); continue; }
        const tag = m[1];
        let depth = 0, i = 0, end = body.length;
        const re = new RegExp('<(/?)' + tag + '(?=[\\s>/])[^>]*?(/?)>', 'g');
        let mm;
        while ((mm = re.exec(body))) {
          if (mm[1]) depth--; else if (!mm[2]) depth++;
          if (depth <= 0) { end = re.lastIndex; break; }
        }
        const obj = body.slice(0, end);
        body = body.slice(end);
        let w = +((obj.match(/<SIZE\s[^>]*?Width="(\d+)"/) || [0, 0])[1]);
        if (tag === 'EQUATION') {
          const sc = (obj.match(/<SCRIPT>([\s\S]*?)<\/SCRIPT>/) || [0, ''])[1];
          w = Math.max(w, eqWidth(sc, +(attr(obj, 'BaseUnit') || 1000)));
        }
        const om = obj.match(/<OUTSIDEMARGIN\s[^>]*?>/);
        const ow = om ? (+attr(om[0], 'Left') || 0) + (+attr(om[0], 'Right') || 0) : 0;
        units.push([w + ow, 'b']);
      }
    }
    let x = 0, word = 0;
    const put = w => { if (x + w > LW && x > 0) { if (dbg) dbg.push(x); x = w; } else x += w; };
    for (const [w0, kind] of units) {
      const w = w0 * k;
      if (kind === 'n') { word = 0; x = 0; continue; }
      if (kind === 'w') { word += w; continue; }
      if (word) { put(word); word = 0; }
      if (kind === 's') { if (x > 0) { if (x + w > LW) x = 0; else x += w; } }
      else put(w);
    }
    if (word) put(word);
    return LW - x;
  }

  // ---------- 문항 ----------
  // 발문 끝의 '탭 + 답 괄호'(원본이 탭으로 괄호를 밀어 둔 것)를 떼어 낸다 → 번호를 발문 첫 줄에 붙이고 괄호는 점선 탭으로 다시 단다
  function stripTail(x) {
    let br = false;
    for (let k = 0; k < 12; k++) {
      const b = x;
      x = x.replace(/<TEXT CharShape="[^"]*">(?:<CHAR\/>|<CHAR>(?:\s|<NBSPACE\/>)*<\/CHAR>)<\/TEXT>(<\/P>)$/, '$1');
      x = x.replace(/\((?:\s|<NBSPACE\/>|&#160;)*\)((?:\s|<NBSPACE\/>)*<\/CHAR><\/TEXT><\/P>)$/, (m, t) => { br = true; return t; });
      x = x.replace(/(?:<TAB\/>|<LINEBREAK\/>|<NBSPACE\/>|\s)+(<\/CHAR><\/TEXT><\/P>)$/, '$1');
      if (x === b) break;
    }
    return {x, br};
  }
  const BRACKET = '(' + '<NBSPACE/>'.repeat(8) + ')'; // 묶음 빈칸: 괄호가 줄 끝에서 쪼개지지 않게
  function questionXML(R, q, num, chCols, mc, gapN) {
    const frags = qFr(R, q).slice();
    const out = [];
    const firstP = frags.find(f => f.startsWith('<P'));
    const base = firstP ? srcLeftBase(R, firstP) : 0;
    const stemI = frags.findIndex(f => f.startsWith('<P') && hasContent(f));
    let tailBr = false;
    if (stemI >= 0 && /<TAB\/>/.test(frags[stemI])) {
      const c = stripTail(frags[stemI]);
      if (!/<TAB\/>/.test(c.x) && hasText(c.x)) { frags[stemI] = c.x; tailBr = c.br; }
    }
    // 번호는 발문 첫 줄 앞에 (내어쓰기 7mm + 탭) — 수식 등으로 첫 줄이 높아도 같은 줄에 맞는다
    const inlineNum = stemI >= 0 && !/<TAB\/>/.test(frags[stemI]) && !(/<SOLAREA/.test(frags[stemI]) && !hasText(frags[stemI]));
    if (!inlineNum) out.push(`<P ParaShape="${R.PS.num}" Style="3"><TEXT CharShape="${R.CS.num}"><CHAR>${num}<NBSPACE/><NBSPACE/></CHAR></TEXT></P>`);
    let bracketI = -1;
    if (tailBr) bracketI = stemI;
    else if (mc) bracketI = frags.findIndex(f => f.startsWith('<P') && hasText(f) && !/<SOLAREA/.test(f));
    let ci = 0;
    frags.forEach((f, i) => {
      const keep = i < frags.length - 1;
      if (f.startsWith('<CHOICES>')) {
        out.push(choicesXML(R, f, chCols[ci++] || 1, keep));
        return;
      }
      let x;
      if (/<SOLAREA/.test(f) && !hasText(f)) x = setPS(f, keep ? R.PS.stemK : R.PS.stem, 4);
      else {
        const tabs = /<TAB\/>/.test(f);
        const stemMode = i === stemI ? (inlineNum ? 2 : 1) : 0;
        x = retag(f, `q:${base}:${stemMode}:${keep || i === bracketI ? 1 : 0}:${tabs ? 1 : 0}`, 4);
        if (i === bracketI) {
          // 줄 끝에 괄호가 들어갈 자리가 넉넉하면 같은 줄(점선 탭), 아니면 다음 줄에 점선 + 괄호
          const fits = !tabs && [0.95, 0.975, 1, 1.025].every(k => lastLineRemain(R, x, null, k) >= 7600 * R.fs); // 글자 폭 어림이 조금 틀려도 안전하게
          if (fits) x = x.replace(/<\/P>$/, `<TEXT CharShape="${R.CS.body}"><CHAR><TAB/>${BRACKET}</CHAR></TEXT></P>`);
          else x += `<P ParaShape="${keep ? R.PS.stemK : R.PS.stem}" Style="4"><TEXT CharShape="${R.CS.body}"><CHAR><TAB/>${BRACKET}</CHAR></TEXT></P>`;
        }
        if (stemMode === 2) x = x.replace(/^(<P [^>]*>)/, `$1<TEXT CharShape="${R.CS.num}"><CHAR>${num}<TAB/></CHAR></TEXT>`);
      }
      // 원본의 답 괄호 '(      )'가 줄 끝에서 쪼개지지 않게 묶음 빈칸으로
      x = x.replace(/\(( {2,})\)/g, (m, sp) => '(' + '<NBSPACE/>'.repeat(Math.min(sp.length, 24)) + ')');
      out.push(eqScale(R, fitFloats(fitTables(solFix(R, x), W_TEXT))));
    });
    for (let g = 0; g < gapN; g++) out.push(P0(R.PS.stem, R.CS.body, 4));
    return out.join('');
  }

  function groupXML(R, unitKey, gid, range, q, long) {
    let g = R.H[unitKey].g[gid];
    if (q && q.vx && q.vx.gnums) {   // 숫자를 바꾼 묶음 지문
      const fr = QV().subXML([g.head, ...g.body], q.vx.gnums).map(f => QV().fixXML(f));
      g = {head: fr[0], body: fr.slice(1)};
    }
    let head = setPS(g.head, R.PS.ghead, 2).replace(/(§c:[^§]+):b§/g, '$1:h§');
    if (range) head = head.replace(/<\/P>$/, `<TEXT CharShape="${R.CS.bold}"><CHAR>${X(range)}</CHAR></TEXT></P>`);
    head = eqScale(R, head);
    const firstP = g.body.find(f => f.startsWith('<P'));
    const base = firstP ? Math.min(0, srcLeftBase(R, firstP)) : 0;
    const lastP = g.body.map((f, i) => f.startsWith('<P') || f.startsWith('<CHOICES>') ? i : -1).filter(i => i >= 0).pop();
    const body = g.body.map((f, i) => {
      const kn = !long || i === lastP ? 1 : 0;
      if (f.startsWith('<CHOICES>')) return choicesXML(R, f, 1, !!kn);
      return eqScale(R, fitFloats(fitTables(solFix(R, retag(f, `g:${base}:0:${kn}:${/<TAB\/>/.test(f) ? 1 : 0}`, 0)), W_COL)));
    }).join('');
    return head + body;
  }

  // ---------- 머리 상자 ----------
  function headerXML(R, subj, names) {
    const n = names.length;
    const sz = n === 1 ? 2000 : n === 2 ? 1500 : n === 3 ? 1250 : 1050;
    const tcs = R.cs.add(setAttr(R.tpl.cs[C.title], 'Height', sz));
    const lines = [];
    if (n <= 3) names.forEach(t => lines.push(t));
    else for (let i = 0; i < n; i += 2) lines.push(names.slice(i, i + 2).join('   '));
    const title = lines.map(t => PT(PSI.title, tcs, t, 1)).join('');
    return R.tpl.p0.replace('{{SUBJ}}', X(subj)).replace('{{TITLE}}', title);
  }

  // ---------- 이원 분류표 ----------
  const pad2 = n => (n < 10 ? ' ' : '') + n;
  function answerXML(R, T) {
    const {items, scores, units, subj, unitLabel, unitRange, beh, withExp} = T;
    const multi = units.length > 1;
    const behOrder = subj === '수학' ? ['이해', '계산', '추론', '문제해결'] : beh;
    const nb = behOrder.length;
    const bw = [];
    for (let i = 0; i < nb; i++) bw.push(Math.floor(8727 / nb) + (i < 8727 % nb ? 1 : 0));
    const cols = [2158, ...(multi ? [4300] : []), multi ? 9438 : 13738, 9539, 2800, 6185, ...bw, 3089, 5589];
    const nc = cols.length;
    const iEval = multi ? 2 : 1;
    const th = (t, o) => cellXML(Object.assign({body: t.split('\n').map(s => PT(PSI.th, C.th, s, 14)).join(''), head: true}, o));
    // 머리 두 줄 (틀과 같은 테두리: 위 0.4mm, 아래 이중선)
    const h0 = [], h1 = [];
    let c = 0;
    const span2 = (t, w, bf) => { h0.push(th(t, {c, r: 0, rs: 2, w, h: 3614, bf})); c++; };
    span2('문항번호', cols[0], 20);
    if (multi) span2('단원', cols[1], 21);
    span2('평가 내용', cols[iEval], 21);
    span2('정답', cols[iEval + 1], 21);
    h0.push(th('배점 및 채점 기준', {c, r: 0, cs: 2, w: cols[c] + cols[c + 1], h: 1208, bf: 22}));
    h1.push(th('배점', {c, r: 1, w: cols[c], h: 2406, bf: 24}));
    h1.push(th('채점 기준', {c: c + 1, r: 1, w: cols[c + 1], h: 2406, bf: 24}));
    c += 2;
    h0.push(th('행동 영역', {c, r: 0, cs: nb, w: bw.reduce((a, b) => a + b, 0), h: 1208, bf: 22}));
    behOrder.forEach((b, i) => h1.push(th(b, {c: c + i, r: 1, w: bw[i], h: 2406, bf: 24})));
    c += nb;
    span2('난이도', cols[c], 21);
    span2('교과서관련\n쪽수', cols[c], 23);
    const rows = [h0, h1];

    const foot = [];
    const footFr = (frags, num) => {
      const list = frags.map(f => f.startsWith('<P') ? setPS(f, hasObj(f) ? PSI.expObj : PSI.exp, 0) : f);
      const i = list.findIndex(hasContent);
      if (i < 0) return PT(PSI.exp, C.a, `${pad2(num)}.`);
      list[i] = list[i].replace(/^(<P [^>]*>)/, `$1<TEXT CharShape="${C.a}"><CHAR>${pad2(num)}. </CHAR></TEXT>`);
      return list.join('');
    };
    const nItems = items.length;
    const data = [];
    items.forEach((q, i) => {
      const H = R.H[q.unitKey];
      const plain = (q.ans || '').trim();
      const rich = /<img|<svg|class="eq"/.test(q.ansH || '');
      let ans;
      const txt = t => PT(PSI.cell, C.a, t);
      if (/(풀이|아래|그림)\s*참조/.test(plain)) {
        if (q.exp && withExp && subj === '수학') ans = txt('풀이 참조');
        else if (q.exp && expFr(R, q)) { foot.push(footFr(expFr(R, q), i + 1)); ans = txt('아래 참조'); }
        else ans = txt(plain);
      } else if (plain.length > 26 || plain.includes('\n')) {
        foot.push(rich && ansFr(R, q) ? footFr(ansFr(R, q), i + 1) : PT(PSI.exp, C.a, `${pad2(i + 1)}. ${plain.replace(/\n/g, ' ')}`));
        ans = txt('아래 참조');
      } else if (rich && ansFr(R, q)) ans = ansFr(R, q).map(f => f.startsWith('<P') ? setPS(f, PSI.cell, 0) : f).join('');
      else ans = txt(plain);
      data.push([String(i + 1), ...(multi ? [unitLabel(q)] : []), q.eval || '', ans, String(scores[i]), q.crit || '', ...behOrder.map(b => q.beh.includes(b) ? '○' : ''), q.diff || '', q.pages || '']);
    });
    // 칸 테두리: 첫 줄은 위 이중선, 마지막 열은 오른쪽 0.4mm, 표 끝은 아래 0.4mm
    const thick = (id) => R.bf.add(R.tpl.bf[id - 1].replace(/<BOTTOMBORDER([^>]*?)Width="[^"]*"/, '<BOTTOMBORDER$1Width="0.4mm"'));
    data.forEach((row, ri) => {
      const r = ri + 2;
      const first = ri === 0, lastRow = ri === nItems - 1 && !foot.length;
      const bfL = first ? 25 : 28, bfM = first ? 26 : 29, bfR = first ? 27 : 30;
      const cells = row.map((v, ci) => {
        let bf = ci === 0 ? bfL : ci === nc - 1 ? bfR : bfM;
        if (lastRow) bf = thick(bf);
        const ps = ci === 0 ? PSI.th : (ci === iEval || ci === iEval + 1 || ci === iEval + 2 || ci === nc - 1 || (multi && ci === 1)) ? PSI.cell : PSI.cellC;
        const cs = ci === nc - 1 ? C.page : C.a;
        const body = ci === iEval + 1 ? v : v ? PT(ps, cs, v) : P0(ps, cs);
        return cellXML({c: ci, r, w: cols[ci], h: 2470, bf, m: ci === 0 ? [567, 0, 567, 0] : [0, 0, 0, 0], body});
      });
      rows.push(cells);
    });
    if (foot.length) {
      rows.push([cellXML({c: 0, r: nItems + 2, cs: nc, w: W_ANS, h: 3000, bf: 31, m: [850, 567, 850, 567], body: foot.join('')})]);
    }
    const H = 3614 + 2470 * nItems + (foot.length ? 3000 : 0);
    const table = tableXML({bf: 5, cols, rows, H, inMargin: [0, 141, 0, 141], z: 25, flow: true});
    const sub = `( 5 )학년 ( ${subj} )과 ${unitRange}`;
    return R.tpl.ansHead.replace('{{ANSSUB}}', X(sub))
      + `<P ParaShape="${PSI.cell}" Style="5"><TEXT CharShape="${C.body}">${table}<CHAR/></TEXT></P>`
      + P0(PSI.p6, C.small);
  }

  function expXML(R, T) {
    const out = [];
    T.items.forEach((q, i) => {
      const fr = q.exp && expFr(R, q);
      if (!fr || !fr.length) return;
      let first = true;
      fr.forEach(f => {
        if (!f.startsWith('<P')) return;
        let x = setPS(f, hasObj(f) ? PSI.expObj : PSI.exp, 0);
        const lead = first ? `${pad2(i + 1)}. ` : '    ';
        if (first && !hasContent(f)) return;
        x = x.replace(/^(<P [^>]*>)/, `$1<TEXT CharShape="${C.a}"><CHAR>${lead}</CHAR></TEXT>`);
        first = false;
        out.push(x);
      });
      out.push(P0(PSI.exp, C.a));
    });
    if (!out.length) return '';
    return `<P ColumnBreak="false" PageBreak="true" ParaShape="${PSI.expTitle}" Style="1"><TEXT CharShape="${C.expTitle}"><CHAR>${X('5-2   ' + T.names.join(', '))}</CHAR></TEXT></P>` + out.join('');
  }

  // ---------- 전체 문서 ----------
  async function build(T) {
    const tpl = await loadJ('hwp/tpl.json');
    const keys = [...new Set(T.items.map(q => q.unitKey))];
    const Hs = await Promise.all(keys.map(k => loadJ('hwp/' + k + '.json')));
    const H = {};
    Hs.forEach((h, i) => {
      H[keys[i]] = h;
      // 여러 원본 문서의 서식 목록(문서마다 따로): 토큰의 문서 이름으로 찾는다
      Object.entries(h.docs || {}).forEach(([dk, t]) => { H[dk] = Object.assign(H[dk] || {}, t); });
    });
    const R = Reg(tpl, H, T.fs || 1);
    Hs.forEach(h => [h, ...Object.values(h.docs || {})].forEach(t => Object.entries(t.fonts || {}).forEach(([name, f]) => { if (!R.fontTI.has(name)) R.fontTI.set(name, f.ti || TI); })));

    const body = [];
    for (let i = 0; i < T.items.length; i++) {
      const q = T.items[i];
      if (q.g && (i === 0 || T.items[i - 1].ck !== q.ck)) {
        let j = i;
        while (j + 1 < T.items.length && T.items[j + 1].ck === q.ck) j++;
        const gq = T.items.slice(i, j + 1).find(x => x.vx && x.vx.gnums) || q;
        body.push(groupXML(R, q.unitKey, q.g, j > i ? ` (${i + 1}~${j + 1})` : '', gq, T.gLong && T.gLong(q)));
      }
      body.push(questionXML(R, q, i + 1, T.choiceCols[i] || [], T.mc[i], T.subj === '수학' ? 2 : 1));
    }
    let sec = headerXML(R, T.subj, T.names) + body.join('');
    if (T.withAns) {
      sec += answerXML(R, T);
      if (T.withExp && T.subj === '수학') sec += expXML(R, T);
    }
    // 남은 보기 묶음(풀이 등)은 문단으로 풀기
    sec = sec.replace(/<CHOICES>([\s\S]*?)<\/CHOICES>/g, (m, inner) => [...inner.matchAll(/<CH>([\s\S]*?)<\/CH>/g)].map(c => `<P ParaShape="${PSI.exp}" Style="0">${c[1]}</P>`).join(''));
    sec = resolve(R, sec);
    let inst = 1700000000;
    sec = sec.replace(/\bInstI([dD])="\d+"/g, (m, d) => `InstI${d}="${inst++}"`);

    const bins = await Promise.all(R.imgs.map(async name => {
      const fmt = name.split('.').pop().toLowerCase();
      const url = typeof window !== 'undefined' && window.QB_IMG ? await window.QB_IMG(name) : null;
      if (url) {
        const b64 = url.slice(url.indexOf(',') + 1);
        const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
        return {size: b64.length / 4 * 3 - pad, b64, fmt};
      }
      const r = await fetch('img/' + name);
      const buf = new Uint8Array(await r.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return {size: buf.length, b64: btoa(bin), fmt};
    }));
    const withId = (arr, base) => arr.map((x, i) => x.replace(/^<(\w+)/, `<$1 Id="${i + base}"`)).join('');
    const head = `<HEAD SecCnt="1">${tpl.docsetting}<MAPPINGTABLE>`
      + (bins.length ? `<BINDATALIST Count="${bins.length}">${bins.map((b, i) => `<BINITEM BinData="${i + 1}" Format="${b.fmt}" Type="Embedding"/>`).join('')}</BINDATALIST>` : '')
      + `<FACENAMELIST>${LANGS.map(l => `<FONTFACE Count="${R.fontLists[l].length}" Lang="${l}">${withId(R.fontLists[l], 0)}</FONTFACE>`).join('')}</FACENAMELIST>`
      + `<BORDERFILLLIST Count="${R.bf.arr.length}">${withId(R.bf.arr, 1)}</BORDERFILLLIST>`
      + `<CHARSHAPELIST Count="${R.cs.arr.length}">${withId(R.cs.arr, 0)}</CHARSHAPELIST>`
      + `<TABDEFLIST Count="${R.tab.arr.length}">${withId(R.tab.arr, 0)}</TABDEFLIST>`
      + '<NUMBERINGLIST Count="1"><NUMBERING Id="1" Start="1"><PARAHEAD Alignment="Left" AutoIndent="true" Level="1" NumFormat="Digit" Start="1" TextOffset="50" TextOffsetType="percent" UseInstWidth="true" WidthAdjust="0">^1.</PARAHEAD></NUMBERING></NUMBERINGLIST>'
      + '<BULLETLIST Count="1"><BULLET Char="·" Id="1"><PARAHEAD Alignment="Left" AutoIndent="true" TextOffset="50" TextOffsetType="percent" UseInstWidth="false" WidthAdjust="0"/></BULLET></BULLETLIST>'
      + `<PARASHAPELIST Count="${R.ps.arr.length}">${withId(R.ps.arr, 0)}</PARASHAPELIST>`
      + `<STYLELIST Count="${tpl.style.length}">${withId(tpl.style, 0)}</STYLELIST>`
      + `</MAPPINGTABLE>${tpl.compat}</HEAD>`;
    const tail = bins.length ? `<TAIL><BINDATASTORAGE>${bins.map((b, i) => `<BINDATA Encoding="Base64" Id="${i + 1}" Size="${b.size}">${b.b64}</BINDATA>`).join('')}</BINDATASTORAGE></TAIL>` : '';
    const ra = tpl.root;
    return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?><HWPML Style="${ra.Style}" SubVersion="${ra.SubVersion}" Version="${ra.Version}">${head}<BODY><SECTION Id="0">${sec}</SECTION></BODY>${tail}</HWPML>`;
  }

  // ---------- zip (저장 방식, 압축 없음) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(name, data) {
    const enc = new TextEncoder();
    const fn = enc.encode(name);
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
    lh.setUint16(26, fn.length, true); lh.setUint16(28, 0, true);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true); cd.setUint16(10, 0, true);
    cd.setUint16(12, 0, true); cd.setUint16(14, 0x21, true); cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
    cd.setUint16(28, fn.length, true); cd.setUint32(42, 0, true);
    const off = 30 + fn.length + data.length;
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, 1, true); end.setUint16(10, 1, true); end.setUint32(12, 46 + fn.length, true); end.setUint32(16, off, true);
    return new Blob([lh, fn, data, cd, fn, end], {type: 'application/zip'});
  }

  return {build, zip, _t: {lastLineRemain, Reg}};
})();
