const express = require("express"),
  fs = require("fs"),
  path = require("path");
const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));
const pathways = JSON.parse(
  fs.readFileSync(path.join(__dirname, "pathways.json"), "utf8"),
);

const RULES = {
  work_accident: /accident|aachu|injur|விபத்து|दुर्घटना|चोट/i,
  account_deactivation: /block|deactivat|suspend|banned|ப்ளாக்|ब्लॉक|बंद कर/i,
  pending_payment: /payment|salary|wage|unpaid|varala|வரல|भुगतान|पैसे|मजदूरी|तनख्वाह|नहीं दी/i,
  unauthorised_deduction: /deduct|penalty|fine|कटौती|काट/i,
  earlier_complaint: /complaint|response illa|no response|शिकायत|புகார்/i,
  welfare_benefit: /welfare|board|benefit|pension|नलम|நலவாரிய/i,
};
const PLATFORM = /swiggy|zomato|uber|ola|rapido|zepto|blinkit|urban company|dunzo/i;
const AMOUNT = /(?:₹|rs\.?|rupees?)\s*([\d,]+)|([\d,]{3,})\s*(?:rupees?|rs|रुपये|ரூபாய்)/i;
const DATE =
  /(last week|yesterday|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}|पिछले हफ्ते|कल|\d+ (?:days?|weeks?) ago|(?:तीन|दो|चार|\d+) हफ्ते)/i;

// Mock engine: keyword rules. Only copies facts that are literally in the text; everything else stays null.
function mockAnalyze(text) {
  const platform = (text.match(PLATFORM) || [null])[0];
  const am = text.match(AMOUNT);
  const amount = am ? (am[1] || am[2]).replace(/,/g, "") : null;
  const date = (text.match(DATE) || [null])[0];
  let cats = Object.keys(RULES).filter((c) => RULES[c].test(text));
  if (!cats.length) cats = ["other"];
  const money = ["pending_payment", "unauthorised_deduction"];
  const issues = cats.map((c) => {
    const kf = {
      date: c === "earlier_complaint" ? null : date,
      amount: money.includes(c) ? amount : null,
      employer_or_platform: platform,
    };
    const missing = [];
    if (!kf.date && c !== "welfare_benefit") missing.push("date");
    if (money.includes(c) && !kf.amount) missing.push("amount");
    if (!kf.employer_or_platform) missing.push("employer_or_platform");
    if (c === "earlier_complaint") missing.push("complaint_reference");
    return {
      category: c,
      summary: c.replace(/_/g, " "),
      known_facts: kf,
      evidence_mentioned: [],
      missing_information: missing,
    };
  });
  const wt = /delivery|driver|swiggy|zomato|uber|ola|rapido|account|ப்ளாக்/i.test(text)
    ? "platform_worker"
    : /construction|site|contractor|ठेकेदार|निर्माण|मजदूर|domestic|maid/i.test(text)
      ? "unorganised_worker"
      : "unknown";
  return { issues, worker_type: wt };
}

const SYSTEM =
  'You help Indian gig and unorganised workers. Read the worker account (Tamil, Hindi, English or mixed). Return ONLY JSON: {"issues":[{"category":"work_accident|account_deactivation|pending_payment|unauthorised_deduction|earlier_complaint|welfare_benefit|other","summary":"short English","known_facts":{"date":null,"amount":null,"employer_or_platform":null},"evidence_mentioned":[],"missing_information":[]}],"worker_type":"platform_worker|unorganised_worker|unknown"}. Never invent amounts, dates, names or documents: use null and list the field in missing_information. No legal advice.';

async function llmAnalyze(text) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.LLM_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.LLM_MODEL || "claude-sonnet-5-5",
      max_tokens: 1500,
      system: SYSTEM,
      messages: [{ role: "user", content: text }],
    }),
  });
  if (!r.ok) throw new Error("LLM HTTP " + r.status);
  const d = await r.json();
  const raw = (d.content || [])
    .map((b) => b.text || "")
    .join("")
    .replace(/```json|```/g, "")
    .trim();
  const out = JSON.parse(raw);
  if (!Array.isArray(out.issues) || !out.issues.length) throw new Error("bad shape");
  return out;
}

app.post("/api/analyze", async (req, res) => {
  const text = String((req.body && req.body.text) || "").slice(0, 5000);
  if (text.trim().split(/\s+/).length < 3)
    return res.status(400).json({ error: "too_short" });
  if (process.env.LLM_API_KEY) {
    try {
      return res.json({ mode: "ai", ...(await llmAnalyze(text)) });
    } catch (e) {
      console.error("LLM failed, using demo mode:", e.message);
    }
  }
  res.json({ mode: "demo", ...mockAnalyze(text) });
});
app.get("/api/pathways", (_req, res) => res.json(pathways));
app.get("/api/health", (_req, res) =>
  res.json({ ok: true, ai: !!process.env.LLM_API_KEY }),
);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Grievo running on port " + PORT));
