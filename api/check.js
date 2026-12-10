import { runLocalRules } from "../lib/rulesEngine.js";
import { evaluateThreatFeeds } from "../lib/threatFeeds.js";
import { analyzeWithAI } from "../lib/aiAnalyzer.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) {
    return res.status(400).json({ error: "Please provide text or a link to check." });
  }

  const local = runLocalRules(text);
  const feeds = await evaluateThreatFeeds(local.urls, {
    virusTotalKey: process.env.VIRUSTOTAL_API_KEY || "",
    urlhausKey: process.env.URLHAUS_AUTH_KEY || ""
  });
  const ai = await analyzeWithAI(text, { local, feeds });

  const score = Math.min(100, local.score + feeds.score + (ai.extraScore || 0));
  const reasons = [...local.reasons, ...feeds.reasons, ...(ai.extraReasons || [])];
  const riskLevel = score >= 60 ? "HIGH" : score >= 25 ? "CAUTION" : "SAFE";
  const sources = ["rules", "rdap"];
  if (process.env.URLHAUS_AUTH_KEY) sources.push("urlhaus");
  if (process.env.VIRUSTOTAL_API_KEY) sources.push("virustotal");
  if (ai.sourceTag) sources.push(ai.sourceTag);

  return res.status(200).json({
    riskLevel,
    score,
    reasons,
    notes: feeds.notes,
    source: sources.join("+")
  });
}