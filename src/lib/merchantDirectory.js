// ═════════════════════════════════════════════════════════════════════════════
// ★ C787 — WELL-KNOWN MERCHANTS ARE FILED, NOT ASKED ABOUT (operator, 2026-11-29: "it is just like qbo
// right now … It should know based on the bank description no?").
//
// The first sandbox company held McDonald's, Starbucks, KFC and SparkFun for an answer because the
// categoriser was 65–80% sure and the bar is 85. Nobody needs to be asked what McDonald's is. This is a
// short, deliberate list of merchants whose bank name says what kind of spending it is; a money-OUT
// line from one of them is filed under that category (by ROLE, so a renumbered chart still works),
// marked as recognised, and booked. Whether it was PERSONAL is a different question, asked after the
// fact by "Were these personal?" (C779) — the review-after model, not ask-before.
//
// ★ KEPT TO THE OBVIOUS. A merchant that sells many kinds of things (Amazon, Walmart, Target, Costco,
// grocery stores, gyms) is NOT here: its name doesn't say what was bought, so it is still asked. A false
// entry here books the wrong category silently; a missing one only costs a question.
//
// A vendor RULE (the owner's own answer) always wins, and a confident categoriser is never overruled.
// Pure.
// ═════════════════════════════════════════════════════════════════════════════

export const MERCHANT_DIRECTORY = [
  // meals — Travel & Entertainment (meals are 50% deductible; the category already says so)
  { role: "travel_entertainment", label: "meals", re: /\b(mcdonald'?s|starbucks|dunkin|chick-?fil-?a|taco\s*bell|wendy'?s|burger\s*king|kfc|popeyes|subway\s*\d|subway\s+restaurant|chipotle|panera|panda\s*express|domino'?s|pizza\s*hut|papa\s*john'?s|sonic\s*drive|whataburger|five\s*guys|shake\s*shack|jack\s*in\s*the\s*box|arby'?s|dairy\s*queen|in-?n-?out|qdoba|jersey\s*mike'?s|jimmy\s*john'?s|wingstop|raising\s*cane'?s|dutch\s*bros|peet'?s\s*coffee|tim\s*hortons|cracker\s*barrel|ihop|denny'?s|olive\s*garden|applebee'?s|chili'?s|outback\s*steak|texas\s*roadhouse|uber\s*eats|doordash|door\s*dash|grubhub|postmates|seamless)\b/i },
  // travel
  { role: "travel_entertainment", label: "travel", re: /\b(uber(?!\s*eats)|lyft|united\s*airlines|american\s*airlines|delta\s*air|southwest\s*air|jetblue|alaska\s*air|spirit\s*airl|frontier\s*airl|marriott|hilton|hyatt|holiday\s*inn|airbnb|vrbo|expedia|booking\.com|hertz|enterprise\s*rent|avis\b|budget\s*rent|national\s*car|amtrak|greyhound)\b/i },
  // fuel and parking — the car (C801: was filed as travel, where the tax estimate read a gas station as a 50% meal);
  // a chart without a vehicle category keeps them under travel, where the estimate now reads fuel as the car (line 9)
  { role: "vehicle_expenses", fallback: "travel_entertainment", label: "fuel and parking", re: /\b(shell\s*oil|shell\s*service|exxon|exxonmobil|mobil\b|chevron|texaco|bp\s*#|bp\s*products|valero|sunoco|marathon\s*petro|speedway|wawa|sheetz|quiktrip|racetrac|circle\s*k|buc-?ee'?s|spothero|parkmobile|laz\s*parking|sp\+\s*parking)\b/i },
  // software and online tools — the creator's stack too
  { role: "technology_software", label: "software", re: /\b(adobe|canva|capcut|figma|notion|slack|zoom\.us|zoom\s*video|dropbox|google\s*\*?\s*(workspace|gsuite|storage|one|cloud)|g\s*suite|microsoft\s*(365|\*?office)|msft\s*\*|github|openai|chatgpt|anthropic|claude\.ai|squarespace|wix\.com|shopify|godaddy|namecheap|mailchimp|convertkit|kit\.com|linktree|later\.com|hootsuite|buffer\.com|epidemic\s*sound|artlist|envato|descript|grammarly|1password|lastpass|quickbooks|intuit|xero|calendly|docusign|hubspot|asana|trello|atlassian|aws\b|amazon\s*web\s*services|digitalocean|vercel|heroku|netlify|cloudflare)\b/i },
  // advertising
  { role: "marketing_advertising", label: "advertising", re: /\b(facebook\s*ads|facebk|fb\s*\*?ads|meta\s*(ads|platforms)|google\s*\*?ads|google\s*adwords|tiktok\s*ads|tiktok\s*for\s*business|snap\s*ads|snapchat\s*ads|pinterest\s*ads|linkedin\s*ads|twitter\s*ads|reddit\s*ads|amazon\s*ads|vistaprint|moo\.com)\b/i },
  // phone, internet and utilities
  { role: "utilities", label: "phone, internet and utilities", re: /\b(at&t|att\*|verizon|t-?mobile|sprint|comcast|xfinity|spectrum|charter\s*comm|cox\s*comm|frontier\s*comm|centurylink|google\s*fi|mint\s*mobile|starlink|duke\s*energy|pg&e|con\s*edison|coned|dominion\s*energy|georgia\s*power|fpl\b|florida\s*power|reliant\s*energy|txu\s*energy|austin\s*energy|national\s*grid|southern\s*california\s*edison|water\s*utility|city\s*of\s*\w+\s*utilities)\b/i },
  // office supplies and small equipment
  { role: "office_supplies", label: "office supplies and equipment", re: /\b(staples|office\s*depot|officemax|uline|sparkfun|best\s*buy|b&h\s*photo|bhphoto|adorama|micro\s*center|newegg|apple\s*store|apple\.com\/us(?!.*bill))\b/i },
  // shipping
  { role: "shipping_fulfillment", label: "shipping", re: /\b(usps|united\s*states\s*postal|ups\s*store|the\s*ups\s*store|ups\*|fedex|dhl|pirate\s*ship|shipstation|stamps\.com|easypost)\b/i },
  // bank fees
  { role: "bank_service_charges", label: "bank fees", re: /\b(monthly\s*service\s*fee|maintenance\s*fee|overdraft\s*fee|wire\s*(transfer\s*)?fee|atm\s*fee|nsf\s*fee|service\s*charge)\b/i },
];

// The recognised kind of spending for a bank line's words, or null.
export function knownMerchant(text = "") {
  const t = String(text || "");
  if (!t.trim()) return null;
  const hit = MERCHANT_DIRECTORY.find((m) => m.re.test(t));
  return hit ? { role: hit.role, label: hit.label, ...(hit.fallback ? { fallback: hit.fallback } : {}) } : null;
}

const UNSURE = /^71[05]0$/;   // the "couldn't tell" buckets — a guess there is no guess

// Lines read from a statement or a connected bank → the recognised ones filed. `resolve(role)` returns
// the company's account for a role ({ code, name }) or null (then the line is left as it was).
export function fileKnownMerchants(lines = [], { resolve = () => null, bookFloor = 85, confidence = 90 } = {}) {
  return (lines || []).map((t) => {
    if (!t || t.rule_applied || t.not_pl) return t;
    const out = typeof t.money_in === "boolean" ? !t.money_in : Number(t.amount) < 0;
    if (!out) return t;
    const sure = Number(t.confidence) >= bookFloor && t.gl_code && !UNSURE.test(String(t.gl_code)) && !t.needs_review;
    if (sure) return t;
    const m = knownMerchant(`${t.vendor || ""} ${t.description || ""} ${t.merchant || ""} ${t.counterparty || ""} ${t.website || ""}`);   // C798 — the bank's merchant, counterparty and website too
    const acct = m ? (resolve(m.role) || (m.fallback ? resolve(m.fallback) : null)) : null;
    if (!acct || !acct.code) return t;
    return { ...t, gl_code: String(acct.code), gl_name: acct.name, confidence: Math.max(Number(t.confidence) || 0, confidence), needs_review: false, known_merchant: m.label,
      reasoning: `A well-known merchant — filed as ${m.label}.` };
  });
}
