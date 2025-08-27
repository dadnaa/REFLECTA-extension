
function $(id){return document.getElementById(id);}
async function send(type, payload={}){ return await chrome.runtime.sendMessage(Object.assign({type}, payload)); }

const authPanel = document.getElementById("authPanel");
let profile = null;

function authView(){ authPanel.innerHTML = `
  <div style="display:flex;flex-direction:column;gap:8px;">
    <div style="font-weight:700;font-size:14px">Welcome</div>
    <div style="color:var(--muted);font-size:13px">Sign in to sync your progress — or continue as guest.</div>
    <div class="auth-forms">
      <input id="nameInput" type="text" placeholder="username" />
       <input id="nameInput" type="password" placeholder="password" />
             <div style="margin-top:6px;color:var(--muted);font-size:12px;display:flex;justify-content:end; text-decoration:underline;">forget password?</div>

      <div style="display:flex;gap:8px;">
        <button id="signinBtn" class="btn primary">Sign In</button>

      </div>
      <div style="margin-top:6px;color:var(--muted);font-size:12px">don't have an account?<a style="text-decoration:underline;">sign up</a></div>
    </div>
  </div>
`;
  $("signinBtn").addEventListener("click", async ()=>{ const v=$("nameInput").value.trim()||"dadna"; await send("LOGIN", {username:v}); refreshAll(); });
  $("guestBtn").addEventListener("click", async ()=>{ await send("LOGOUT"); refreshAll(); });
}

function setupDashboardEvents() {
  const verifyBtn = document.getElementById("verifyBtn");
  if (verifyBtn) {
    verifyBtn.addEventListener("click", async () => {
      const store = await chrome.storage.local.get(['points', 'leaderboard']);
      let points = Number.isFinite(store.points) ? store.points : 0;
      let leaderboard = Array.isArray(store.leaderboard) ? store.leaderboard : DEFAULT_LEADERBOARD.slice();
      
      points += 5;
      const idx = leaderboard.findIndex(x => x.name === 'dadna');
      if (idx >= 0) {
        leaderboard[idx].score = points;
        leaderboard[idx].badge = currentBadge(points);
      } else {
        leaderboard.push({ name: 'dadna', score: points, badge: currentBadge(points) });
      }
      leaderboard.sort((a,b) => b.score - a.score);
      
      document.getElementById("points").textContent = points;
      document.getElementById("badge").textContent = currentBadge(points);
      renderLeaderboard(leaderboard);
      await chrome.storage.local.set({ points, leaderboard });
    });
  }

  const resetBtn = document.getElementById("resetBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", async () => {
      const points = 0;
      const leaderboard = DEFAULT_LEADERBOARD.slice();
      document.getElementById("points").textContent = points;
      document.getElementById("badge").textContent = currentBadge(points);
      renderLeaderboard(leaderboard);
      await chrome.storage.local.set({ points, leaderboard });
    });
  }
}

function dashboardView(){ 
  const name = profile.loggedIn ? profile.user : "Guest"; 
  authPanel.innerHTML = `
  <div style="display:flex;flex-direction:column;gap:8px;">
    
   
     <div class="card">
        <div class="card-title">Your Rewards</div>
        <div >
          <div class="stat">
            <div class="stat-num1" id="points">0</div>
            <div class="stat-label">Truth Points</div>
          </div>
          <div class="stat">
            <div class="stat-num" id="badge">—</div>
            <div class="stat-label">Badge</div>
          </div>
        </div>
      <!--  <div class="row">
          <button id="verifyBtn" class="btn">Verify (demo)</button>
          <button id="resetBtn" class="btn btn-ghost">Reset</button>
        </div> -->
        
      </div>
      <div style="display:flex;justify-content:end;align-items:center">
      <div style="text-align:right ;display:flex;justify-content:end">
        <button id="signoutBtn" class="btn ghost">${profile.loggedIn ? "Sign out" : "Sign in"}</button>
      </div>
    </div>
  </div>
`; 
  if(profile.loggedIn){ 
    $("signoutBtn").addEventListener("click", async ()=>{ await send("LOGOUT"); refreshAll(); }); 
  } else { 
    $("signoutBtn").addEventListener("click", ()=>{ authView(); }); 
  } 
  renderProfileBadges(); 
  setupDashboardEvents(); 
}

function renderProfileBadges(){ const el = $("pBadges"); if(!el) return; el.innerHTML = ""; 
  (profile.badges||[]).forEach(b=>{ const s = document.createElement("span"); s.className="badge-chip"; s.textContent=b; el.appendChild(s); }); }

function fakeDomainRating(domain) {
  const map = {
    'bbc.com': ['⭐ Trusted', 'ok'],
    'reuters.com': ['⭐ Trusted', 'ok'],
    'apnews.com': ['⭐ Trusted', 'ok'],
    'example.com': ['🟠 Mixed', 'warn'],
    'clickbait.test': ['❌ Unreliable', 'bad']
  };
  if (map[domain]) return map[domain];

  const n = (domain.length + Array.from(domain).reduce((a,c)=>a+c.charCodeAt(0),0)) % 10;
  if (n < 5) return ['⭐ Trusted', 'ok'];
  if (n < 8) return ['🟠 Mixed', 'warn'];
  return ['❌ Unreliable', 'bad'];
}

async function getActiveTabDomain() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const url = new URL(tab.url || '');
    return url.hostname.replace(/^www\./, '');
  } catch {
    return '(unknown)';
  }
}

async function sendToggleToActiveTab(enabled) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'REFLECTA_TOGGLE', enabled });
  } catch (e) {
  }
}

function currentBadge(p) {
  if (p >= 150) return '🛡️ Truth Seeker';
  if (p >= 100) return '🧭 Source Scout';
  if (p >= 50)  return '🔎 Claim Checker';
  if (p >= 10)  return '🌱 Newcomer';
  return '—';
}

const DEFAULT_LEADERBOARD = [
  { name: 'Alice', score: 150, badge: '🛡️ Truth Seeker' },
  { name: 'Ben', score: 120, badge: '🧭 Source Scout' },
  { name: 'Cara', score: 90,  badge: '🔎 Claim Checker' },
  { name: 'nana',  score: 20,  badge: '🌱 Newcomer' }
];

function renderLeaderboard(list) {
  const root = document.getElementById('leaderboard');
  if (!root) return;
  
  root.innerHTML = '';
  
  const validItems = (list || []).filter(item => item && item.name);
  
  if (validItems.length === 0) {
    DEFAULT_LEADERBOARD.forEach(x => {
      const el = document.createElement('div');
      el.className = 'lb-row';
      el.innerHTML = `
        <div class="lb-name">${x.name} ${x.badge ? '· ' + x.badge : ''}</div>
        <div class="lb-score">${x.score} pts</div>
      `;
      root.appendChild(el);
    });
    return;
  }
  
  validItems.slice(0, 5).forEach(row => {
    const el = document.createElement('div');
    el.className = 'lb-row';
    el.innerHTML = `
      <div class="lb-name">${row.name || 'Unknown'} ${row.badge ? '· ' + row.badge : ''}</div>
      <div class="lb-score">${row.score || 0} pts</div>
    `;
    root.appendChild(el);
  });
}

async function refreshAll(){ 
  const res = await send("GET_PROFILE");
  profile = res.profile;
  $("greet").textContent = `Hello, ${profile.loggedIn ? profile.user : "Guest"}`;
  
  if(profile.loggedIn) dashboardView(); 
  else authView(); 
  
  $("toggleHover").checked = profile.settings.hoverChecksEnabled;
  $("toggleConfidence").checked = profile.settings.showConfidence;
  
  document.getElementById("points").textContent = profile.points;
  document.getElementById("badge").textContent = currentBadge(profile.points);
  
  const domain = await getActiveTabDomain();
  const [label, key] = fakeDomainRating(domain);
  document.getElementById("domain").textContent = domain;
  const ratingEl = document.getElementById("rating");
  ratingEl.textContent = label;
  ratingEl.style.border = '1px solid rgba(255,255,255,.08)';
  ratingEl.style.background = key === 'ok' ? 'rgba(16,185,129,.15)'
                         : key === 'warn' ? 'rgba(245,158,11,.15)'
                         : 'rgba(239,68,68,.15)';
  
  try{ 
    const tabs = await chrome.tabs.query({active:true,currentWindow:true}); 
    const url = tabs[0]?.url; 
    if(url){ 
      const r = (await send("ANALYZE_URL", {url})).result; 
      $("currentRating").textContent = `${r.label} • ${Math.round(r.score*100)}%`; 
    } 
  }catch(e){ 
    $("currentRating").textContent = "—"; 
  }
  
  const store = await chrome.storage.local.get(['leaderboard']);
  let leaderboard = Array.isArray(store.leaderboard) ? store.leaderboard : DEFAULT_LEADERBOARD.slice();
  renderLeaderboard(leaderboard);
}

document.addEventListener('DOMContentLoaded', async () => {
  const store = await chrome.storage.local.get(['REFLECTA_enabled','points','leaderboard']);
  const enabled = store.REFLECTA_enabled !== false; // default true
  document.getElementById("toggleHover").checked = enabled;

  document.getElementById("toggleHover").addEventListener("change", async (e)=>{ 
    await send("TOGGLE_SETTING", {key:"hoverChecksEnabled", value:e.target.checked}); 
    await chrome.storage.local.set({ REFLECTA_enabled: e.target.checked });
    await sendToggleToActiveTab(e.target.checked);
    refreshAll(); 
  });
  
  document.getElementById("toggleConfidence").addEventListener("change", async (e)=>{ 
    await send("TOGGLE_SETTING", {key:"showConfidence", value:e.target.checked}); 
    refreshAll(); 
  });
  
  document.getElementById("reportBtn").addEventListener("click", async ()=>{ 
    const cat = prompt("Report category:", "Misinformation"); 
    if(!cat) return; 
    const note = prompt("Notes (optional):",""); 
    const tabs = await chrome.tabs.query({active:true,currentWindow:true}); 
    await send("SUBMIT_REPORT", {payload:{url: tabs[0]?.url||"unknown", selection:"", category:cat, note}}); 
    alert("Report submitted (pending verification)."); 
    refreshAll(); 
  });
  
  document.getElementById("helpBtn").addEventListener("click", ()=>{ 
    alert("Hover over links & images to see credibility info. Press Alt+R on any page to report highlighted text. Ratings are visible to everyone, logged in or not."); 
  });


  refreshAll();
  setInterval(refreshAll, 2500);
});