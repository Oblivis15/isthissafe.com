import { getHostname } from "./rulesEngine.js";

function toVirusTotalUrlId(url) {
  return Buffer.from(url)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function checkDomainAgeRDAP(url) {
  const host = getHostname(url);
  if (!host || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;

  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(host)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const regEvent = (data.events || []).find((e) => e.eventAction === "registration");
    if (!regEvent?.eventDate) return null;

    const ageDays = Math.floor((Date.now() - new Date(regEvent.eventDate).getTime()) / 86400000);
    return { host, ageDays };
  } catch {
    return null;
  }
}

export async function checkURLhaus(url, authKey) {
  if (!authKey) return { status: "skipped" };
  try {
    const body = new URLSearchParams({ url });
    const res = await fetch("https://urlhaus-api.abuse.ch/v1/url/", {
      method: "POST",
      headers: {
        "Auth-Key": authKey,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body
    });
    if (!res.ok) return { status: "error" };
    const data = await res.json();
    return {
      status: "ok",
      listed: data.query_status === "listed",
      threat: data.threat || "malware"
    };
  } catch {
    return { status: "error" };
  }
}

export async function checkVirusTotal(url, apiKey) {
  if (!apiKey) return { status: "skipped" };
  try {
    const id = toVirusTotalUrlId(url);
    const res = await fetch(`https://www.virustotal.com/api/v3/urls/${id}`, {
      headers: { "x-apikey": apiKey }
    });
    if (res.status === 429) return { status: "rate_limited" };
    if (!res.ok) return { status: "error" };

    const data = await res.json();
    const stats = data?.data?.attributes?.last_analysis_stats || {};
    const malicious = (stats.malicious || 0) + (stats.suspicious || 0);
    const total = Object.values(stats).reduce((a, b) => a + b, 0);
    return { status: "ok", malicious, total };
  } catch {
    return { status: "error" };
  }
}

export async function evaluateThreatFeeds(urls, config = {}) {
  let score = 0;
  const reasons = [];
  const notes = [];

  for (const url of urls.slice(0, 3)) {
    const ageInfo = await checkDomainAgeRDAP(url);
    if (ageInfo && ageInfo.ageDays >= 0 && ageInfo.ageDays < 14) {
      score += 55;
      reasons.push(`Domain "${ageInfo.host}" was registered only ${ageInfo.ageDays} day(s) ago — newly registered domains are a common phishing signal.`);
    }

    const uh = await checkURLhaus(url, config.urlhausKey);
    if (uh.status === "ok" && uh.listed) {
      score += 90;
      reasons.push(`Flagged on abuse.ch URLhaus for distributing ${uh.threat}.`);
    } else if (uh.status === "error") {
      notes.push("URLhaus lookup unavailable.");
    }

    const vt = await checkVirusTotal(url, config.virusTotalKey);
    if (vt.status === "ok" && vt.malicious > 0) {
      score += 85;
      reasons.push(`VirusTotal flagged this link on ${vt.malicious}/${vt.total} security engines.`);
    } else if (vt.status === "rate_limited") {
      notes.push("VirusTotal free limit reached (4/min) — showing rule & domain results.");
    }
  }

  return { score: Math.min(100, score), reasons, notes };
}