'use strict';
/* 拾光情报站 — 数据读 data.json（不进 GitHub）；status: ok 绿 / pending 黄 / bad 红 */
const CATS = ['全部', 'AI模型', '视频生成', '免费域名', '邮箱', '节点VPS', '建站工具', '搜索API', 'eSIM', '银行卡'];
let deals = [], cat = '全部', query = '';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const votes = () => { try { return JSON.parse(localStorage.getItem('votes') || '{}'); } catch { return {}; } };
const favs = () => { try { return JSON.parse(localStorage.getItem('favs') || '{}'); } catch { return {}; } };
const CAT_ICON = {'AI模型':'🤖','视频生成':'🎬','免费域名':'🌐','邮箱':'📧','节点VPS':'🖥️','建站工具':'🧰','搜索API':'🔍','eSIM':'📶','银行卡':'💳'};

function card(d) {
  const v = votes()[d.id];
  const badges = (d.badges || []).map(b => `<span class="badge">${esc(b)}</span>`).join('');
  const state = d.status === 'ok' && d.verified ? `验证于 ${esc(d.verified)}`
    : d.status === 'bad' ? '已失效' : '待核实';
  const meta = `${d.listed ? `上架 ${esc(d.listed)} · ` : ''}${state}`;
  return `<article class="card reveal"><button type="button" class="fav ${favs()[d.id] ? 'on' : ''}" data-fav="${esc(d.id)}" aria-label="收藏">${favs()[d.id] ? '★' : '☆'}</button>
    <div class="card-head"><span class="sdot ${esc(d.status || 'pending')}"></span>
      <h3>${CAT_ICON[d.cat] || '✦'} ${esc(d.name)}</h3>${(d.hot||0)>=90?'<span class="hot-tag">热门</span>':''}<span class="cat-tag">${esc(d.cat || '')}</span></div>
    <div class="benefit">${esc(d.benefit || '')}</div>
    <p class="desc">${esc(d.desc || '')}</p>
    ${badges ? `<div class="badges">${badges}</div>` : ''}
    <div class="reg reg-${esc(d.reg || 'none')}">${d.reg === 'ok' ? '✅ 已注册' : d.reg === 'fail' ? '❌ 注册失败' : '⚪ 未注册'}${d.regNote && d.reg !== 'none' ? ` · ${esc(d.regNote)}` : ''}</div>
    <div class="card-foot"><span>${meta}</span>
      <button type="button" class="vote ${v ? 'on' : ''}" data-vote="${esc(d.id)}">✅ 还能用${v ? ' · 已投' : ''}</button>
      <a class="open" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">去看看 →</a>
    </div></article>`;
}

function renderCats() {
  $('cats').innerHTML = CATS.map(c => {
    const n = c === '全部' ? deals.length : deals.filter(d => d.cat === c).length;
    return `<button type="button" class="cat ${c === cat ? 'on' : ''}" data-cat="${c}">${CAT_ICON[c] || '🧺'} ${c}<span class="n">${n}</span></button>`;
  }).join('');
}

function render() {
  const q = query.trim().toLowerCase();
  const match = d => (!q || [d.name, d.desc, d.benefit, d.cat, d.tags, ...(d.badges || [])]
    .join(' ').toLowerCase().includes(q));
  const hot = [...deals].filter(match)
    .sort((a, b) => (b.verified || '').localeCompare(a.verified || '') || (b.hot || 0) - (a.hot || 0))
    .slice(0, 6);
  $('hotGrid').innerHTML = hot.map(card).join('');
  let list = deals.filter(d => (cat === '全部' || d.cat === cat) && match(d));
  if ($('onlyOk').checked) list = list.filter(d => d.status === 'ok');
  if ($('onlyFav').checked) list = list.filter(d => favs()[d.id]);
  const sort = $('sort').value;
  list.sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name, 'zh')
    : sort === 'listed' ? (b.listed || '').localeCompare(a.listed || '') || (b.hot || 0) - (a.hot || 0)
    : sort === 'verified' ? (b.verified || '').localeCompare(a.verified || '')
    : (b.hot || 0) - (a.hot || 0));
  $('grid').innerHTML = list.map(card).join('');
  $('empty').hidden = list.length > 0;
  $('resultN').textContent = `共 ${list.length} 条`;
  $('listTitle').textContent = cat === '全部' ? '全部情报' : cat;
}

async function load() {
  try {
    const r = await fetch('data.json?v=' + Date.now(), { cache: 'no-cache' });
    const data = await r.json();
    deals = data.deals || [];
    $('statDate').textContent = data.updated || '—';
    $('footDate').textContent = data.updated ? `数据更新于 ${data.updated}` : '';
  } catch { deals = []; }
  $('statTotal').textContent = deals.length;
  $('statOk').textContent = deals.filter(d => d.status === 'ok').length;
  const okN = deals.filter(d => d.status === 'ok').length;
  const pendN = deals.filter(d => d.status === 'pending').length;
  const top = [...deals].sort((a,b)=>(b.hot||0)-(a.hot||0))[0];
  $('summaryText').textContent = `在架 ${deals.length} 条情报，其中 ${okN} 条已亲自验证可用、${pendN} 条待核实。` +
    (top ? `当前最热门的是 ${top.name}（${top.benefit || ''}）。` : '');
  renderCats(); render();
}

$('search').addEventListener('input', e => { query = e.target.value; render(); });
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== $('search')) { e.preventDefault(); $('search').focus(); }
});
$('cats').addEventListener('click', e => {
  const b = e.target.closest('[data-cat]'); if (!b) return;
  cat = b.dataset.cat; renderCats(); render();
});
$('onlyOk').addEventListener('change', render);
$('onlyFav').addEventListener('change', render);
$('sort').addEventListener('change', render);
document.addEventListener('click', e => {
  const f = e.target.closest('[data-fav]');
  if (f) { const v = favs(); const id = f.dataset.fav;
    v[id] = !v[id]; if (!v[id]) delete v[id];
    localStorage.setItem('favs', JSON.stringify(v)); render(); return; }
  const b = e.target.closest('[data-vote]'); if (!b) return;
  const v = votes(); const id = b.dataset.vote;
  v[id] = !v[id]; if (!v[id]) delete v[id];
  localStorage.setItem('votes', JSON.stringify(v)); render();
});
const themeBtn = $('themeBtn');
const syncTheme = () => themeBtn.textContent =
  document.documentElement.dataset.theme === 'dark' ? '☀️ 白天' : '🌙 夜间';
themeBtn.addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : '';
  localStorage.setItem('theme', dark ? 'dark' : 'light'); syncTheme();
});
syncTheme();
load();

$('copyTpl').addEventListener('click', async () => {
  const tpl = '名称：\n链接：\n免费额度：\n是否绑卡/手机号：\n备注：';
  try { await navigator.clipboard.writeText(tpl); $('copyTpl').textContent = '已复制 ✓'; }
  catch { $('copyTpl').textContent = '复制失败，请手动整理'; }
  setTimeout(() => $('copyTpl').textContent = '复制投稿模板', 2000);
});
addEventListener('scroll', () => $('toTop').classList.toggle('show', scrollY > 600), { passive: true });
$('toTop').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
