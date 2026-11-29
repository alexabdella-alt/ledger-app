// ═════════════════════════════════════════════════════════════════════════════
// ★ C798 — WHAT THE CATEGORISER IS TOLD ABOUT THE BUSINESS (operator: "use any information we possibly have access to
// in order to make this as accurate and great as possible"). A bank line means different things for different
// businesses — a gym is personal for a bakery and a business cost for a fitness coach; camera gear is equipment for a
// creator. So the categoriser hears what kind of business this is, its legal form, and what the owner has ALREADY
// taught it (their vendor rules and the vendors they've answered or corrected), so a near-identical name it hasn't
// seen ("TECTRA INC 0912") files the way the owner filed "Tectra Inc". Rules still win afterwards; this only makes
// the first guess better. Pure; capped so the prompt stays small.
// ═════════════════════════════════════════════════════════════════════════════
const MAX_TAUGHT = 40, MAX_NOTES = 8;

export function categorizerBusinessContext({ businessType = null, legalForm = null, rules = [], profile = null } = {}) {
  const out = [];
  out.push(`Business type: ${businessType || "not given"}${legalForm ? ` (${legalForm})` : ""}.`);
  const taught = new Map();
  for (const r of rules || []) if (r && r.vendor && (r.gl_name || r.gl_code)) taught.set(String(r.vendor).toLowerCase(), `${r.vendor} → ${r.gl_name || r.gl_code}`);
  const cv = (profile && profile.common_vendors) || {};
  for (const [k, v] of Object.entries(cv)) {
    if (!v || !(v.source === "human_correction" || v.source === "owner_answer") || taught.has(k)) continue;
    if (v.gl_name || v.gl_code) taught.set(k, `${v.name || k} → ${v.gl_name || v.gl_code}`);
  }
  const list = [...taught.values()].slice(0, MAX_TAUGHT);
  if (list.length) out.push(`How the owner files these vendors (follow it for the same or a near-identical name):\n${list.map((x) => `- ${x}`).join("\n")}`);
  const notes = ((profile && profile.custom_rules) || []).filter((x) => typeof x === "string" && x.trim()).slice(-MAX_NOTES);
  if (notes.length) out.push(`Learned about this business:\n${notes.map((x) => `- ${x}`).join("\n")}`);
  return out.join("\n\n");
}
