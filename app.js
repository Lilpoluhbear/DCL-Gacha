(() => {
  'use strict';

  // SHA-256 of the admin code. The code itself is NOT stored in this file.
  const ADMIN_HASH = '3ed31d2086ab2dec78a06169f8b1e96d4d668f5c3e05bbdc315207eacc51fb43';

  const MAX_PACKS = 10;
  const PACK_MS = 10 * 60 * 1000; // 1 pack every 10 minutes
  const RARITIES = {
    common:    { label: 'Common',    weight: 55 },
    rare:      { label: 'Rare',      weight: 28 },
    epic:      { label: 'Epic',      weight: 12 },
    legendary: { label: 'Legendary', weight: 4.5 },
    mythic:    { label: 'Mythic',    weight: 0.5 },
    apex:      { label: 'Apex',      weight: 0.1 }
  };

  // Rarity is ALWAYS decided by list position, so it can never drift:
  // #1 Apex, #2-5 Mythic, #6-25 Legendary, #26-35 Epic, #36-50 Rare, #51+ Common.
  function rarityForRank(rank) {
    if (rank === 1) return 'apex';
    if (rank <= 5) return 'mythic';
    if (rank <= 25) return 'legendary';
    if (rank <= 35) return 'epic';
    if (rank <= 50) return 'rare';
    return 'common';
  }

  const K = { save: 'dcl_gacha_save', custom: 'dcl_gacha_custom', code: 'dcl_gacha_admin_code', synced: 'dcl_gacha_synced', syncTime: 'dcl_gacha_sync_time' };
  const $ = (id) => document.getElementById(id);

  // ---------- storage ----------
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  let save = load(K.save, null) || { packs: MAX_PACKS, lastRegen: Date.now(), inv: {} };
  if (typeof save.packs !== 'number') { save.packs = MAX_PACKS; save.lastRegen = Date.now(); } // migrate old saves
  save.inv = save.inv || {};
  let custom = load(K.custom, []);
  let isAdmin = false;

  const persist = () => store(K.save, save);
  let synced = load(K.synced, []);
  const withRarity = (l) => ({ ...l, rarity: l.rank > 0 ? rarityForRank(l.rank) : (RARITIES[l.rarity] ? l.rarity : 'common') });
  const levels = () => [...(synced.length ? synced : window.DEFAULT_LEVELS), ...custom].map(withRarity);
  const byId = (id) => levels().find((l) => l.id === id);

  // ---------- helpers ----------
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add('hidden'), 2200);
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Accepts image links, uploaded images (data URLs) and YouTube links (turned into their thumbnail).
  function safeUrl(u) {
    u = String(u || '').trim();
    const yt = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i);
    if (yt) return `https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg`;
    if (/^https?:\/\//i.test(u)) return u;
    if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(u)) return u;
    return '';
  }

  // Resize an uploaded image to a small JPEG data URL so it stays light.
  function fileToThumb(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const W = 640, scale = Math.min(1, W / img.width);
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.8));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ---------- pack regeneration (1 per 10 min, max 10) ----------
  function regen() {
    const now = Date.now();
    if (save.packs >= MAX_PACKS) { save.lastRegen = now; return; }
    const gained = Math.floor((now - save.lastRegen) / PACK_MS);
    if (gained > 0) {
      save.packs = Math.min(MAX_PACKS, save.packs + gained);
      save.lastRegen = save.packs >= MAX_PACKS ? now : save.lastRegen + gained * PACK_MS;
      persist();
    }
  }
  function packTimerText() {
    if (save.packs >= MAX_PACKS) return 'Packs full! Open some to start the timer.';
    const left = Math.max(0, save.lastRegen + PACK_MS - Date.now());
    const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
    return `Next pack in ${m}:${String(s).padStart(2, '0')}`;
  }
  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // ---------- card rendering ----------
  function cardHTML(l, { count, locked, removable } = {}) {
    const img = safeUrl(l.img);
    const style = img ? `style="background-image:url('${esc(img)}')"` : '';
    const initials = img ? '' : esc(l.name.slice(0, 2).toUpperCase());
    return `
      <div class="card r-${l.rarity} ${locked ? 'locked' : ''}">
        <span class="tag">${RARITIES[l.rarity]?.label ?? l.rarity}</span>
        ${count ? `<span class="count">x${count}</span>` : ''}
        <div class="img" ${style}>${initials}</div>
        <div class="body">
          <div class="name">${esc(l.name)}</div>
          <div class="meta">${l.rank ? '#' + esc(l.rank) + ' · ' : ''}${esc(l.creator || 'Unknown')}${l.levelId ? ' · ID ' + esc(l.levelId) : ''}</div>
        </div>
        ${removable ? `<button class="danger rm" data-remove="${esc(l.id)}">Remove one</button>` : ''}
      </div>`;
  }

  // ---------- pulling ----------
  function rollLevel() {
    const all = levels();
    const present = Object.keys(RARITIES).filter((r) => all.some((l) => l.rarity === r));
    if (!present.length) return null;
    const total = present.reduce((s, r) => s + RARITIES[r].weight, 0);
    let n = Math.random() * total;
    let chosen = present[present.length - 1];
    for (const r of present) { n -= RARITIES[r].weight; if (n <= 0) { chosen = r; break; } }
    const pool = all.filter((l) => l.rarity === chosen);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function pull(n) {
    regen();
    n = Math.min(n, save.packs);
    if (n < 1) return toast('No packs yet. Wait for the next one!');
    if (!levels().length) return toast('No level cards exist yet.');
    if (save.packs >= MAX_PACKS) save.lastRegen = Date.now(); // timer starts when leaving full
    save.packs -= n;
    const got = [];
    for (let i = 0; i < n; i++) {
      const l = rollLevel();
      if (!l) continue;
      save.inv[l.id] = (save.inv[l.id] || 0) + 1;
      got.push(l);
    }
    persist();
    $('pullResults').innerHTML = got.map((l) => cardHTML(l)).join('');
    renderAll();
  }

  // ---------- render ----------
  function fillRaritySelect(sel, withAll) {
    const cur = sel.value;
    sel.innerHTML = (withAll ? '<option value="">All rarities</option>' : '') +
      Object.entries(RARITIES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    if (cur) sel.value = cur;
  }

  function renderPull() {
    regen();
    $('packs').textContent = save.packs;
    $('packsBig').textContent = save.packs;
    $('packTimer').textContent = packTimerText();
    $('pull1').disabled = save.packs < 1;
    $('pull10').disabled = save.packs < 1;
    $('pull10').textContent = save.packs > 1 ? `Open all ${save.packs} packs` : 'Open all packs';
    const total = Object.values(RARITIES).reduce((s, r) => s + r.weight, 0);
    $('odds').innerHTML = Object.entries(RARITIES)
      .map(([k, v]) => `<span class="r-${k}" style="color:var(--c)">${v.label} ${((v.weight / total) * 100).toFixed(1)}%</span>`).join('');
  }

  function renderInventory() {
    const q = $('invSearch').value.trim().toLowerCase();
    const rar = $('invRarity').value;
    const owned = Object.entries(save.inv)
      .map(([id, c]) => ({ l: byId(id), c }))
      .filter((x) => x.l && x.c > 0)
      .filter((x) => (!rar || x.l.rarity === rar) && (!q || x.l.name.toLowerCase().includes(q)))
      .sort((a, b) => (a.l.rank || 9999) - (b.l.rank || 9999));
    const uniq = Object.values(save.inv).filter((c) => c > 0).length;
    $('invStats').textContent = `${uniq} unique / ${levels().length} total`;
    $('invGrid').innerHTML = owned.length
      ? owned.map((x) => cardHTML(x.l, { count: x.c, removable: isAdmin })).join('')
      : '<p class="muted">No cards yet. Go pull some!</p>';
  }

  function renderCollection() {
    const q = $('colSearch').value.trim().toLowerCase();
    const rar = $('colRarity').value;
    const list = levels()
      .filter((l) => (!rar || l.rarity === rar) && (!q || l.name.toLowerCase().includes(q)))
      .sort((a, b) => (a.rank || 9999) - (b.rank || 9999));
    const have = levels().filter((l) => (save.inv[l.id] || 0) > 0).length;
    $('colStats').textContent = `${have} / ${levels().length} collected`;
    $('colGrid').innerHTML = list
      .map((l) => cardHTML(l, { locked: !(save.inv[l.id] > 0), count: save.inv[l.id] > 1 ? save.inv[l.id] : 0 })).join('');
  }

  function renderAdmin() {
    if (!isAdmin) return;
    const opts = levels().sort((a, b) => (a.rank || 9999) - (b.rank || 9999))
      .map((l) => `<option value="${esc(l.id)}">${l.rank ? '#' + esc(l.rank) + ' ' : ''}${esc(l.name)} (${RARITIES[l.rarity]?.label})</option>`).join('');
    const prev = $('adminCard').value;
    $('adminCard').innerHTML = opts;
    if (prev) $('adminCard').value = prev;
    $('adminLevels').innerHTML = custom.length
      ? custom.map((l) => `<div class="item"><span>${l.rank ? '#' + esc(l.rank) + ' ' : ''}${esc(l.name)} <span class="muted small">(${RARITIES[l.rarity]?.label})</span></span><button class="danger" data-delete="${esc(l.id)}">Delete</button></div>`).join('')
      : '<p class="muted small">You have not added any custom level cards in this browser yet.</p>';
  }

  function renderAll() {
    renderPull(); renderInventory(); renderCollection(); renderAdmin();
    document.querySelectorAll('.admin-only').forEach((e) => e.classList.toggle('hidden', !isAdmin));
    $('loginBtn').textContent = isAdmin ? 'Admin ✓' : 'Admin login';
  }

  // ---------- navigation ----------
  function show(view) {
    if (view === 'admin' && !isAdmin) view = 'pull';
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
  }

  // ---------- admin auth ----------
  async function tryLogin(code) {
    if (code && (await sha256(code)) === ADMIN_HASH) {
      isAdmin = true;
      localStorage.setItem(K.code, code); // kept so the admin panel can show/copy it
      $('codeField').value = code;
      return true;
    }
    return false;
  }
  function logout() {
    isAdmin = false;
    localStorage.removeItem(K.code);
    $('codeField').value = '';
    show('pull');
    renderAll();
    toast('Logged out of admin');
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.dataset.view) { show(t.dataset.view); }
    if (t.dataset.remove && isAdmin) {
      const id = t.dataset.remove;
      save.inv[id] = Math.max(0, (save.inv[id] || 0) - 1);
      if (!save.inv[id]) delete save.inv[id];
      persist(); renderAll();
    }
    if (t.dataset.delete && isAdmin) {
      custom = custom.filter((l) => l.id !== t.dataset.delete);
      delete save.inv[t.dataset.delete];
      store(K.custom, custom); persist(); renderAll(); toast('Level card deleted');
    }
  });

  $('pull1').onclick = () => pull(1);
  $('pull10').onclick = () => pull(MAX_PACKS * 100);
  ['invSearch', 'invRarity'].forEach((i) => $(i).addEventListener('input', renderInventory));
  ['colSearch', 'colRarity'].forEach((i) => $(i).addEventListener('input', renderCollection));

  $('loginBtn').onclick = () => {
    if (isAdmin) return show('admin');
    $('loginMsg').textContent = '';
    $('loginCode').value = '';
    $('modal').classList.remove('hidden');
    $('loginCode').focus();
  };
  $('loginCancel').onclick = () => $('modal').classList.add('hidden');
  const submitLogin = async () => {
    if (await tryLogin($('loginCode').value.trim())) {
      $('modal').classList.add('hidden');
      renderAll(); show('admin'); toast('Admin unlocked');
    } else {
      $('loginMsg').textContent = 'Wrong code.';
    }
  };
  $('loginSubmit').onclick = submitLogin;
  $('loginCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitLogin(); });
  $('logoutBtn').onclick = logout;

  $('toggleCode').onclick = () => {
    const f = $('codeField');
    const hide = f.type === 'text';
    f.type = hide ? 'password' : 'text';
    $('toggleCode').textContent = hide ? 'Show' : 'Hide';
  };
  $('copyCode').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('codeField').value);
      $('copyMsg').textContent = 'Copied to clipboard.';
    } catch {
      $('codeField').type = 'text'; $('toggleCode').textContent = 'Hide';
      $('codeField').select();
      $('copyMsg').textContent = 'Press Ctrl+C to copy.';
    }
    setTimeout(() => ($('copyMsg').textContent = ''), 2500);
  };

  $('adminGive').onclick = () => {
    const id = $('adminCard').value, n = Math.max(1, parseInt($('adminQty').value) || 1);
    if (!id) return;
    save.inv[id] = (save.inv[id] || 0) + n;
    persist(); renderAll(); toast(`Gave ${n}x ${byId(id)?.name}`);
  };
  $('adminTake').onclick = () => {
    const id = $('adminCard').value, n = Math.max(1, parseInt($('adminQty').value) || 1);
    if (!id) return;
    save.inv[id] = Math.max(0, (save.inv[id] || 0) - n);
    if (!save.inv[id]) delete save.inv[id];
    persist(); renderAll(); toast(`Removed up to ${n}x ${byId(id)?.name}`);
  };
  $('adminCoins').onclick = () => { save.packs = Math.max(save.packs, MAX_PACKS); persist(); renderAll(); toast('Packs refilled'); };
  $('adminPlusPack').onclick = () => { save.packs += 10; persist(); renderAll(); toast('+10 packs'); };
  $('adminClearInv').onclick = () => {
    if (confirm('Remove ALL cards from your inventory?')) { save.inv = {}; persist(); renderAll(); }
  };

  let uploadedThumb = '';
  const showPreview = () => {
    const src = uploadedThumb || safeUrl($('lvImg').value);
    $('lvPreview').classList.toggle('hidden', !src);
    if (src) $('lvPreviewImg').src = src;
  };
  $('lvImg').addEventListener('input', () => { uploadedThumb = ''; $('lvFile').value = ''; showPreview(); });
  $('lvFile').addEventListener('change', async () => {
    const f = $('lvFile').files[0];
    if (!f) return;
    try { uploadedThumb = await fileToThumb(f); $('lvImg').value = ''; showPreview(); }
    catch { toast('Could not read that image.'); }
  });

  $('levelForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    const name = $('lvName').value.trim();
    if (!name) return;
    const thumb = uploadedThumb || safeUrl($('lvImg').value);
    uploadedThumb = '';
    $('lvPreview').classList.add('hidden');
    custom.push({
      id: 'c-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name,
      creator: $('lvCreator').value.trim(),
      rank: parseInt($('lvRank').value) || 0,
      rarity: $('lvRarity').value,
      img: thumb,
      levelId: $('lvId').value.trim()
    });
    store(K.custom, custom);
    e.target.reset();
    renderAll(); toast('Level card added');
  });

  $('resetCustom').onclick = () => {
    if (!confirm('Delete all level cards you added in this browser?')) return;
    custom.forEach((l) => delete save.inv[l.id]);
    custom = []; store(K.custom, custom); persist(); renderAll();
  };

  $('exportData').onclick = () => {
    const all = levels().map(({ id, name, creator, rank, rarity, img, levelId }) => ({ id, name, creator, rank, rarity, img: img || '', levelId: levelId || '' }));
    const text = '// Exported from the DCL Gacha admin panel.\nwindow.DEFAULT_LEVELS = ' + JSON.stringify(all, null, 2) + ';\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
    a.download = 'data.js';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // ---------- live sync with the challenge list ----------
  const CFG = Object.assign({ url: '', refreshSeconds: 60, skipLegacy: true }, window.LIST_CONFIG || {});
  const pick = (o, keys) => { for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k]; return ''; };
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const text = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? pick(x, ['name', 'username']) : x)).join(', ') : typeof v === 'object' && v ? pick(v, ['name', 'username']) : String(v || ''));

  // Supabase key/value rows look like [{ "value": ... }]; the value may be a JSON string.
  function unwrap(data) {
    if (Array.isArray(data) && data.length && data[0] && typeof data[0] === 'object' && 'value' in data[0] && !('name' in data[0])) data = data[0].value;
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch { /* leave as is */ } }
    return data;
  }

  function normalize(data) {
    data = unwrap(data);
    let arr;
    if (Array.isArray(data)) arr = data;
    else if (data && typeof data === 'object') {
      arr = pick(data, ['levels', 'list', 'data', 'items', 'results']);
      if (!Array.isArray(arr)) {
        // Lists split into tabs: main first, then extended (legacy is skipped by default).
        arr = [];
        ['main', 'extended', ...(CFG.skipLegacy ? [] : ['legacy'])].forEach((k) => { if (Array.isArray(data[k])) arr = arr.concat(data[k]); });
      }
    }
    if (!Array.isArray(arr)) return [];
    const out = [], seen = {};
    arr.forEach((it, i) => {
      if (!it || typeof it !== 'object') return;
      if (CFG.skipLegacy && (it.legacy === true || /legacy/i.test(String(it.list || it.type || it.category || it.tab || '')))) return;
      const name = text(pick(it, ['name', 'level', 'levelName', 'level_name', 'title'])).trim();
      if (!name) return;
      const rank = parseInt(pick(it, ['rank', 'position', 'placement', 'place', 'pos'])) || i + 1;
      let id = 'L-' + (slug(name) || rank);
      if (seen[id]) id += '-' + rank;
      seen[id] = 1;
      const imgSrc = pick(it, ['thumbnail', 'thumb', 'image', 'img', 'cover', 'video', 'videoUrl', 'video_url', 'verification', 'verificationVideo', 'showcase', 'youtube']);
      out.push({
        id, name, rank,
        creator: text(pick(it, ['creator', 'creators', 'publisher', 'author', 'verifier', 'verifiedBy'])),
        levelId: text(pick(it, ['levelId', 'level_id', 'gdId', 'ingame_id', 'ingameId'])),
        img: safeUrl(String(imgSrc))
      });
    });
    return out;
  }

  const setSync = (msg) => document.querySelectorAll('.syncStatus').forEach((e) => (e.textContent = msg));
  async function syncList() {
    if (!CFG.url) return setSync('Using the built-in level list (no live list URL set in config.js yet).');
    try {
      const headers = CFG.apikey ? { apikey: CFG.apikey, Authorization: 'Bearer ' + CFG.apikey } : {};
      const res = await fetch(CFG.url, { cache: 'no-store', headers });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const list = normalize(await res.json());
      if (!list.length) throw new Error('no levels found in the data');
      const changed = JSON.stringify(list) !== JSON.stringify(synced);
      synced = list;
      store(K.synced, list);
      store(K.syncTime, Date.now());
      if (changed) renderAll();
      setSync(`Live from the challenge list: ${list.length} levels, checked ${new Date().toLocaleTimeString()}.`);
    } catch (e) {
      setSync(`Could not reach the challenge list (${e.message}). Showing the last saved copy.`);
    }
  }
  $('syncNow').onclick = async () => { await syncList(); toast('Sync checked'); };

  // ---------- init ----------
  async function init() {
    fillRaritySelect($('invRarity'), true);
    fillRaritySelect($('colRarity'), true);
    fillRaritySelect($('lvRarity'), false);
    const saved = localStorage.getItem(K.code);
    if (saved && (await tryLogin(saved))) { /* auto login */ }
    renderAll();
    setInterval(() => { if (!document.hidden) renderPull(); }, 1000);
    syncList();
    setInterval(() => { if (!document.hidden) syncList(); }, Math.max(15, CFG.refreshSeconds) * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) syncList(); });
  }
  init();
})();
