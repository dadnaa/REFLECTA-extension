
const DEFAULT_PROFILE = {
  loggedIn: false,
  user: null,
  points: 0,
  badges: [],
  totalVerified: 0,
  settings: { hoverChecksEnabled: true, showConfidence: true }
};

const DOMAIN_RATINGS = {
  "wikipedia.org": { label: "Reliable", score: 0.9, reason: "Well-moderated and cited." },
  "nytimes.com":   { label: "Reliable", score: 0.88, reason: "Established newsroom." },
  "theonion.com":  { label: "Satire", score: 0.2, reason: "Satirical content; not factual reporting." },
  "example.com":   { label: "Mixed", score: 0.6, reason: "Varied article quality." }
};

function hashToFloat(s){ let h=0; for(let i=0;i<s.length;i++){h=(h<<5)-h+s.charCodeAt(i);h|=0;} return Math.abs(h%1000)/1000; }
function simulateImageAI(url){ const n = hashToFloat(url); const isAI = n < 0.18; return { isAI, label: isAI ? "Likely AI-generated" : "Likely authentic", score: isAI ? 0.2 + n*0.4 : 0.7 + (1-n)*0.25, reason: isAI ? "Synthetic patterns detected (simulated)" : "No synthetic markers (simulated)" }; }

function analyzeURL(url){ try{ const u=new URL(url); const domain=u.hostname.replace(/^www\./,''); if(DOMAIN_RATINGS[domain]) return {...DOMAIN_RATINGS[domain], domain}; const n=hashToFloat(domain); if(n>0.75) return {label:"Reliable", score:0.82, reason:"Consistent sourcing (simulated)", domain}; if(n>0.5) return {label:"Mixed", score:0.6, reason:"Mixed quality (simulated)", domain}; if(n>0.25) return {label:"Questionable", score:0.4, reason:"Low transparency (simulated)", domain}; return {label:"Unknown", score:0.5, reason:"Insufficient data (simulated)", domain}; }catch(e){ return {label:"Unknown", score:0.5, reason:"Invalid URL", domain:"n/a"}; } }

function awardBadges(profile){ const b=new Set(profile.badges); if(profile.totalVerified>=1) b.add("First Report"); if(profile.totalVerified>=5) b.add("Investigator"); if(profile.totalVerified>=10) b.add("Trusted Reporter"); if(profile.points>=100) b.add("Century Points"); profile.badges=Array.from(b); return profile; }

async function getState(){ return new Promise((res)=> chrome.storage.local.get(["profile","reports","leaderboard"], r=>{ if(!r.profile) r.profile=DEFAULT_PROFILE; if(!r.reports) r.reports=[]; if(!r.leaderboard) r.leaderboard=[{user:"Amina",points:140},{user:"Youssef",points:90},{user:"Lina",points:75}]; res(r); })); }
async function setState(p){ return new Promise((res)=> chrome.storage.local.set(p, res)); }

function verifyReportLater(reportId){ setTimeout(async ()=>{ const st = await getState(); let changed=false; st.reports = st.reports.map(r=>{ if(r.id===reportId && r.status==="pending"){ r.status="verified"; r.verifiedAt=Date.now(); changed=true; } return r; }); if(changed){ await setState({reports:st.reports}); const st2 = await getState(); const profile = st2.profile; const newly = st2.reports.filter(r=>r.status==="verified" && !r.counted).map(r=>r.id); if(newly.length){ let add=0;
   st2.reports.forEach(r=>{ if(newly.includes(r.id)){ r.counted=true; add+=10; } }); profile.points += add; profile.totalVerified += newly.length; awardBadges(profile); await setState({profile, reports:st2.reports}); const lb = st2.leaderboard; if(profile.loggedIn && profile.user){ const me = lb.find(x=>x.user===profile.user) || {user:profile.user, points:0}; me.points = Math.max(me.points, profile.points); const others = lb.filter(x=>x.user!==profile.user);
    await setState({leaderboard:[me, ...others].sort((a,b)=>b.points-a.points).slice(0,10)}); } } } }, 3000); }

chrome.runtime.onInstalled.addListener(async ()=>{ const s = await getState(); await setState(s); });

chrome.runtime.onMessage.addListener((msg, sender, sendResponse)=>{ (async ()=>{ const s = await getState(); if(msg.type==="ANALYZE_URL"){ sendResponse({ok:true, result: analyzeURL(msg.url)}); } else if(msg.type==="ANALYZE_IMAGE"){ sendResponse({ok:true, result: simulateImageAI(msg.url)}); } else if(msg.type==="GET_PROFILE"){ sendResponse({ok:true, profile: s.profile}); } else if(msg.type==="TOGGLE_SETTING"){ s.profile.settings[msg.key]=msg.value; await setState({profile:s.profile}); 
sendResponse({ok:true, profile:s.profile}); } else if(msg.type==="LOGIN"){ s.profile.loggedIn=true; s.profile.user=msg.username||"You"; await setState({profile:s.profile}); sendResponse({ok:true, profile:s.profile}); } else if(msg.type==="LOGOUT"){ await setState({profile: {...DEFAULT_PROFILE}}); sendResponse({ok:true, profile: {...DEFAULT_PROFILE}}); } else if(msg.type==="SUBMIT_REPORT"){ const report = { id: "r_"+Math.random().toString(36).slice(2), createdAt: Date.now(), status:"pending",
   url: msg.payload.url || (sender?.tab?.url ?? "unknown"), selection: msg.payload.selection || null, category: msg.payload.category || "Uncategorized", note: msg.payload.note || "" }; const reports = [report, ...s.reports].slice(0,100); await setState({reports}); verifyReportLater(report.id); sendResponse({ok:true, report}); } else if(msg.type==="GET_REPORTS"){ sendResponse({ok:true, reports:s.reports}); } else if(msg.type==="GET_LEADERBOARD"){ sendResponse({ok:true, leaderboard:s.leaderboard}); }
    else { sendResponse({ok:false, error:"Unknown message type"}); } })(); return true; });
