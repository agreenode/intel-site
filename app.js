'use strict';
/* 拾光情报站 — 数据优先读 data.json；代码仓库不含情报数据，兜底为空 */
/* status: ok=已核实OK(绿) pending=待核实(黄) bad=核实不行(红) */
const FALLBACK = {"deals":[],"updated":null};
const CATS = ['全部', 'AI模型', '视频生成', '免费域名', '邮箱', '节点VPS', '建站工具'];
const STATUS = { ok: '🟢 已核实OK', pending: '🟡 待核实', bad: '🔴 核实不行' };
const state = { deals: [], updated: '', cat: '全部', q: '', sort: 'hot', status: 'all',
  votes: load('intel-votes', {}) };
const $ = s => document.querySelector(s);

function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
const statusOf = d => STATUS[d.status] ? d.status : (d.verified ? 'ok' : 'pending');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function init() {
  let data = null;
  try {
    const r = await fetch('data.json?v='+Date.now(), { cache: 'no-cache' });
    if (r.ok) data = await r.json();
  } catch {}
  if (!data || !Array.isArray(data.deals)) data = FALLBACK;
  state.deals = data.deals || [];
  state.updated = data.updated || '';
  buildCats(); buildStats(); bind(); render();
  $('#footUpdated').textContent = state.updated ? `数据更新于 ${state.updated} · 共 ${state.deals.length} 条情报` : '';
}

function buildCats() {
  $('#cats').innerHTML = CATS.map(c => {
    const n = c === '全部' ? state.deals.length : state.deals.filter(d => d.cat === c).length;
    return `<button class="cat${c === state.cat ? ' on' : ''}" data-cat="${c}" role="tab">${c} ${n}</button>`;
  }).join('');
  document.querySelectorAll('.cat').forEach(b => b.onclick = () => {
    state.cat = b.dataset.cat;
    document.querySelectorAll('.cat').forEach(x => x.classList.toggle('on', x === b));
    render();
  });
}

function buildStats() {
  const d = state.deals;
  const count = s => d.filter(x => statusOf(x) === s).length;
  const items = [
    [d.length, '条情报在架', ''],
    [count('ok'), '🟢 已核实OK', 'stat-ok'],
    [count('pending'), '🟡 待核实', 'stat-pending'],
    [count('bad'), '🔴 核实不行', 'stat-bad'],
  ];
  $('#stats').innerHTML = items.map(([n, s, c]) => `<div class="stat ${c}"><b>${n}</b><span>${s}</span></div>`).join('');
}

function filtered() {
  const q = state.q.trim().toLowerCase();
  let list = state.deals.filter(d =>
    (state.cat === '全部' || d.cat === state.cat) &&
    (state.status === 'all' || statusOf(d) === state.status) &&
    (!q || `${d.name} ${d.benefit} ${d.desc} ${d.cat} ${(d.badges || []).join(' ')} ${d.tags || ''} ${STATUS[statusOf(d)]}`.toLowerCase().includes(q)));
  const good = d => (state.votes[d.id]?.good || 0);
  const sorters = {
    hot: (a, b) => (b.hot || 0) - (a.hot || 0),
    new: (a, b) => (b.verified || '').localeCompare(a.verified || ''),
    name: (a, b) => a.name.localeCompare(b.name, 'zh'),
    votes: (a, b) => good(b) - good(a) || (b.hot || 0) - (a.hot || 0),
  };
  return list.sort(sorters[state.sort] || sorters.hot);
}

function card(d, i) {
  const v = state.votes[d.id] || {};
  const st = statusOf(d);
  const badges = `<span class="badge status status-${st}">${STATUS[st]}${d.verified ? ` · ${esc(d.verified)}` : ''}</span>` +
    (d.badges || []).map(b => `<span class="badge">${esc(b)}</span>`).join('');
  return `<article class="card card-${st}" style="animation-delay:${Math.min(i * 40, 400)}ms">
    <div class="card-top"><span class="avatar">${esc(d.name.slice(0, 1))}</span>
      <h3>${esc(d.name)}</h3><span class="cat-tag">${esc(d.cat)}</span></div>
    <p class="benefit">${esc(d.benefit)}</p>
    <p class="desc">${esc(d.desc)}</p>
    <div class="badges">${badges}</div>
    <div class="card-foot">
      <button class="vote${v.mine === 'good' ? ' on-good' : ''}" data-vote="good" data-id="${esc(d.id)}">✓ 还能用 ${v.good || ''}</button>
      <button class="vote${v.mine === 'bad' ? ' on-bad' : ''}" data-vote="bad" data-id="${esc(d.id)}">✕ 已失效 ${v.bad || ''}</button>
      <a class="go" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">直达官网 →</a>
    </div></article>`;
}

function render() {
  const list = filtered();
  $('#grid').innerHTML = list.map(card).join('');
  $('#empty').hidden = list.length > 0;
  $('#resultLine').textContent = `共 ${list.length} 条${state.cat !== '全部' ? ` · ${state.cat}` : ''}${state.status !== 'all' ? ` · ${STATUS[state.status]}` : ''}${state.q ? ` · 搜索「${state.q}」` : ''}`;
  document.querySelectorAll('[data-vote]').forEach(b => b.onclick = () => vote(b.dataset.id, b.dataset.vote));
}

function vote(id, kind) {
  const v = state.votes[id] || { good: 0, bad: 0, mine: null };
  if (v.mine === kind) { v[kind] = Math.max(0, v[kind] - 1); v.mine = null; }
  else {
    if (v.mine) v[v.mine] = Math.max(0, v[v.mine] - 1);
    v[kind]++; v.mine = kind;
  }
  state.votes[id] = v;
  save('intel-votes', state.votes);
  render();
}

function bind() {
  const search = $('#search');
  search.addEventListener('input', () => { state.q = search.value; render(); });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && document.activeElement !== search) { e.preventDefault(); search.focus(); }
  });
  $('#sort').onchange = e => { state.sort = e.target.value; render(); };
  $('#statusFilter').onchange = e => { state.status = e.target.value; render(); };
  $('#resetBtn').onclick = () => {
    state.q = ''; search.value = ''; state.cat = '全部'; state.status = 'all';
    $('#statusFilter').value = 'all'; buildCats(); render();
  };
  const btn = $('#themeBtn');
  const paint = () => btn.textContent = document.documentElement.dataset.theme === 'dark' ? '☀️ 浅色' : '🌙 深色';
  paint();
  btn.onclick = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try{localStorage.setItem('intel-theme',next)}catch{} paint();
  };
}

init();
