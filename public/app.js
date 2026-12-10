import { COPY } from "./locales.js";

let currentLang = "en";

const SAMPLES = {
  apk: "Urgent: Your electricity power will disconnect tonight at 9:30 PM. Update bill now via http://mseb-bill-update.xyz/payment.apk",
  upi: "Congratulations! You won Rs 4,999 cashback. Tap upi://pay?pa=reward-claim@upi&pn=Cashback&am=4999 and enter UPI PIN to receive.",
  safe: "https://www.wikipedia.org"
};

const subtitleEl = document.getElementById("subtitle");
const inputEl = document.getElementById("scamInput");
const clearBtn = document.getElementById("clearBtn");
const pasteBtn = document.getElementById("pasteBtn");
const pasteBtnText = document.getElementById("pasteBtnText");
const checkBtn = document.getElementById("checkBtn");
const checkBtnText = document.getElementById("checkBtnText");
const resultCard = document.getElementById("resultCard");
const verdictBadge = document.getElementById("verdictBadge");
const sourceTag = document.getElementById("sourceTag");
const verdictTitle = document.getElementById("verdictTitle");
const meterFill = document.getElementById("meterFill");
const verdictAdvice = document.getElementById("verdictAdvice");
const reasonList = document.getElementById("reasonList");
const noteText = document.getElementById("noteText");

function syncClearVisibility() {
  clearBtn.classList.toggle("hidden", inputEl.value.trim().length === 0);
}

function applyLanguage() {
  const t = COPY[currentLang];
  subtitleEl.textContent = t.subtitle;
  inputEl.placeholder = t.placeholder;
  pasteBtnText.textContent = t.pasteBtn;
  checkBtnText.textContent = checkBtn.disabled ? t.checkingBtn : t.checkBtn;
}

applyLanguage();

const params = new URLSearchParams(window.location.search);
const sharedText = [params.get("title"), params.get("text"), params.get("url"), params.get("msg")]
  .filter(Boolean)
  .join(" ");
if (sharedText) {
  inputEl.value = sharedText;
}
syncClearVisibility();

inputEl.addEventListener("input", syncClearVisibility);

clearBtn.addEventListener("click", () => {
  inputEl.value = "";
  syncClearVisibility();
  resultCard.classList.add("hidden");
  inputEl.focus();
});

document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const key = chip.dataset.sample;
    if (SAMPLES[key]) {
      inputEl.value = SAMPLES[key];
      syncClearVisibility();
      checkBtn.click();
    }
  });
});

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
    if (clip) {
      inputEl.value = clip;
      syncClearVisibility();
    }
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
  checkBtnText.textContent = t.checkingBtn;

  try {
    const res = await fetch("/api/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });
    const data = await res.json();

    let level = "safe";
    let badge = "SAFE";
    let title = t.safeTitle;
    let advice = t.safeAdvice;

    if (data.riskLevel === "HIGH") {
      level = "high";
      badge = "HIGH RISK";
      title = t.highTitle;
      advice = t.highAdvice;
    } else if (data.riskLevel === "CAUTION") {
      level = "caution";
      badge = "CAUTION";
      title = t.cautionTitle;
      advice = t.cautionAdvice;
    }

    const numericScore = Math.max(0, Math.min(100, Number(data.score) || 0));

    resultCard.className = `result-card ${level}`;
    verdictBadge.textContent = `${badge} • ${numericScore}/100`;
    sourceTag.textContent = (data.source || "rules").toUpperCase();
    verdictTitle.textContent = title;
    verdictAdvice.textContent = advice;

    // Animate meter bar fill
    meterFill.style.width = "0%";
    requestAnimationFrame(() => {
      meterFill.style.width = `${Math.max(6, numericScore)}%`;
    });

    reasonList.innerHTML = (data.reasons || []).length
      ? data.reasons.map((r) => `<li>${r}</li>`).join("")
      : `<li>${t.noMatch}</li>`;

    noteText.textContent = (data.notes || []).join(" ");
    resultCard.classList.remove("hidden");
  } catch {
    resultCard.className = "result-card caution";
    verdictBadge.textContent = "NETWORK ERROR";
    sourceTag.textContent = "OFFLINE";
    verdictTitle.textContent = t.cautionTitle;
    verdictAdvice.textContent = "Could not reach /api/check. Check your connection and try again.";
    meterFill.style.width = "0%";
    reasonList.innerHTML = "";
    noteText.textContent = "";
    resultCard.classList.remove("hidden");
  } finally {
    checkBtn.disabled = false;
    checkBtnText.textContent = COPY[currentLang].checkBtn;
  }
});