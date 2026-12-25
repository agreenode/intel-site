const INVENTORY = __INVENTORY__;
const ALLOWED_EMAIL = 'andreyundt2026@outlook.com';
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
async function sha(s){ return b64(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function pbkdf2(pw, salt){
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({name:'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash:'SHA-256'}, key, 256));
}
async function sign(env, payload){
  const secret = await env.AUTH.get('session_secret');
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), {name:'HMAC', hash:'SHA-256'}, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(payload)));
}
async function makeCookie(env, remember){
  const days = remember ? 30 : 1;
  const exp = Date.now() + days*864e5;
  const payload = `${ALLOWED_EMAIL}.${exp}`;
  const sig = await sign(env, payload);
  const val = btoa(payload).replaceAll('=','') + '.' + sig;
  return `session=${val}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${days*86400}`;
}
async function authed(env, req){
  const m = (req.headers.get('Cookie')||'').match(/session=([^;]+)/);
  if(!m) return false;
  const [p, sig] = m[1].split('.');
  if(!p || !sig) return false;
  let payload; try { payload = atob(p); } catch { return false; }
  const [email, exp] = payload.split('.');
  if(email !== ALLOWED_EMAIL || +exp < Date.now()) return false;
  return (await sign(env, payload)) === sig;
}
const page = (title, body) => new Response(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · 拾光情报站</title><style>
body{font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#f4f6f1;color:#1d2a1e;margin:0}
.wrap{max-width:880px;margin:0 auto;padding:28px 18px}
a{color:#1e7a46}h1{font-size:26px}.card{background:#fff;border:1px solid #dde5d8;border-radius:14px;padding:16px 18px;margin:12px 0}
.badge{display:inline-block;padding:2px 10px;border-radius:99px;font-size:12px;margin-left:8px}
.ok{background:#e2f4e6;color:#14713c}.fail{background:#fde8e8;color:#b3261e}.pend{background:#fff3d6;color:#8a6100}
.meta{color:#6b7a6c;font-size:13px;margin-top:4px}.detail{margin-top:8px;line-height:1.6}
input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #ccd6c8;border-radius:10px;margin:8px 0;font-size:16px}
button{background:#1e7a46;color:#fff;border:0;padding:12px 22px;border-radius:10px;font-size:16px;cursor:pointer}
.login{max-width:380px;margin:12vh auto}.err{color:#b3261e}.row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
label.chk{display:flex;gap:8px;align-items:center;margin:10px 0}label.chk input{width:auto;margin:0}
</style></head><body><div class="wrap">${body}</div></body></html>`,
  {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});

function loginPage(err=''){
  return page('登录', `<div class="login card"><h1>🔐 注册清单</h1>
  <p class="meta">用 Outlook 邮箱登录后查看已注册的羊毛清单。</p>
  ${err?`<p class="err">${err}</p>`:''}
  <form method="POST" action="/list/login">
    <input name="email" type="email" placeholder="Outlook 邮箱" value="${ALLOWED_EMAIL}" required>
    <input name="password" type="password" placeholder="密码" required>
    <label class="chk"><input type="checkbox" name="remember" value="1"> 30 天内保持登录</label>
    <button type="submit">登录</button>
  </form><p class="meta">不勾选则登录保持 1 天。<a href="https://intel.ainodehub.eu.cc/">← 返回情报站</a></p></div>`);
}
function setupPage(token, err=''){
  return page('设置密码', `<div class="login card"><h1>设置登录密码</h1>
  <p class="meta">首次使用，为 ${ALLOWED_EMAIL} 设置清单登录密码。</p>
  ${err?`<p class="err">${err}</p>`:''}
  <form method="POST" action="/list/setup">
    <input type="hidden" name="token" value="${token}">
    <input name="password" type="password" placeholder="新密码（至少8位）" required minlength="8">
    <input name="password2" type="password" placeholder="再输一次" required minlength="8">
    <button type="submit">保存并登录</button>
  </form></div>`);
}
function listPage(){
  const label = {ok:['✅ 注册成功','ok'], fail:['⚠️ 已注册·异常','fail'], pending:['⏳ 待确认','pend']};
  const cards = INVENTORY.items.map(x=>{
    const [t,c] = label[x.status] || label.pending;
    return `<div class="card"><div class="row"><strong>${x.name}</strong><span><span class="meta">${x.cat} · ${x.date}</span><span class="badge ${c}">${t}</span></span></div>
    <div class="meta">账号：${x.account}</div><div class="detail">${x.detail}</div></div>`;
  }).join('');
  return page('注册清单', `<div class="row"><h1>🧾 注册清单</h1><span><a href="https://intel.ainodehub.eu.cc/">情报站</a> · <a href="/list/logout">退出登录</a></span></div>
  <p class="meta">仅列出已经注册过的项目，共 ${INVENTORY.items.length} 项 · 更新于 ${INVENTORY.updated}</p>${cards}`);
}
export default {
  async fetch(req, env){
    const url = new URL(req.url); url.pathname = url.pathname.replace(/^\/list(?=\/|$)/,'') || '/';
    if(url.pathname === '/setup'){
      const token = await env.AUTH.get('setup_token');
      if(!token) return page('已设置','<div class="login card"><h1>密码已设置</h1><p><a href="/list">去登录</a></p></div>');
      if(req.method === 'GET'){
        if(url.searchParams.get('token') !== token) return new Response('Forbidden',{status:403});
        return setupPage(token);
      }
      const f = await req.formData();
      if(f.get('token') !== token) return new Response('Forbidden',{status:403});
      const pw = String(f.get('password')||''), pw2 = String(f.get('password2')||'');
      if(pw.length < 8 || pw !== pw2) return setupPage(token,'两次密码不一致或太短');
      const salt = crypto.randomUUID();
      await env.AUTH.put('pw', JSON.stringify({salt, hash: await pbkdf2(pw, salt)}));
      await env.AUTH.delete('setup_token');
      return new Response(null,{status:302,headers:{Location:'/list', 'Set-Cookie': await makeCookie(env,true)}});
    }
    if(url.pathname === '/login' && req.method === 'POST'){
      const f = await req.formData();
      const email = String(f.get('email')||'').trim().toLowerCase();
      const pw = String(f.get('password')||'');
      const rec = await env.AUTH.get('pw');
      if(!rec) return loginPage('尚未设置密码，请用首次设置链接');
      const {salt, hash} = JSON.parse(rec);
      if(email !== ALLOWED_EMAIL || (await pbkdf2(pw, salt)) !== hash) return loginPage('邮箱或密码不对');
      return new Response(null,{status:302,headers:{Location:'/list', 'Set-Cookie': await makeCookie(env, f.get('remember')==='1')}});
    }
    if(url.pathname === '/logout'){
      return new Response(null,{status:302,headers:{Location:'/list', 'Set-Cookie':'session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'}});
    }
    if(!(await authed(env, req))) return loginPage();
    return listPage();
  }
};
