// C782 — loads Plaid Link (the "connect your bank" window) from Plaid's own CDN, once, on demand —
// Plaid requires Link to be served from cdn.plaid.com, so it is never bundled. Resolves window.Plaid.
export const PLAID_LINK_SRC = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";
let loading = null;
export function loadPlaidLink() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.Plaid) return Promise.resolve(window.Plaid);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = PLAID_LINK_SRC; s.async = true;
    s.onload = () => (window.Plaid ? resolve(window.Plaid) : reject(new Error("Plaid Link did not load")));
    s.onerror = () => { loading = null; reject(new Error("Plaid Link did not load")); };
    document.head.appendChild(s);
  });
  return loading;
}

// Opens Link with a token and settles once the owner finishes or closes it:
// { ok: true, publicToken, metadata } or { ok: false }.
export async function openPlaidLink(linkToken) {
  const Plaid = await loadPlaidLink();
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; try { handler && handler.destroy && handler.destroy(); } catch { /* already gone */ } resolve(v); };
    const handler = Plaid.create({
      token: linkToken,
      onSuccess: (publicToken, metadata) => finish({ ok: true, publicToken, metadata: metadata || {} }),
      onExit: (err) => finish({ ok: false, error: err || null }),
    });
    handler.open();
  });
}
