/* ═══════════════════════════════════════════════════════
   LEARNVAULT V2 — Global JS
   ═══════════════════════════════════════════════════════ */

const API = '/api';

// ── Auth ─────────────────────────────────────────────────
const Auth = {
  getToken : ()  => localStorage.getItem('token'),
  getUser  : ()  => { try{ return JSON.parse(localStorage.getItem('user')); }catch{ return null; } },
  setAuth  : (token, user) => { localStorage.setItem('token',token); localStorage.setItem('user',JSON.stringify(user)); },
  clear    : ()  => { localStorage.removeItem('token'); localStorage.removeItem('user'); },
  isLoggedIn:()  => !!localStorage.getItem('token'),
  isAdmin  : ()  => { const u=Auth.getUser(); return u && u.role==='admin'; },
  logout   : ()  => { Auth.clear(); window.location.href='/pages/index.html'; }
};

// ── API client ───────────────────────────────────────────
const api = {
  req: async (method, ep, data=null, isForm=false) => {
    const headers = {};
    if (!isForm) headers['Content-Type']='application/json';
    if (Auth.getToken()) headers['Authorization']='Bearer '+Auth.getToken();
    const opts = { method, headers };
    if (data) opts.body = isForm ? data : JSON.stringify(data);
    const res = await fetch(API+ep, opts);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message||'Request failed');
    return json;
  },
  get:    ep      => api.req('GET',ep),
  post:   (ep,d,f)=> api.req('POST',ep,d,f),
  put:    (ep,d)  => api.req('PUT',ep,d),
  delete: ep      => api.req('DELETE',ep),
};

// ── Toast ────────────────────────────────────────────────
function showToast(msg, type='info', duration=3500) {
  let wrap = document.getElementById('toast-container');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'toast-container';
    wrap.className = 'toast-container';
    document.body.appendChild(wrap);
  }
  const icons = { success:'✓', error:'✕', info:'ℹ', warning:'⚠' };
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.innerHTML = `<span>${icons[type]||'ℹ'}</span><span>${msg}</span>`;
  wrap.appendChild(t);
  setTimeout(() => { t.style.cssText='opacity:0;transform:translateX(100%);transition:.3s'; setTimeout(()=>t.remove(),300); }, duration);
}

// ── Dark mode ────────────────────────────────────────────
function initDarkMode() {
  const saved = localStorage.getItem('theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
}
function toggleDarkMode() {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur==='dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
  const btn = document.getElementById('darkToggle');
  if (btn) btn.textContent = next==='dark' ? '☀️' : '🌙';
}

// ── Navbar ───────────────────────────────────────────────
async function renderNavbar() {
  initDarkMode(); // ensure theme is applied before rendering
  const nav  = document.getElementById('navbar');
  if (!nav) return;
  const user = Auth.getUser();
  const loggedIn = Auth.isLoggedIn();

  // Unread notifications
  let unread = 0;
  if (loggedIn) {
    try { const r = await api.get('/auth/notifications'); unread = r.unread||0; } catch {}
  }

  nav.innerHTML = `
    <a href="/pages/index.html" class="navbar-brand"><span>Learn</span>Vault</a>
    <div class="search-wrap">
      <svg class="si" width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
      <input id="gSearch" type="text" placeholder="Search documents, modules, universities…"/>
    </div>
    <div class="nav-actions">
      <a href="/pages/browse.html" class="btn btn-ghost hide-mobile" style="font-size:.85rem;">Browse</a>
      ${loggedIn ? `
        <a href="/pages/upload.html" class="btn btn-outline btn-sm">
          <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4"/></svg>
          Upload
        </a>
        ${Auth.isAdmin() ? `<a href="/pages/admin/index.html" class="btn btn-sm" style="background:#1E1B4B;color:#A5B4FC;">Admin</a>` : ''}
        <div style="position:relative">
          <button id="notifBtn" class="btn btn-ghost btn-sm" style="position:relative;">
            🔔 ${unread>0?`<span style="position:absolute;top:-2px;right:-2px;background:var(--danger);color:#fff;border-radius:50%;width:16px;height:16px;font-size:.6rem;display:flex;align-items:center;justify-content:center;">${unread>9?'9+':unread}</span>`:''}
          </button>
          <div id="notifDrop" style="display:none;position:absolute;right:0;top:calc(100%+4px);width:320px;background:var(--card);border:1px solid var(--border);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.12);z-index:300;overflow:hidden;">
            <div style="padding:.75rem 1rem;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">
              <span style="font-weight:700;font-size:.875rem;">Notifications</span>
              <button onclick="markAllRead()" style="font-size:.75rem;color:var(--primary);background:none;border:none;cursor:pointer;">Mark all read</button>
            </div>
            <div id="notifList" style="max-height:300px;overflow-y:auto;padding:.5rem 0;">
              <p style="text-align:center;padding:1.5rem;color:var(--muted);font-size:.85rem;">Loading…</p>
            </div>
          </div>
        </div>
        <div style="position:relative">
          <button id="userBtn" class="btn btn-ghost btn-sm" style="gap:.4rem;">
            <div style="width:30px;height:30px;border-radius:50%;background:linear-gradient(135deg,#4F46E5,#06B6D4);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:.85rem;">${(user?.full_name||user?.username||'U')[0].toUpperCase()}</div>
            <span class="hide-mobile" style="max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${user?.full_name||user?.username}</span>
          </button>
          <div id="userMenu" style="display:none;position:absolute;right:0;top:calc(100%+4px);background:var(--card);border:1px solid var(--border);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.12);min-width:180px;overflow:hidden;z-index:300;">
            <a href="/pages/dashboard.html" class="menu-item">📊 Dashboard</a>
            <a href="/pages/dashboard.html#bookmarks" class="menu-item">🔖 Bookmarks</a>
            <hr style="border:none;border-top:1px solid var(--border)"/>
            <button onclick="Auth.logout()" class="menu-item" style="color:var(--danger);width:100%;text-align:left;background:none;border:none;cursor:pointer;font-family:inherit;">🚪 Logout</button>
          </div>
        </div>
      ` : `
        <button class="btn btn-ghost btn-sm" onclick="showLoginModal()">Sign In</button>
        <button class="btn btn-primary btn-sm" onclick="showRegisterModal()">Sign Up</button>
      `}
      <button id="darkToggle" onclick="toggleDarkMode()" class="btn btn-ghost btn-sm" style="font-size:1rem;">
        ${(localStorage.getItem('theme')||'light')==='dark'?'☀️':'🌙'}
      </button>
    </div>
  `;

  // Search
  const gs = document.getElementById('gSearch');
  if (gs) gs.addEventListener('keydown', e => {
    if (e.key==='Enter' && gs.value.trim())
      window.location.href=`/pages/browse.html?search=${encodeURIComponent(gs.value.trim())}`;
  });

  // User menu
  const userBtn  = document.getElementById('userBtn');
  const userMenu = document.getElementById('userMenu');
  if (userBtn) {
    userBtn.addEventListener('click', e => { e.stopPropagation(); userMenu.style.display = userMenu.style.display==='none'?'block':'none'; });
    document.addEventListener('click', ()=>{ if(userMenu) userMenu.style.display='none'; });
  }

  // Notifications
  const notifBtn  = document.getElementById('notifBtn');
  const notifDrop = document.getElementById('notifDrop');
  if (notifBtn) {
    notifBtn.addEventListener('click', async e => {
      e.stopPropagation();
      const open = notifDrop.style.display!=='none';
      notifDrop.style.display = open ? 'none' : 'block';
      if (!open) loadNotifications();
    });
    document.addEventListener('click', ()=>{ if(notifDrop) notifDrop.style.display='none'; });
  }
}

async function loadNotifications() {
  const list = document.getElementById('notifList');
  if (!list) return;
  try {
    const res = await api.get('/auth/notifications');
    if (!res.notifications.length) { list.innerHTML='<p style="text-align:center;padding:1.5rem;color:var(--muted);font-size:.85rem;">No notifications</p>'; return; }
    list.innerHTML = res.notifications.map(n=>`
      <div style="padding:.65rem 1rem;border-bottom:1px solid var(--border);${n.is_read?'':'background:var(--primary-light)'}">
        <div style="font-size:.8rem;font-weight:600;">${n.title}</div>
        <div style="font-size:.75rem;color:var(--muted);margin-top:.15rem;">${n.message||''}</div>
      </div>
    `).join('');
  } catch { list.innerHTML='<p style="text-align:center;padding:1rem;color:var(--muted);">Failed to load</p>'; }
}

async function markAllRead() {
  try { await api.put('/auth/notifications/read-all'); loadNotifications(); } catch {}
}

// ── Auth Modals ──────────────────────────────────────────
function showLoginModal() {
  const m = createModal(`
    <h2 style="font-size:1.4rem;margin-bottom:.25rem">Welcome back</h2>
    <p style="color:var(--muted);font-size:.875rem;margin-bottom:1.25rem">Sign in to your account</p>
    <div class="form-group"><label class="form-label">Email</label><input type="email" class="form-input" id="li-email" placeholder="your@email.com"/></div>
    <div class="form-group"><label class="form-label">Password</label><input type="password" class="form-input" id="li-pwd" placeholder="••••••••"/></div>
    <button class="btn btn-primary btn-block" id="li-btn" onclick="doLogin()" style="padding:.75rem;margin-bottom:.75rem;">Sign In</button>
    <div style="text-align:center;font-size:.85rem;color:var(--muted);">
      <a href="/pages/forgot-password.html" style="color:var(--primary);">Forgot password?</a>
      &nbsp;·&nbsp; No account? <a href="#" onclick="closeModal();showRegisterModal();" style="color:var(--primary);font-weight:600;">Sign up</a>
    </div>
  `);
  document.getElementById('li-pwd').addEventListener('keydown', e => { if(e.key==='Enter') doLogin(); });
}

async function doLogin() {
  const btn=document.getElementById('li-btn'); btn.textContent='Signing in…'; btn.disabled=true;
  try {
    const r = await api.post('/auth/login',{ email:document.getElementById('li-email').value, password:document.getElementById('li-pwd').value });
    Auth.setAuth(r.token,r.user); closeModal(); showToast('Welcome back, '+r.user.full_name+'!','success');
    setTimeout(()=>window.location.reload(),400);
  } catch(err) { showToast(err.message,'error'); btn.textContent='Sign In'; btn.disabled=false; }
}

function showRegisterModal() {
  createModal(`
    <h2 style="font-size:1.4rem;margin-bottom:.25rem">Create account</h2>
    <p style="color:var(--muted);font-size:.875rem;margin-bottom:1.25rem">Join thousands of students</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem">
      <div class="form-group"><label class="form-label">Full Name</label><input type="text" class="form-input" id="rg-name" placeholder="John Doe"/></div>
      <div class="form-group"><label class="form-label">Username</label><input type="text" class="form-input" id="rg-uname" placeholder="johndoe"/></div>
    </div>
    <div class="form-group"><label class="form-label">Email</label><input type="email" class="form-input" id="rg-email" placeholder="your@email.com"/></div>
    <div class="form-group"><label class="form-label">Password</label><input type="password" class="form-input" id="rg-pwd" placeholder="Min. 6 characters"/></div>
    <div class="form-group">
      <label class="form-label">University <span style="color:var(--muted);font-weight:400">(optional)</span></label>
      <select class="form-select" id="rg-uni" onchange="loadCollegesModal(this.value)"><option value="">Select university…</option></select>
    </div>
    <div class="form-group" id="rg-col-wrap" style="display:none">
      <label class="form-label">College</label>
      <select class="form-select" id="rg-col" onchange="loadCoursesModal(this.value)"><option value="">Select college…</option></select>
    </div>
    <div class="form-group" id="rg-cr-wrap" style="display:none">
      <label class="form-label">Course</label>
      <select class="form-select" id="rg-cr"><option value="">Select course…</option></select>
    </div>
    <button class="btn btn-primary btn-block" id="rg-btn" onclick="doRegister()" style="padding:.75rem;margin-top:.25rem;">Create Account</button>
    <p style="text-align:center;margin-top:.75rem;font-size:.85rem;color:var(--muted);">
      Already have an account? <a href="#" onclick="closeModal();showLoginModal();" style="color:var(--primary);font-weight:600;">Sign in</a>
    </p>
  `,'modal-lg');
  loadUniversitiesModal();
}

async function loadUniversitiesModal() {
  try {
    const r = await api.get('/universities');
    const sel = document.getElementById('rg-uni');
    if(sel) r.universities.forEach(u=>sel.innerHTML+=`<option value="${u.id}">${u.name} (${u.short_name})</option>`);
  } catch {}
}
async function loadCollegesModal(uniId) {
  if (!uniId) { document.getElementById('rg-col-wrap').style.display='none'; return; }
  try {
    const r = await api.get(`/universities/${uniId}/colleges`);
    const sel = document.getElementById('rg-col');
    sel.innerHTML='<option value="">Select college…</option>';
    r.colleges.forEach(c=>sel.innerHTML+=`<option value="${c.id}">${c.name} (${c.short_name})</option>`);
    document.getElementById('rg-col-wrap').style.display='block';
  } catch {}
}
async function loadCoursesModal(colId) {
  if (!colId) { document.getElementById('rg-cr-wrap').style.display='none'; return; }
  try {
    const r = await api.get(`/colleges/${colId}/courses`);
    const sel = document.getElementById('rg-cr');
    sel.innerHTML='<option value="">Select course…</option>';
    r.courses.forEach(c=>sel.innerHTML+=`<option value="${c.id}">${c.name}</option>`);
    document.getElementById('rg-cr-wrap').style.display='block';
  } catch {}
}

async function doRegister() {
  const btn=document.getElementById('rg-btn'); btn.textContent='Creating…'; btn.disabled=true;
  try {
    const r = await api.post('/auth/register',{
      full_name: document.getElementById('rg-name').value,
      username:  document.getElementById('rg-uname').value,
      email:     document.getElementById('rg-email').value,
      password:  document.getElementById('rg-pwd').value,
      university_id: document.getElementById('rg-uni')?.value||null,
      college_id:    document.getElementById('rg-col')?.value||null,
      course_id:     document.getElementById('rg-cr')?.value||null,
    });
    Auth.setAuth(r.token,r.user); closeModal(); showToast('Account created!','success');
    setTimeout(()=>window.location.reload(),400);
  } catch(err) { showToast(err.message,'error'); btn.textContent='Create Account'; btn.disabled=false; }
}

// ── Modal helpers ────────────────────────────────────────
function createModal(html, extraClass='') {
  closeModal();
  const bd = document.createElement('div');
  bd.className='modal-backdrop'; bd.id='globalModal';
  bd.innerHTML=`<div class="modal ${extraClass}" onclick="event.stopPropagation()">
    <button class="modal-close" onclick="closeModal()">✕</button>
    ${html}
  </div>`;
  bd.addEventListener('click',closeModal);
  document.body.appendChild(bd);
  return bd;
}
function closeModal() { const m=document.getElementById('globalModal'); if(m) m.remove(); }

// ── Helpers ──────────────────────────────────────────────
const getFileIcon = type => ({ PDF:'📄',DOC:'📝',DOCX:'📝',PPT:'📊',PPTX:'📊',XLS:'📈',XLSX:'📈',TXT:'📋',ZIP:'🗜️' }[type?.toUpperCase()]||'📄');
const renderStars = r => { const n=Math.round(parseFloat(r)||0); return '★'.repeat(n)+'☆'.repeat(5-n); };
const formatSize  = b => !b?'N/A':b<1024?b+'B':b<1048576?(b/1024).toFixed(1)+'KB':(b/1048576).toFixed(1)+'MB';
const formatDate  = d => new Date(d).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
const formatNum   = n => n>=1e6?(n/1e6).toFixed(1)+'M':n>=1000?(n/1000).toFixed(1)+'K':String(n||0);

function renderDocCard(doc) {
  return `
  <a href="/pages/document.html?id=${doc.id}" class="doc-card">
    <div class="doc-card-preview">
      <span>${getFileIcon(doc.file_type)}</span>
      <span class="doc-type-badge">${(doc.document_type||'other').replace('_',' ')}</span>
      ${doc.is_verified?'<span class="verified-badge">✓ Verified</span>':''}
    </div>
    <div class="doc-card-body">
      <h3 class="doc-card-title">${doc.title}</h3>
      <div class="doc-card-meta">
        ${doc.module_name?`<span>📖 ${doc.module_name}</span>`:''}
        ${doc.university_short?`<span>🎓 ${doc.university_short}</span>`:''}
        ${doc.course_name?`<span>📚 ${doc.course_name}</span>`:''}
      </div>
      <div style="margin-top:.45rem;display:flex;align-items:center;gap:.35rem;">
        <span class="stars" style="font-size:.8rem;">${renderStars(doc.avg_rating)}</span>
        <span style="font-size:.72rem;color:var(--muted)">(${doc.rating_count||0})</span>
      </div>
    </div>
    <div class="doc-card-footer">
      <span>👤 ${doc.full_name||doc.username||'—'}</span>
      <span>⬇ ${doc.downloads||0}</span>
    </div>
  </a>`;
}

// Menu item style (injected as CSS)
const menuItemCSS = document.createElement('style');
menuItemCSS.textContent=`.menu-item{display:flex;align-items:center;gap:.5rem;padding:.65rem 1rem;font-size:.875rem;color:var(--text);text-decoration:none;transition:.15s;cursor:pointer;}.menu-item:hover{background:var(--bg);}`;
document.head.appendChild(menuItemCSS);

initDarkMode();
