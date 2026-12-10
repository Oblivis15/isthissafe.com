const SHORTENERS = [
  "bit.ly", "tinyurl.com", "cutt.ly", "rb.gy", "t.co", "goo.gl", "is.gd", "ow.ly"
];

const SKETCHY_TLDS = [
  ".xyz", ".top", ".click", ".shop", ".tk", ".ml", ".ga", ".cf", ".gq", ".icu"
];

const SCAM_PHRASES = [
  "account blocked", "account suspended", "disconnected tonight", "power cut tonight",
  "last warning", "within 24 hours", "immediate action", "digital arrest", "police case",
  "customs parcel", "courier returned", "update kyc", "pan card", "sbi yono",
  "hdfc kyc", "icici kyc", "rbi circular", "share otp", "enter upi pin",
  "cashback won", "lottery", "refund pending", "part time job", "work from home",
  "earn daily", "telegram task"
];

export function extractUrls(text = "") {
  const regex = /(https?:\/\/[^\s<>"{}|\\^`[\]]+|upi:\/\/[^\s<>"{}|\\^`[\]]+)/gi;
  return [...new Set(text.match(regex) || [])];
}

export function getHostname(rawUrl) {
  try {
    const normalized = rawUrl.toLowerCase().startsWith("upi://")
      ? rawUrl.replace(/^upi:\/\//i, "http://")
      : rawUrl;
    return new URL(normalized).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function runLocalRules(inputText = "") {
  const lower = inputText.toLowerCase();
  const urls = extractUrls(inputText);
  let score = 0;
  const reasons = [];

  const upiLinks = urls.filter((u) => u.toLowerCase().startsWith("upi://"));
  if (upiLinks.length > 0) {
    score += 75;
    reasons.push("Contains a UPI payment link — never open payment links from unknown senders or enter a PIN to receive money.");
  }

  for (const url of urls) {
    const cleanUrl = url.split("?")[0].toLowerCase();
    const host = getHostname(url);

    if (/\.(apk|exe|msi|scr|bat|jar|zip)$/i.test(cleanUrl)) {
      score += 85;
      reasons.push(`Direct downloadable file link (${host}) — malicious .apk files are widely used to hijack phones and banking apps.`);
    }

    if (SHORTENERS.some((s) => host === s || host.endsWith(`.${s}`))) {
      score += 30;
      reasons.push(`Uses a link shortener (${host}) that hides the real destination website.`);
    }

    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      score += 65;
      reasons.push(`Points directly to a raw IP address (${host}) instead of a named organization domain.`);
    }

    if (SKETCHY_TLDS.some((tld) => host.endsWith(tld))) {
      score += 35;
      reasons.push(`Uses a high-risk domain ending (${host}) frequently seen in phishing campaigns.`);
    }
  }

  const matchedPhrases = SCAM_PHRASES.filter((phrase) => lower.includes(phrase));
  if (matchedPhrases.length > 0) {
    score += Math.min(55, matchedPhrases.length * 20);
    reasons.push(`Matches high-pressure scam phrases (${matchedPhrases.slice(0, 3).join(", ")}).`);
  }

  if (urls.length === 0 && matchedPhrases.length > 0) {
    score += 15;
    reasons.push("Scam-style wording detected without a link — verify through an official app or trusted family member.");
  }

  return {
    urls,
    score: Math.min(100, score),
    reasons
  };
}