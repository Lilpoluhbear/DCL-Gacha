(() => {
  'use strict';

  // SHA-256 of the admin code. The code itself is NOT stored in this file.
  const ADMIN_HASH = '3ed31d2086ab2dec78a06169f8b1e96d4d668f5c3e05bbdc315207eacc51fb43';

  const PULL_COST = 100;
  const DAILY_COINS = 500;
  const DAILY_MS = 24 * 60 * 60 * 1000;
  const RARITIES = {
    common:    { label: 'Common',    weight: 55 },
    rare:      { label: 'Rare',      weight: 28 },
    epic:      { label: 'Epic',      weight: 12 },
    legendary: { label: 'Legendary', weight: 4.5 },
    mythic:    { label: 'Mythic',    weight: 0.5 }
  };

  const K = { save: 'dcl_gacha_save', custom: 'dcl_gacha_custom', code: 'dcl_gacha_admin_code' };
  const $ = (id) => document.getElementById(id);

  // ---------- storage ----------
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  let save = load(K.save, { coins: 1000, inv: {}, lastDaily: 0 });
  let custom = load(K.custom, []);
  let isAdmin = false;

  const persist = () => store(K.save, save);
  const levels = () => [...window.DEFAULT_LEVELS, ...custom];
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
  const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : '');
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
    const cost = PULL_COST * n;
    if (save.coins < cost) return toast('Not enough coins!');
    if (!levels().length) return toast('No level cards exist yet.');
    save.coins -= cost;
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

  function claimDaily() {
    const left = save.lastDaily + DAILY_MS - Date.now();
    if (left > 0) return toast('Daily coins not ready yet.');
    save.coins += DAILY_COINS;
    save.lastDaily = Date.now();
    persist();
    toast(`+${DAILY_COINS} coins!`);
    renderAll();
  }

  function dailyText() {
    const left = save.lastDaily + DAILY_MS - Date.now();
    if (left <= 0) return 'Daily coins are ready!';
    const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000);
    return `Next daily coins in ${h}h ${m}m.`;
  }

  // ---------- render ----------
  function fillRaritySelect(sel, withAll) {
    const cur = sel.value;
    sel.innerHTML = (withAll ? '<option value="">All rarities</option>' : '') +
      Object.entries(RARITIES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    if (cur) sel.value = cur;
  }

  function renderPull() {
    $('pullCost').textContent = PULL_COST;
    $('coins').textContent = save.coins.toLocaleString();
    $('dailyInfo').textContent = dailyText();
    $('pull1').disabled = save.coins < PULL_COST;
    $('pull10').disabled = save.coins < PULL_COST * 10;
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
  $('pull10').onclick = () => pull(10);
  $('daily').onclick = claimDaily;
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
  $('adminCoins').onclick = () => { save.coins += 1000; persist(); renderAll(); };
  $('adminClearInv').onclick = () => {
    if (confirm('Remove ALL cards from your inventory?')) { save.inv = {}; persist(); renderAll(); }
  };

  $('levelForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    const name = $('lvName').value.trim();
    if (!name) return;
    custom.push({
      id: 'c-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name,
      creator: $('lvCreator').value.trim(),
      rank: parseInt($('lvRank').value) || 0,
      rarity: $('lvRarity').value,
      img: safeUrl($('lvImg').value.trim()),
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

  // ---------- init ----------
  async function init() {
    fillRaritySelect($('invRarity'), true);
    fillRaritySelect($('colRarity'), true);
    fillRaritySelect($('lvRarity'), false);
    const saved = localStorage.getItem(K.code);
    if (saved && (await tryLogin(saved))) { /* auto login */ }
    renderAll();
    setInterval(() => ($('dailyInfo').textContent = dailyText()), 30000);
  }
  init();
})();
