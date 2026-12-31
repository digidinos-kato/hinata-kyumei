/* 学習記録の同期。
   記録を「問題1問」「模試1回分」などの単位に分け、単位ごとに変更時刻を持つ。
   2台の端末の記録を合わせるときは、単位ごとに新しい方を残す。
   単位の形: { キー: [変更時刻, 値] }。値がないものは「消した」という記録。 */
(function(g){
'use strict';
const SINGLE = ['prac', 'pracSp', 'draft', 'name', 'theme']; // 最後に開いた問題集（book）は、IDごとに分けるが端末間では同期しない
function flatten(store){
  const f = {};
  for (const id in store.q || {}){
    const r = store.q[id]; if (!r) continue;
    if (r.bookmarked) f['b:' + id] = 1; // ★は解答の記録と別の単位にする（別の端末の解答で★が消えないように）
    if (r.attempts || r.wrong){ const v = Object.assign({}, r); delete v.bookmarked; f['q:' + id] = v; }
  }
  for (const sid in store.mocks || {}) for (const h of store.mocks[sid] || []) f['h:' + sid + ':' + h.date] = h;
  for (const k of SINGLE) if (store[k] != null && !(k === 'theme' && store[k] === 'auto')) f['k:' + k] = store[k];
  return f;
}
const strings = f => { const s = {}; for (const k in f) s[k] = JSON.stringify(f[k]); return s; };
/* 変更時刻がない記録（ログイン機能を入れる前の記録）には、解答した時刻を使う */
function fillStamps(store, meta){
  const f = flatten(store);
  for (const k in f) if (!meta[k]) meta[k] = f[k].ts || f[k].date || 1;
  return meta;
}
/* 前回の保存から変わった単位に、変更時刻を付ける */
function track(store, meta, snap, now){
  const cur = strings(flatten(store));
  const touch = k => { meta[k] = Math.max(now, (meta[k] || 0) + 1); };
  for (const k in cur) if (snap[k] !== cur[k]) touch(k);
  for (const k in snap) if (!(k in cur)) touch(k);
  return cur;
}
function toUnits(store, meta){
  const f = flatten(store), u = {};
  for (const k in meta) u[k] = k in f ? [meta[k], f[k]] : [meta[k]];
  return u;
}
const newer = (a, b) => !b || a[0] > b[0] || (a[0] === b[0] && (JSON.stringify(a[1]) || '') > (JSON.stringify(b[1]) || ''));
/* base に inc の新しい単位を入れる。戻り値は入れ替わったキー */
function mergeInto(base, inc){
  const ch = [];
  for (const k in inc) if (Array.isArray(inc[k]) && newer(inc[k], base[k])){ base[k] = inc[k]; ch.push(k); }
  return ch;
}
/* 単位を store と meta に反映する */
function apply(store, meta, units, keys){
  for (const k of keys){
    const [ts, v] = units[k], t = k.slice(0, 2), rest = k.slice(2);
    meta[k] = ts;
    if (t === 'q:' || t === 'b:'){
      const old = store.q[rest] || {}, zero = { attempts:0, correct:0, last:null, streak:0, wrong:false };
      const r = t === 'b:' ? Object.assign({}, store.q[rest] || zero) : Object.assign({}, v || zero);
      r.bookmarked = t === 'b:' ? !!v : !!old.bookmarked;
      if (r.attempts || r.wrong || r.bookmarked) store.q[rest] = r; else delete store.q[rest];
    }
    else if (t === 'k:'){ if (SINGLE.includes(rest)) store[rest] = v == null ? null : v; }
    else if (t === 'h:'){
      const i = rest.lastIndexOf(':'), sid = rest.slice(0, i), date = +rest.slice(i + 1);
      const h = (store.mocks[sid] || []).filter(x => x.date !== date);
      if (v) h.push(v);
      h.sort((a, b) => a.date - b.date);
      if (h.length) store.mocks[sid] = h; else delete store.mocks[sid];
    }
  }
}

/* ---------- Firebase ---------- */
const cfg = g.HINATA_CLOUD || {};
const enabled = !!(cfg.firebase && cfg.firebase.apiKey);
let A, F, auth, db, ready = null;
function init(){
  if (!ready) ready = (async () => {
    const [app, a, f] = await Promise.all(['app', 'auth', 'firestore-lite'].map(n => import(cfg.sdk + 'firebase-' + n + '.js')));
    const x = app.initializeApp(cfg.firebase);
    A = a; F = f; auth = a.getAuth(x); db = f.getFirestore(x);
  })().catch(e => { ready = null; throw e; });
  return ready;
}
const toEmail = id => { id = String(id || '').normalize('NFKC').trim().toLowerCase(); return id.includes('@') ? id : id + '@' + cfg.idDomain; };
const toId = email => { const d = '@' + cfg.idDomain; return email.endsWith(d) ? email.slice(0, -d.length) : email; };
const cloud = {
  enabled, toId,
  async watch(cb){ await init(); A.onAuthStateChanged(auth, u => cb(u ? u.email : null)); },
  async signIn(id, pw){ await init(); await A.signInWithEmailAndPassword(auth, toEmail(id), pw); },
  async signOut(){ await init(); await A.signOut(auth); },
  async changePassword(cur, next){
    await init();
    const u = auth.currentUser; if (!u) throw { code:'auth/no-current-user' };
    await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, cur));
    await A.updatePassword(u, next);
  },
  /* クラウドの記録を読み、手元の記録と合わせて書き戻す。合わせた結果を返す */
  async sync(email, getUnits){
    await init();
    await auth.authStateReady();
    if (!auth.currentUser || auth.currentUser.email !== email) throw { code:'auth/no-current-user' };
    const ref = F.doc(db, 'progress', email);
    return F.runTransaction(db, async tx => {
      const s = await tx.get(ref);
      const units = s.exists() ? JSON.parse(s.data().data) : {};
      if (mergeInto(units, getUnits()).length) tx.set(ref, { v:1, data: JSON.stringify(units), updatedAt: F.serverTimestamp() });
      return units;
    });
  }
};
g.HSync = { flatten, strings, fillStamps, track, toUnits, mergeInto, apply, cloud };
})(typeof window !== 'undefined' ? window : globalThis);
