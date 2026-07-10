'use strict';

const SECTION_PRESETS = ['W-up', 'Kick', 'Pull', 'Drill', 'Main', 'Sub Main', 'Dive', 'Easy', 'Down'];
const TYPES   = ['Swim', 'Kick', 'Pull', 'Drill', 'Dive', 'Easy', 'Hard', 'Des', 'Build'];
const STROKES = ['Fr', 'Ba', 'Br', 'Fly', 'IM', 'Choice', 'S1', 'Form'];

// 距離: 25m刻み（〜400）＋よく使う長距離
const DIST_OPTIONS = [];
for (let d = 25; d <= 400; d += 25) DIST_OPTIONS.push(String(d));
[450, 500, 600, 700, 800, 1000, 1200, 1500, 2000].forEach(d => DIST_OPTIONS.push(String(d)));

// サークル: 〜3:00は5秒刻み、〜6:00は15秒刻み、〜10:00は30秒刻み
function fmtCircle(s) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
const CIRCLE_OPTIONS = [''];
for (let s = 20; s <= 180; s += 5) CIRCLE_OPTIONS.push(fmtCircle(s));
for (let s = 195; s <= 360; s += 15) CIRCLE_OPTIONS.push(fmtCircle(s));
for (let s = 390; s <= 600; s += 30) CIRCLE_OPTIONS.push(fmtCircle(s));

const STORAGE_KEY = 'swimMenus.v1';
const DRAFT_KEY = 'swimMenus.draft';
const SCHEMA_VERSION = 2;

const $ = id => document.getElementById(id);

// ---------- 状態 ----------
let menu = newMenu();

function newMenu() {
  return migrate({
    id: null,
    title: '',
    date: new Date().toISOString().slice(0, 10),
    pool: '25',
    note: '',
    sections: [
      { name: 'W-up', items: [newItem(1, 400, 'Swim', 'Choice', '')] },
      { name: 'Main', items: [newItem(8, 100, 'Swim', 'Fr', '1:40')] },
      { name: 'Down', items: [newItem(1, 200, 'Easy', 'Choice', '')] },
    ],
  });
}
function newItem(reps = 4, dist = 50, type = 'Swim', stroke = 'Fr', circle = '') {
  return { reps, dist, type, stroke, circle, note: '' };
}

// スキーマ移行: 旧データに新フィールドを補う（既存データは絶対に壊さない）
function migrate(m) {
  m.v = SCHEMA_VERSION;
  if (!('isTemplate' in m)) m.isTemplate = false;
  if (!m.log || typeof m.log !== 'object') m.log = { done: false, memo: '' };
  if (!('done' in m.log)) m.log.done = false;
  if (!('memo' in m.log)) m.log.memo = '';
  return m;
}

// ---------- サークル解析 ----------
function parseCircle(str) {
  if (!str) return 0;
  str = String(str).trim();
  const m = str.match(/^(\d+)[:'](\d{1,2})$/);
  if (m) return (+m[1]) * 60 + (+m[2]);
  if (/^\d+(\.\d+)?$/.test(str)) return +str;  // 秒だけの入力
  return 0;
}
function fmtTime(sec) {
  if (!sec) return '–';
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ---------- 集計 ----------
function itemDist(it) { return (+it.reps || 0) * (+it.dist || 0); }
function itemTime(it) { return (+it.reps || 0) * parseCircle(it.circle); }
function sectionTotals(sec) {
  return sec.items.reduce((a, it) => {
    a.dist += itemDist(it); a.time += itemTime(it); return a;
  }, { dist: 0, time: 0 });
}
function menuTotals(m) {
  return m.sections.reduce((a, s) => {
    const t = sectionTotals(s); a.dist += t.dist; a.time += t.time; return a;
  }, { dist: 0, time: 0 });
}

// ---------- 描画 ----------
function render() {
  $('menuTitle').value = menu.title;
  $('menuDate').value = menu.date;
  $('poolLen').value = menu.pool;
  $('menuNote').value = menu.note;
  $('recDone').checked = menu.log.done;
  $('recMemo').value = menu.log.memo;

  const box = $('sections');
  box.innerHTML = '';
  menu.sections.forEach((sec, si) => box.appendChild(renderSection(sec, si)));
  renderTotals();
}

function renderSection(sec, si) {
  const card = document.createElement('div');
  card.className = 'card section';

  const head = document.createElement('div');
  head.className = 'section-head';

  const name = document.createElement('input');
  name.className = 'sec-name';
  name.value = sec.name;
  name.setAttribute('list', 'secPresets');
  name.oninput = () => { sec.name = name.value; };

  const tot = document.createElement('span');
  tot.className = 'sec-total';

  const up = opBtn('↑', () => moveSection(si, -1));
  const down = opBtn('↓', () => moveSection(si, +1));
  const del = opBtn('✕ 削除', () => { menu.sections.splice(si, 1); render(); }, true);

  head.append(name, tot, up, down, del);
  card.appendChild(head);

  const table = document.createElement('table');
  table.className = 'items';
  table.innerHTML = `<thead><tr>
    <th>本数</th><th></th><th>距離(m)</th><th>種類</th><th>泳法</th><th>サークル</th><th>備考</th>
    <th style="text-align:right">小計</th><th class="c-ops"></th>
  </tr></thead>`;
  const tbody = document.createElement('tbody');

  sec.items.forEach((it, ii) => tbody.appendChild(renderRow(sec, it, si, ii, tot)));
  table.appendChild(tbody);
  card.appendChild(table);

  const addRow = document.createElement('button');
  addRow.className = 'add-row-btn';
  addRow.textContent = '＋ 行を追加';
  addRow.onclick = () => {
    const last = sec.items[sec.items.length - 1];
    sec.items.push(last ? { ...last } : newItem());
    render();
  };
  card.appendChild(addRow);

  updateSecTotal(sec, tot);
  return card;
}

function renderRow(sec, it, si, ii, totEl) {
  const tr = document.createElement('tr');

  const reps = numInput(it.reps, v => { it.reps = v; refresh(); }, 1);
  const dist = selInput(DIST_OPTIONS, String(it.dist), v => { it.dist = +v; refresh(); });
  const type = selInput(TYPES, it.type, v => { it.type = v; });
  const stroke = selInput(STROKES, it.stroke, v => { it.stroke = v; });

  const circle = selInput(CIRCLE_OPTIONS, it.circle, v => { it.circle = v; refresh(); });
  circle.options[0].textContent = 'なし';

  const note = document.createElement('input');
  note.placeholder = 'Des / ハード / 呼吸制限 など';
  note.value = it.note;
  note.oninput = () => { it.note = note.value; };

  const calc = document.createElement('td');
  calc.className = 'c-calc';

  const ops = document.createElement('td');
  ops.className = 'c-ops';
  ops.append(
    opBtn('↑', () => moveItem(sec, ii, -1)),
    opBtn('↓', () => moveItem(sec, ii, +1)),
    opBtn('✕', () => { sec.items.splice(ii, 1); render(); }, true),
  );

  tr.append(
    td(reps, 'c-reps'), tdText('×', 'c-x'), td(dist, 'c-dist'),
    td(type, 'c-type'), td(stroke, 'c-stroke'), td(circle, 'c-circle'),
    td(note, 'c-note'), calc, ops,
  );

  function refresh() {
    const t = itemTime(it);
    calc.textContent = `${itemDist(it)}m` + (t ? ` / ${fmtTime(t)}` : '');
    updateSecTotal(sec, totEl);
    renderTotals();
  }
  refresh();
  return tr;
}

function updateSecTotal(sec, el) {
  const t = sectionTotals(sec);
  el.textContent = `小計 ${t.dist}m` + (t.time ? ` / ${fmtTime(t.time)}` : '');
}

function renderTotals() {
  const t = menuTotals(menu);
  $('totalDist').textContent = t.dist.toLocaleString() + ' m';
  $('totalTime').textContent = fmtTime(t.time);
  $('totalSecs').textContent = menu.sections.length;
}

// ---------- 小物 ----------
function td(el, cls) { const c = document.createElement('td'); if (cls) c.className = cls; c.appendChild(el); return c; }
function tdText(txt, cls) { const c = document.createElement('td'); c.className = cls; c.textContent = txt; return c; }
function numInput(val, onChange, step) {
  const i = document.createElement('input');
  i.type = 'number'; i.min = 0; i.step = step; i.value = val;
  i.oninput = () => onChange(+i.value || 0);
  return i;
}
function selInput(opts, val, onChange) {
  const s = document.createElement('select');
  opts.forEach(o => s.add(new Option(o, o)));
  if (!opts.includes(val)) s.add(new Option(val, val));
  s.value = val;
  s.onchange = () => onChange(s.value);
  return s;
}
function opBtn(label, fn, danger) {
  const b = document.createElement('button');
  b.className = 'icon-btn' + (danger ? ' danger' : '');
  b.textContent = label;
  b.onclick = fn;
  return b;
}
function moveSection(i, d) {
  const j = i + d;
  if (j < 0 || j >= menu.sections.length) return;
  [menu.sections[i], menu.sections[j]] = [menu.sections[j], menu.sections[i]];
  render();
}
function moveItem(sec, i, d) {
  const j = i + d;
  if (j < 0 || j >= sec.items.length) return;
  [sec.items[i], sec.items[j]] = [sec.items[j], sec.items[i]];
  render();
}
function clone(x) { return JSON.parse(JSON.stringify(x)); }

// ---------- 保存・読み込み ----------
function loadAll() {
  try { return (JSON.parse(localStorage.getItem(STORAGE_KEY)) || []).map(migrate); }
  catch { return []; }
}
function saveAll(list) { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }

function saveMenu() {
  if (!menu.title.trim()) {
    menu.title = prompt('メニュー名を入力してください', `${menu.date} メニュー`) || '';
    if (!menu.title.trim()) return;
  }
  const list = loadAll();
  if (menu.id == null) menu.id = Date.now();
  menu.updatedAt = new Date().toISOString();
  const idx = list.findIndex(m => m.id === menu.id);
  const copy = clone(menu);
  if (idx >= 0) list[idx] = copy; else list.unshift(copy);
  saveAll(list);
  render();
  alert(`「${menu.title}」を保存しました`);
}

// 未保存の変更があるか（保存済みなら保存時点と、新規なら初期状態と比較）
function isDirty() {
  const cur = JSON.stringify(menu);
  if (menu.id != null) {
    const saved = loadAll().find(m => m.id === menu.id);
    return !saved || JSON.stringify(saved) !== cur;
  }
  const blank = newMenu();
  blank.date = menu.date;
  return JSON.stringify(blank) !== cur;
}
function confirmIfDirty() {
  return !isDirty() || confirm('未保存の変更があります。破棄して続行しますか？');
}

function loadMenu(m) {
  menu = migrate(clone(m));
  render();
  saveDraftNow();
}

// ---------- 下書き自動保存 ----------
let lastDraftJson = '';
function saveDraftNow() {
  const s = JSON.stringify(menu);
  if (s === lastDraftJson) return;
  lastDraftJson = s;
  try { localStorage.setItem(DRAFT_KEY, s); } catch {}
}
function loadDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (d && Array.isArray(d.sections)) return migrate(d);
  } catch {}
  return null;
}
function startDraftAutosave() {
  setInterval(saveDraftNow, 2000);
  window.addEventListener('beforeunload', saveDraftNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveDraftNow();
  });
}

// ---------- 保存一覧 ----------
function renderSavedList() {
  const box = $('savedList');
  let list = loadAll();

  const q = $('listSearch').value.trim().toLowerCase();
  if ($('listFilter').value === 'template') list = list.filter(m => m.isTemplate);
  if (q) list = list.filter(m =>
    (m.title || '').toLowerCase().includes(q) || (m.note || '').toLowerCase().includes(q));

  const sorters = {
    new:   (a, b) => (b.date || '').localeCompare(a.date || ''),
    old:   (a, b) => (a.date || '').localeCompare(b.date || ''),
    dist:  (a, b) => menuTotals(b).dist - menuTotals(a).dist,
    title: (a, b) => (a.title || '').localeCompare(b.title || '', 'ja'),
  };
  list.sort(sorters[$('listSort').value] || sorters.new);

  box.innerHTML = '';
  if (!list.length) {
    box.innerHTML = '<div class="empty-note">該当するメニューはありません</div>';
    return;
  }
  list.forEach(m => {
    const row = document.createElement('div');
    row.className = 'saved-item';

    const info = document.createElement('div');
    info.className = 's-info';
    const title = document.createElement('div');
    title.className = 's-title';
    title.textContent = m.title || '(無題)';
    if (m.isTemplate) title.insertAdjacentHTML('beforeend', '<span class="badge">📌 テンプレ</span>');
    if (m.log.done) title.insertAdjacentHTML('beforeend', '<span class="badge done">✓ 実施済み</span>');
    const sub = document.createElement('div');
    sub.className = 's-sub';
    sub.textContent = `${m.date} ・ ${menuTotals(m).dist.toLocaleString()}m ・ ${m.pool}mプール${m.note ? ' ・ ' + m.note : ''}`;
    info.append(title, sub);
    info.onclick = () => {
      if (!confirmIfDirty()) return;
      loadMenu(m);
      $('dlgList').close();
    };

    const dup = opBtn('複製', () => {
      if (!confirmIfDirty()) return;
      const c = clone(m);
      c.id = null; c.title = m.title + ' (コピー)'; c.log = { done: false, memo: '' };
      loadMenu(c);
      $('dlgList').close();
    });
    const tpl = opBtn('📌', () => {
      const list2 = loadAll();
      const t = list2.find(x => x.id === m.id);
      if (t) { t.isTemplate = !t.isTemplate; saveAll(list2); renderSavedList(); }
    });
    tpl.title = 'テンプレートに登録/解除';
    if (m.isTemplate) tpl.classList.add('on');
    const del = opBtn('削除', () => {
      if (!confirm(`「${m.title}」を削除しますか？`)) return;
      saveAll(loadAll().filter(x => x.id !== m.id));
      renderSavedList();
    }, true);

    row.append(info, dup, tpl, del);
    box.appendChild(row);
  });
}

// ---------- JSONエクスポート / インポート ----------
function exportAllJSON() {
  const data = { app: 'swim-menu-app', version: SCHEMA_VERSION, exported: new Date().toISOString(), menus: loadAll() };
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    `swim-menus_${new Date().toISOString().slice(0, 10)}.json`);
}
// 戻り値 {added, updated}。id一致は上書き、それ以外は追加
function importJSONText(text) {
  const data = JSON.parse(text);
  const menus = Array.isArray(data) ? data : data.menus;
  if (!Array.isArray(menus)) throw new Error('bad format');
  const list = loadAll();
  let added = 0, updated = 0;
  menus.forEach(raw => {
    if (!raw || !Array.isArray(raw.sections)) return;
    const m = migrate(clone(raw));
    if (m.id != null) {
      const i = list.findIndex(x => x.id === m.id);
      if (i >= 0) { list[i] = m; updated++; return; }
    } else {
      m.id = Date.now() + Math.floor(Math.random() * 1e6);
    }
    list.unshift(m); added++;
  });
  saveAll(list);
  return { added, updated };
}

// ---------- 共有リンク ----------
// メニューJSON → deflate圧縮 → base64url をURLフラグメントに載せる（サーバー不要）
function b64urlEncode(u8) {
  let s = '';
  u8.forEach(b => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(str);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
async function encodeShare(m) {
  const bytes = new TextEncoder().encode(JSON.stringify(m));
  if (typeof CompressionStream !== 'undefined') {
    const buf = await new Response(
      new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))
    ).arrayBuffer();
    return 'c' + b64urlEncode(new Uint8Array(buf));
  }
  return 'p' + b64urlEncode(bytes); // 古いブラウザ: 無圧縮フォールバック
}
async function decodeShare(str) {
  const tag = str[0];
  let bytes = b64urlDecode(str.slice(1));
  if (tag === 'c') {
    const buf = await new Response(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    ).arrayBuffer();
    bytes = new Uint8Array(buf);
  } else if (tag !== 'p') {
    throw new Error('unknown format');
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function shareMenu() {
  const m = clone(menu);
  m.id = null; m.isTemplate = false; m.log = { done: false, memo: '' }; delete m.updatedAt;
  const url = location.origin + location.pathname + '#d=' + await encodeShare(m);
  try {
    await navigator.clipboard.writeText(url);
    alert('共有リンクをコピーしました。\nLINEなどに貼り付けて送ってください。\n受け取った人はリンクを開くだけでこのメニューが表示されます。');
  } catch {
    prompt('このURLをコピーして共有してください', url);
  }
}
async function tryLoadShared() {
  if (!location.hash.startsWith('#d=')) return null;
  const encoded = location.hash.slice(3);
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const m = migrate(await decodeShare(encoded));
    if (!Array.isArray(m.sections)) throw new Error('bad menu');
    m.id = null;
    return m;
  } catch {
    alert('共有リンクの読み込みに失敗しました');
    return null;
  }
}
function showBanner(text) {
  $('bannerText').textContent = text;
  $('banner').hidden = false;
}

// ---------- 週間ビュー ----------
let weekOffset = 0;
function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function renderWeek() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7 + weekOffset * 7); // 月曜始まり
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + i); return d;
  });
  const todayIso = isoDate(new Date());
  const list = loadAll().filter(m => !m.isTemplate);

  $('weekRange').textContent =
    `${days[0].getMonth() + 1}/${days[0].getDate()} 〜 ${days[6].getMonth() + 1}/${days[6].getDate()}`;

  const box = $('weekDays');
  box.innerHTML = '';
  let dist = 0, time = 0, doneCount = 0, total = 0;
  const YOBI = ['月', '火', '水', '木', '金', '土', '日'];

  days.forEach((d, i) => {
    const iso = isoDate(d);
    const row = document.createElement('div');
    row.className = 'wk-day' + (iso === todayIso ? ' today' : '');

    const date = document.createElement('div');
    date.className = 'wk-date';
    date.innerHTML = `<b>${d.getMonth() + 1}/${d.getDate()}</b>（${YOBI[i]}）`;
    row.appendChild(date);

    const menus = document.createElement('div');
    menus.className = 'wk-menus';
    const dayMenus = list.filter(m => m.date === iso);
    if (!dayMenus.length) {
      menus.innerHTML = '<span class="wk-empty">－</span>';
    } else {
      dayMenus.forEach(m => {
        const t = menuTotals(m);
        dist += t.dist; time += t.time; total++;
        if (m.log.done) doneCount++;
        const chip = document.createElement('button');
        chip.className = 'wk-chip';
        chip.innerHTML = `${m.log.done ? '✓ ' : ''}<span></span><span class="d"></span>`;
        chip.children[0].textContent = m.title || '(無題)';
        chip.children[1].textContent = `${t.dist.toLocaleString()}m`;
        chip.onclick = () => {
          if (!confirmIfDirty()) return;
          loadMenu(m);
          $('dlgWeek').close();
        };
        menus.appendChild(chip);
      });
    }
    row.appendChild(menus);
    box.appendChild(row);
  });

  $('weekTotals').innerHTML =
    `<span>週間距離 <b>${dist.toLocaleString()} m</b></span>` +
    `<span>推定時間 <b>${fmtTime(time)}</b></span>` +
    `<span>実施 <b>${doneCount} / ${total}</b> 本</span>`;
}

// ---------- JPG / PDF 書き出し ----------
function renderMenuToCanvas() {
  const S = 2;            // 解像度スケール
  const W = 800, M = 40;  // 幅・余白
  const rowH = 30, secHeadH = 40, secGap = 16;
  const FONT = '"Hiragino Kaku Gothic ProN", "Hiragino Sans", sans-serif';

  let H = 130;
  menu.sections.forEach(sec => { H += secHeadH + sec.items.length * rowH + secGap; });
  H += 84;

  const canvas = document.createElement('canvas');
  canvas.width = W * S; canvas.height = H * S;
  const ctx = canvas.getContext('2d');
  ctx.scale(S, S);

  const ellipsis = (text, maxW) => {
    if (ctx.measureText(text).width <= maxW) return text;
    while (text.length && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
    return text + '…';
  };

  // 背景・ヘッダ帯
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0b6bcb'; ctx.fillRect(0, 0, W, 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px ' + FONT;
  ctx.fillText(ellipsis(menu.title || 'スイムメニュー', W - M * 2), M, 40);
  ctx.font = '14px ' + FONT;
  ctx.fillText(`${menu.date}　${menu.pool}mプール${menu.note ? '　' + menu.note : ''}`, M, 70);

  let y = 126;
  menu.sections.forEach(sec => {
    // セクション見出し
    ctx.font = 'bold 17px ' + FONT; ctx.fillStyle = '#0b6bcb';
    ctx.fillText(sec.name, M, y);
    const st = sectionTotals(sec);
    ctx.font = '13px ' + FONT; ctx.fillStyle = '#64798a'; ctx.textAlign = 'right';
    ctx.fillText(`${st.dist}m` + (st.time ? ` / ${fmtTime(st.time)}` : ''), W - M, y);
    ctx.textAlign = 'left';
    ctx.strokeStyle = '#0b6bcb'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(M, y + 8); ctx.lineTo(W - M, y + 8); ctx.stroke();
    y += secHeadH - 6;

    sec.items.forEach(it => {
      ctx.fillStyle = '#1c2b36';
      ctx.font = 'bold 15px ' + FONT;
      ctx.fillText(`${it.reps} × ${it.dist}`, M, y);
      ctx.font = '14px ' + FONT;
      ctx.fillText(`${it.type} / ${it.stroke}`, M + 120, y);
      if (it.circle) { ctx.fillStyle = '#0b6bcb'; ctx.fillText('@' + it.circle, M + 250, y); }
      if (it.note) {
        ctx.fillStyle = '#1c2b36';
        ctx.fillText(ellipsis(it.note, W - M - (M + 330) - 90), M + 330, y);
      }
      ctx.fillStyle = '#64798a'; ctx.font = '13px ' + FONT; ctx.textAlign = 'right';
      ctx.fillText(`${itemDist(it)}m`, W - M, y);
      ctx.textAlign = 'left';
      y += rowH;
    });
    y += secGap;
  });

  // 合計バー
  const t = menuTotals(menu);
  ctx.fillStyle = '#084c93'; ctx.fillRect(0, H - 64, W, 64);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 20px ' + FONT;
  ctx.fillText(`総距離 ${t.dist.toLocaleString()} m`, M, H - 25);
  ctx.fillText(`推定所要時間 ${fmtTime(t.time)}`, M + 280, H - 25);
  return canvas;
}

function exportName() {
  return `${(menu.title || 'menu').replace(/[\/\\:*?"<>|]/g, '_')}_${menu.date}`;
}
function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function exportJPG() {
  renderMenuToCanvas().toBlob(b => download(b, exportName() + '.jpg'), 'image/jpeg', 0.92);
}
async function exportPDF() {
  const canvas = renderMenuToCanvas();
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
  const jpeg = new Uint8Array(await blob.arrayBuffer());
  download(jpegToPdf(jpeg, canvas.width, canvas.height), exportName() + '.pdf');
}
// JPEG 1枚を貼ったPDFを自前で組み立てる（ライブラリ不要・日本語フォント埋め込み不要）
function jpegToPdf(jpeg, w, h) {
  const pageW = 595.28, pageH = pageW * h / w; // A4幅基準
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const push = data => {
    const b = typeof data === 'string' ? enc.encode(data) : data;
    chunks.push(b); offset += b.length;
  };
  const offsets = [];
  push('%PDF-1.4\n');
  offsets.push(offset);
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets.push(offset);
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offsets.push(offset);
  push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
  offsets.push(offset);
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  push(jpeg);
  push('\nendstream\nendobj\n');
  const content = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im1 Do\nQ\n`;
  offsets.push(offset);
  push(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);
  const xrefPos = offset;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  offsets.forEach(o => { xref += String(o).padStart(10, '0') + ' 00000 n \n'; });
  push(xref + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);
  const out = new Uint8Array(offset);
  let p = 0;
  chunks.forEach(c => { out.set(c, p); p += c.length; });
  return new Blob([out], { type: 'application/pdf' });
}

// ---------- 新規メニューダイアログ ----------
function openNewDialog() {
  const box = $('tplList');
  box.innerHTML = '';
  const templates = loadAll().filter(m => m.isTemplate);
  if (!templates.length) {
    box.innerHTML = '<div class="empty-note">テンプレートはまだありません。<br>保存一覧の 📌 ボタンで登録できます。</div>';
  } else {
    templates.forEach(t => {
      const row = document.createElement('div');
      row.className = 'saved-item';
      const info = document.createElement('div');
      info.className = 's-info';
      const title = document.createElement('div');
      title.className = 's-title';
      title.textContent = t.title || '(無題)';
      const sub = document.createElement('div');
      sub.className = 's-sub';
      sub.textContent = `${menuTotals(t).dist.toLocaleString()}m ・ ${t.pool}mプール${t.note ? ' ・ ' + t.note : ''}`;
      info.append(title, sub);
      info.onclick = () => {
        if (!confirmIfDirty()) return;
        const m = clone(t);
        m.id = null; m.isTemplate = false;
        m.date = new Date().toISOString().slice(0, 10);
        m.log = { done: false, memo: '' };
        loadMenu(m);
        $('dlgNew').close();
      };
      row.appendChild(info);
      box.appendChild(row);
    });
  }
  $('dlgNew').showModal();
}

// ---------- イベント ----------
$('menuTitle').oninput = e => { menu.title = e.target.value; };
$('menuDate').oninput  = e => { menu.date = e.target.value; };
$('poolLen').onchange  = e => { menu.pool = e.target.value; };
$('menuNote').oninput  = e => { menu.note = e.target.value; };
$('recDone').onchange  = e => { menu.log.done = e.target.checked; };
$('recMemo').oninput   = e => { menu.log.memo = e.target.value; };

$('btnAddSection').onclick = () => {
  menu.sections.push({ name: 'Main', items: [newItem()] });
  render();
};
$('btnNew').onclick = openNewDialog;
$('btnNewBlank').onclick = () => {
  if (!confirmIfDirty()) return;
  menu = newMenu();
  render();
  saveDraftNow();
  $('dlgNew').close();
};
$('btnSave').onclick = () => { saveMenu(); saveDraftNow(); };
$('btnList').onclick = () => { renderSavedList(); $('dlgList').showModal(); };
$('btnShare').onclick = shareMenu;
$('btnWeek').onclick = () => { weekOffset = 0; renderWeek(); $('dlgWeek').showModal(); };
$('btnPrint').onclick = () => window.print();
$('btnJpg').onclick = exportJPG;
$('btnPdf').onclick = exportPDF;

$('listSearch').oninput = renderSavedList;
$('listSort').onchange = renderSavedList;
$('listFilter').onchange = renderSavedList;

$('btnExportJson').onclick = exportAllJSON;
$('btnImportJson').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const r = importJSONText(await file.text());
    alert(`読み込みました（追加 ${r.added} 件 / 上書き ${r.updated} 件）`);
    renderSavedList();
  } catch {
    alert('読み込めませんでした。このアプリで書き出したJSONファイルを選んでください。');
  }
};

$('btnWeekPrev').onclick = () => { weekOffset--; renderWeek(); };
$('btnWeekNext').onclick = () => { weekOffset++; renderWeek(); };
$('btnWeekToday').onclick = () => { weekOffset = 0; renderWeek(); };

$('bannerClose').onclick = () => { $('banner').hidden = true; };

// セクション名のプリセット候補
const dl = document.createElement('datalist');
dl.id = 'secPresets';
SECTION_PRESETS.forEach(p => dl.appendChild(new Option(p, p)));
document.body.appendChild(dl);

// ---------- 起動 ----------
(async () => {
  const shared = await tryLoadShared();
  if (shared) {
    menu = shared;
    showBanner('共有されたメニューを開きました。「保存」すると自分の一覧に追加されます。');
  } else {
    const draft = loadDraft();
    if (draft) menu = draft;
  }
  render();
  saveDraftNow();
  startDraftAutosave();
})();

// アプリを開いたまま共有リンクを踏んだ場合（ハッシュ変更ではページが再読み込みされない）
window.addEventListener('hashchange', async () => {
  if (!location.hash.startsWith('#d=')) return;
  const shared = await tryLoadShared();
  if (!shared || !confirmIfDirty()) return;
  menu = shared;
  render();
  saveDraftNow();
  showBanner('共有されたメニューを開きました。「保存」すると自分の一覧に追加されます。');
});

// PWA: オフライン対応（https または localhost でのみ有効）
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
