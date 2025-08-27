const TL_BADGE_ID = "tl-badge-v2";
let hoverEnabled = true;
let showConfidence = true;
const cache = new Map();

function injectBadgeStyles() {
  if (document.getElementById("REFLECTA-badge-style")) return;
  const style = document.createElement("style");
  style.id = "REFLECTA-badge-style";
  style.textContent = `
   .REFLECTA-badge {
      position: fixed;
      top: 20px;
      right: 20px;
      background: #fff;
      color: #111;
      border-radius: 12px;
      padding: 14px 18px;
      max-width: 300px;
      font-family: system-ui, sans-serif;
      font-size: 14px;
      line-height: 1.4;
      box-shadow: 0 4px 16px rgba(0,0,0,0.12);
      border-left: 6px solid transparent;
      z-index: 2147483647;
      opacity: 0;
      transform: translateY(-10px);
      transition: opacity 0.3s ease, transform 0.3s ease;
    }

    .REFLECTA-badge.show {
      opacity: 1;
      transform: translateY(0);
    }

    /* Variants */
    .REFLECTA-badge.trusted {
      border-left-color: #22c55e;
      background: linear-gradient(135deg, #f0fdf4, #dcfce7);
    }
    .REFLECTA-badge.trusted .status::before {
      content: "✅ ";
    }

    .REFLECTA-badge.mixed {
      border-left-color: #eab308;
      background: linear-gradient(135deg, #fefce8, #fef9c3);
    }
    .REFLECTA-badge.mixed .status::before {
      content: "⚠️ ";
    }

    .REFLECTA-badge.untrusted {
      border-left-color: #ef4444;
      background: linear-gradient(135deg, #fef2f2, #fee2e2);
    }
    .REFLECTA-badge.untrusted .status::before {
      content: "❌ ";
    }

    .REFLECTA-badge.unknown {
      border-left-color: #6b7280;
      background: linear-gradient(135deg, #f9fafb, #e5e7eb);
    }
    .REFLECTA-badge.unknown .status::before {
      content: "❓ ";
    }

    /* Inner text */
    .REFLECTA-badge .source {
      font-weight: 600;
      display: block;
      margin-bottom: 4px;
    }
    .REFLECTA-badge .status {
      font-size: 13px;
      font-weight: 600;
      margin-top: 4px;
    }
    .REFLECTA-badge .REFLECTA-badge-conf {
      opacity: .9;
      margin-top: 4px;
    }
    .REFLECTA-badge .REFLECTA-badge-note {
      margin-top: 6px;
      font-size: 12px;
      opacity: .7;
    }
  `;
  document.head.appendChild(style);
}
injectBadgeStyles();

function createBadge() {
  let el = document.getElementById(TL_BADGE_ID);
  if (el) return el;
  el = document.createElement("div");
  el.id = TL_BADGE_ID;
  el.className = "REFLECTA-badge unknown";
  el.innerHTML = "";
  document.documentElement.appendChild(el);
  return el;
}

const badge = createBadge();
let badgeTimer;

function setBadge(data, title) {
  const pct = Math.round((data.score || 0) * 100);

  let cls = "unknown";
  if (data.label === "Reliable") cls = "trusted";
  else if (data.label === "Mixed") cls = "mixed";
  else if (data.label === "Questionable") cls = "untrusted";

  badge.className = `REFLECTA-badge ${cls}`;

  const confHTML = showConfidence
    ? `<div class="REFLECTA-badge-conf">Confidence: <b>${pct}%</b></div>`
    : "";

  badge.innerHTML = `
    <div class="source">${title}</div>
    <div class="status">${data.label}</div>
    ${confHTML}
    <div class="REFLECTA-badge-reason">${data.reason}</div>
    <div class="REFLECTA-badge-note">Press <b>Alt+R</b> to report • Visible to everyone</div>
  `;
}

function showBadge(x, y) {
  badge.style.left =
    Math.min(x + 14, window.innerWidth - badge.offsetWidth - 12) + "px";
  badge.style.top =
    Math.min(y + 14, window.innerHeight - badge.offsetHeight - 12) + "px";
  badge.style.opacity = "1";
  badge.style.transform = "translateY(0px)";
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(() => {
    badge.style.opacity = "0";
    badge.style.transform = "translateY(6px)";
  }, 1500);
}

async function getSettings() {
  const res = await chrome.runtime.sendMessage({ type: "GET_PROFILE" });
  hoverEnabled = res?.profile?.settings?.hoverChecksEnabled ?? true;
  showConfidence = res?.profile?.settings?.showConfidence ?? true;
}
getSettings();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.profile) {
    hoverEnabled =
      changes.profile.newValue?.settings?.hoverChecksEnabled ?? hoverEnabled;
    showConfidence =
      changes.profile.newValue?.settings?.showConfidence ?? showConfidence;
  }
});

async function analyzeLink(url) {
  if (cache.has(url)) return cache.get(url);
  try {
    const res = await chrome.runtime.sendMessage({
      type: "ANALYZE_URL",
      url,
    });
    cache.set(url, res.result);
    return res.result;
  } catch (e) {
    return { label: "Unknown", score: 0.5, reason: "Error" };
  }
}

async function analyzeImage(url) {
  if (cache.has(url)) return cache.get(url);
  try {
    const res = await chrome.runtime.sendMessage({
      type: "ANALYZE_IMAGE",
      url,
    });
    cache.set(url, res.result);
    return res.result;
  } catch (e) {
    return { label: "Unknown", score: 0.5, reason: "Error" };
  }
}

let last = null;
document.addEventListener("mousemove", async (e) => {
  if (!hoverEnabled) return;
  const t = e.target;
  if (t === last) return;
  last = t;
  try {
    const a = t.closest && t.closest("a[href]");
    if (a) {
      const url = a.href;
      const r = await analyzeLink(url);
      setBadge(r, new URL(url).hostname);
      showBadge(e.clientX, e.clientY);
    } else if (t.tagName === "IMG" && t.src) {
      const r = await analyzeImage(t.src);
      setBadge(r, "Image check");
      showBadge(e.clientX, e.clientY);
    }
  } catch (err) {}
});


document.addEventListener("keydown", function (e) {
  if (e.altKey && e.key.toLowerCase() === "r") {
    const selection = window.getSelection().toString().trim();
    if (selection) {
      showReportModal(selection);
    } else {
      alert("Please select some text to report.");
    }
  }
});

function showReportModal(selectedText) {
  const existing = document.getElementById("REFLECTA-report-modal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "REFLECTA-report-modal";
  modal.innerHTML = `
    <div style="
      position: fixed; 
      top: 0; left: 0; 
      width: 100%; height: 100%; 
      background: rgba(0,0,0,0.6); 
      display: flex; 
      align-items: center; 
      justify-content: center; 
      z-index: 999999;">
      
      <div style="
        background: #fff; 
        border-radius: 12px; 
        padding: 20px; 
        width: 400px; 
        max-width: 90%;
        font-family: Arial, sans-serif;
        box-shadow: 0 4px 10px rgba(0,0,0,0.3);">
        
        <h2 style="margin-top: 0; font-size: 18px; color: #333;">
          REFLECTA Report
        </h2>
        
        <p style="font-size: 14px; color: #555;">
          You are reporting the following content:
        </p>
        <blockquote style="
          background: #f9f9f9; 
          border-left: 4px solid #007bff; 
          margin: 10px 0; 
          padding: 8px; 
          font-size: 14px; 
          color: #222;">
          ${selectedText}
        </blockquote>

        <p style="margin: 10px 0 5px;">Choose category:</p>
        <label><input type="radio" name="report-category" value="Misinformation" checked> Misinformation</label><br>
        <label><input type="radio" name="report-category" value="Harassment"> Harassment</label><br>
        <label><input type="radio" name="report-category" value="Spam"> Spam</label><br>
        <label><input type="radio" name="report-category" value="Other"> Other</label><br>

        <p style="margin: 10px 0 5px;">Additional notes (optional):</p>
        <textarea id="REFLECTA-notes" rows="3" style="
          width: 100%; 
          padding: 5px; 
          border: 1px solid #ccc; 
          border-radius: 6px;"></textarea>

        <div style="margin-top: 15px; text-align: right;">
          <button id="REFLECTA-cancel" style="
            background: #ccc; 
            border: none; 
            padding: 6px 12px; 
            margin-right: 8px; 
            border-radius: 6px;
            cursor: pointer;">
            Cancel
          </button>
          <button id="REFLECTA-submit" style="
            background: #007bff; 
            color: #fff; 
            border: none; 
            padding: 6px 12px; 
            border-radius: 6px;
            cursor: pointer;">
            Submit
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  modal.querySelector("#REFLECTA-cancel").addEventListener("click", () => {
    modal.remove();
  });

  modal.querySelector("#REFLECTA-submit").addEventListener("click", () => {
    const category = modal.querySelector('input[name="report-category"]:checked').value;
    const notes = modal.querySelector("#REFLECTA-notes").value;

    const report = {
      content: selectedText,
      category,
      notes,
      timestamp: new Date().toISOString()
    };

    console.log("Report submitted:", report);

    alert("✅ Report submitted! Thank you.");
    modal.remove();

   
  });
}