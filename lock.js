// 문제 파일 잠금: 문항·그림·한글 틀 파일은 비밀번호로 암호화되어 올라가 있고,
// 이 파일이 비밀번호를 받아 그 자리에서 풀어 준다. 한 번 맞히면 이 기기에 기억한다.
(() => {
  const STORE = 'qb-key-v1';
  const CHECK = 'sm-qbank-ok';
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const toB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const dec = (key, u) => crypto.subtle.decrypt({name: 'AES-GCM', iv: u.subarray(0, 12)}, key, u.subarray(12));
  const lockP = fetch('lock.json', {cache: 'no-cache'}).then(r => r.json());

  async function derive(pw, L) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64(L.salt), iterations: L.iter, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, true, ['decrypt']);
  }
  async function works(key, L) {
    try { return new TextDecoder().decode(await dec(key, b64(L.check))) === CHECK; } catch (e) { return false; }
  }
  async function stored(L) {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return null;
      const key = await crypto.subtle.importKey('raw', b64(raw), 'AES-GCM', true, ['decrypt']);
      if (await works(key, L)) return key;
      localStorage.removeItem(STORE);
    } catch (e) {}
    return null;
  }
  function ask(L) {
    return new Promise(resolve => {
      const show = () => {
        const d = document.createElement('div');
        d.id = 'qbLock';
        d.innerHTML = `<style>
#qbLock{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;background:var(--desk,#e9e7e1);padding:24px}
#qbLock form{width:min(360px,100%);background:#fff;border:1px solid var(--line,#d9d6ce);border-radius:12px;padding:28px 26px;box-shadow:0 8px 30px rgba(0,0,0,.08)}
#qbLock h1{margin:0 0 6px;font:800 20px/1.3 var(--sans,sans-serif)}
#qbLock p{margin:0 0 18px;color:var(--mute,#6b6a66);font-size:14px}
#qbLock label{display:block;font-weight:700;font-size:14px;margin-bottom:6px}
#qbLock input{width:100%;font:16px var(--sans,sans-serif);padding:10px 12px;border:1px solid var(--line,#d9d6ce);border-radius:8px}
#qbLock input:focus{outline:2px solid var(--pen,#c8322a);outline-offset:1px}
#qbLock button{margin-top:14px;width:100%;font:700 15px var(--sans,sans-serif);padding:11px;border:0;border-radius:8px;background:var(--pen,#c8322a);color:#fff;cursor:pointer}
#qbLock button:disabled{opacity:.6;cursor:wait}
#qbLock .err{min-height:20px;margin:10px 0 0;color:var(--pen,#c8322a);font-size:14px}
</style>
<form autocomplete="off">
  <h1>5-2 총괄평가 문제은행</h1>
  <p>선생님용 비밀번호를 넣어 주세요. 이 기기에서는 처음 한 번만 넣으면 돼요.</p>
  <label for="qbPw">비밀번호</label>
  <input id="qbPw" type="password" autocomplete="current-password" required>
  <button type="submit">열기</button>
  <p class="err" role="alert"></p>
</form>`;
        document.body.appendChild(d);
        const f = d.querySelector('form'), inp = d.querySelector('input'), btn = d.querySelector('button'), err = d.querySelector('.err');
        inp.focus();
        f.onsubmit = async e => {
          e.preventDefault();
          btn.disabled = true; err.textContent = '';
          const key = await derive(inp.value.trim(), L);
          if (await works(key, L)) {
            try { localStorage.setItem(STORE, toB64(new Uint8Array(await crypto.subtle.exportKey('raw', key)))); } catch (e2) {}
            d.remove();
            resolve(key);
          } else {
            err.textContent = '비밀번호가 맞지 않아요.';
            btn.disabled = false; inp.select();
          }
        };
      };
      if (document.body) show(); else document.addEventListener('DOMContentLoaded', show, {once: true});
    });
  }

  const ready = lockP.then(async L => (await stored(L)) || ask(L));
  window.QB_FETCH = async path => {
    const key = await ready;
    const r = await fetch(path + '.enc');
    if (!r.ok) throw new Error(path);
    const plain = await dec(key, new Uint8Array(await r.arrayBuffer()));
    const text = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(text).text();
  };
})();
