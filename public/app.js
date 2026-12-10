import { COPY } from "./locales.js";

let currentLang = "en";

const subtitleEl = document.getElementById("subtitle");
const inputEl = document.getElementById("scamInput");
const pasteBtn = document.getElementById("pasteBtn");
const checkBtn = document.getElementById("checkBtn");
const themeBtn = document.getElementById("themeBtn");
const resultCard = document.getElementById("resultCard");
const hemicycleSvg = document.getElementById("hemicycleSvg");
const scoreNumber = document.getElementById("scoreNumber");
const verdictBadge = document.getElementById("verdictBadge");
const verdictTitle = document.getElementById("verdictTitle");
const verdictAdvice = document.getElementById("verdictAdvice");
const reasonList = document.getElementById("reasonList");
const noteText = document.getElementById("noteText");

// Build 100-dot HOI4-style Congress semicircle (5 concentric rows = 100 dots)
function buildHemicycle() {
  const cx = 160;
  const cy = 162;
  const rows = [
    { radius: 74, count: 14 },
    { radius: 92, count: 17 },
    { radius: 110, count: 20 },
    { radius: 128, count: 23 },
    { radius: 146, count: 26 }
  ]; // 14 + 17 + 20 + 23 + 26 = 100 dots

  const seats = [];
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      // Angle sweeps from PI (left) to 0 (right)
      const t = row.count === 1 ? 0.5 : i / (row.count - 1);
      const angle = Math.PI * (1 - t);
      seats.push({
        x: cx + row.radius * Math.cos(angle),
        y: cy - row.radius * Math.sin(angle),
        angle
      });
    }
  }

  // Sort left-to-right by angle (like HOI4 party seats sweeping across the chamber)
  seats.sort((a, b) => b.angle - a.angle);

  hemicycleSvg.innerHTML = seats
    .map(
      (s, idx) =>
        `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="4.6" data-seat="${idx}" />`
    )
    .join("");
}

function renderHemicycleScore(score) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  scoreNumber.textContent = clamped;

  // Light up at least 6 seats on a 0-score "SAFE" result so the green arc is clearly visible
  const litSeats = clamped === 0 ? 100 : clamped;
  const circles = hemicycleSvg.querySelectorAll("circle");
  circles.forEach((circle, idx) => {
    circle.classList.toggle("active", idx < litSeats);
  });
}

buildHemicycle();

function applyTheme(isDark) {
  document.body.classList.toggle("dark", isDark);
  themeBtn.textContent = isDark ? "Light" : "Dark";
  try {
    localStorage.setItem("theme", isDark ? "dark" : "light");
  } catch {
    // Ignore storage restrictions
  }
}

let initialDark = false;
try {
  const savedTheme = localStorage.getItem("theme");
  initialDark = savedTheme
    ? savedTheme === "dark"
    : window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
} catch {
  initialDark = false;
}
applyTheme(initialDark);

themeBtn.addEventListener("click", () => {
  applyTheme(!document.body.classList.contains("dark"));
});

function applyLanguage() {
  const t = COPY[currentLang];
  subtitleEl.textContent = t.subtitle;
  inputEl.placeholder = t.placeholder;
  pasteBtn.textContent = t.pasteBtn;
  checkBtn.textContent = checkBtn.disabled ? t.checkingBtn : t.checkBtn;
}

applyLanguage();

const params = new URLSearchParams(window.location.search);
const sharedText = [params.get("title"), params.get("text"), params.get("url"), params.get("msg")]
  .filter(Boolean)
  .join(" ");
if (sharedText) {
  inputEl.value = sharedText;
}

document.querySelectorAll(".lang-switch button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".lang-switch button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentLang = btn.dataset.lang;
    applyLanguage();
  });
});

pasteBtn.addEventListener("click", async () => {
  try {
    const clip = await navigator.clipboard.readText();
    if (clip) inputEl.value = clip;
  } catch {
    inputEl.focus();
    verdictAdvice.textContent = COPY[currentLang].pasteFallback;
    resultCard.className = "result-card caution";
    resultCard.classList.remove("hidden");
  }
});

checkBtn.addEventListener("click", async () => {
  const text = inputEl.value.trim();
  if (!text) {
    inputEl.focus();
    return;
  }

  const t = COPY[currentLang];
  checkBtn.disabled = true;
  checkBtn.textContent = t.checkingBtn;

  try {
    const res = await fetch("/api/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });
    const data = await res.json();

    let level = "safe";
    let badge = "GREEN";
    let title = t.safeTitle;
    let advice = t.safeAdvice;

    if (data.riskLevel === "HIGH") {
      level = "high";
      badge = "RED";
      title = t.highTitle;
      advice = t.highAdvice;
    } else if (data.riskLevel === "CAUTION") {
      level = "caution";
      badge = "YELLOW";
      title = t.cautionTitle;
      advice = t.cautionAdvice;
    }

    resultCard.className = `result-card ${level}`;
    renderHemicycleScore(data.score);
    verdictBadge.textContent = `${badge} • RISK ${data.score}/100`;
    verdictTitle.textContent = title;
    verdictAdvice.textContent = advice;

    reasonList.innerHTML = (data.reasons || []).length
      ? data.reasons.map((r) => `<li>${r}</li>`).join("")
      : `<li>${t.noMatch}</li>`;

    noteText.textContent = (data.notes || []).join(" ");
    resultCard.classList.remove("hidden");
  } catch {
    resultCard.className = "result-card caution";
    renderHemicycleScore(0);
    verdictBadge.textContent = "ERROR";
    verdictTitle.textContent = t.cautionTitle;
    verdictAdvice.textContent = t.networkError;
    reasonList.innerHTML = "";
    noteText.textContent = "";
    resultCard.classList.remove("hidden");
  } finally {
    checkBtn.disabled = false;
    checkBtn.textContent = COPY[currentLang].checkBtn;
  }
});