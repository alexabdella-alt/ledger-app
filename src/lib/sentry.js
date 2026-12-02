// ─────────────────────────────────────────────────────────────────────────────
// Sentry error monitoring (Item 16). Activated ONLY when VITE_SENTRY_DSN is set,
// so local/dev builds without a DSN are a complete no-op.
//
// Privacy: a beforeSend hook scrubs financial data (invoices, contacts, journal
// entries, session/tokens, balances, etc.) from every event before it leaves the
// browser — client financial data never reaches Sentry.
//
// ★★ C825 (security review 2026-12-01, M2) — three holes in that promise, closed:
//   (1) console breadcrumbs: Sentry copies console lines into the next error, and a production console line carried
//       vendors and amounts → console breadcrumbs are no longer recorded;
//   (2) performance transactions (10% of sessions) never pass through `beforeSend`, and their fetch spans carry the full
//       request URL — PostgREST URLs hold filter values (`?name=eq.<vendor>`) and signed-URL paths hold document names
//       → `beforeSendTransaction` and `beforeBreadcrumb` strip every query string;
//   (3) a Postgres error message can echo the row it refused (`Key (company_id, name)=(…, Acme)`) → the values in
//       that pattern are redacted from exception text.
//   And the user is identified to Sentry by id only — the email is not sent (the id is enough to find them).
// ─────────────────────────────────────────────────────────────────────────────

import * as Sentry from "@sentry/react";

// Key names whose VALUES must never be sent to Sentry. Matched case-insensitively
// against object keys anywhere in an event's extra/context/request/breadcrumb data.
const SENSITIVE_KEY = /invoice|contact|journal|ledger|session|token|password|secret|api[_-]?key|anon|bank|balance|opening|recurring|payroll|contract|deduction|chat|message|statement|reconcil|customer|vendor|receivab|payab|amount|debit|credit|memo|description|email|phone|address|tax[_-]?id|ein|ssn/i;

// Recursively redact sensitive keys while preserving the overall shape (so the
// stack trace / component stack / non-financial debug context still come through).
export function redact(value, depth = 0) {
  if (depth > 6 || value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(v => redact(v, depth + 1));
  const out = {};
  for (const k of Object.keys(value)) {
    out[k] = SENSITIVE_KEY.test(k) ? "[redacted]" : redact(value[k], depth + 1);
  }
  return out;
}

// A URL with its query string and fragment removed — the path says which endpoint, the query says whose data.
export function stripQuery(url) {
  if (typeof url !== "string") return url;
  return url.replace(/[?#].*$/s, "");
}

// Postgres echoes the refused row in unique/foreign-key violations: "Key (company_id, name)=(…, Acme) already exists".
export function scrubDbText(text) {
  if (typeof text !== "string") return text;
  return text.replace(/(Key \([^)]*\)=\()[^)]*(\))/g, "$1[redacted]$2");
}

export function beforeSend(event) {
  try {
    if (event.extra) event.extra = redact(event.extra);
    if (event.contexts) event.contexts = redact(event.contexts);
    if (Array.isArray(event.breadcrumbs)) {
      event.breadcrumbs = event.breadcrumbs.filter(b => b && b.category !== "console");
      event.breadcrumbs.forEach(b => {
        if (b.data) b.data = redact(b.data);
        if (b.data && typeof b.data.url === "string") b.data.url = stripQuery(b.data.url);
        if (b.message) b.message = scrubDbText(b.message);
      });
    }
    if (event.request) {
      delete event.request.cookies;
      delete event.request.query_string;
      if (event.request.url) event.request.url = stripQuery(event.request.url);
      if (event.request.data) event.request.data = redact(event.request.data);
      if (event.request.headers) { delete event.request.headers.Authorization; delete event.request.headers.authorization; delete event.request.headers.Cookie; }
    }
    if (typeof event.message === "string") event.message = scrubDbText(event.message);
    const values = event.exception && event.exception.values;
    if (Array.isArray(values)) values.forEach(v => { if (v && v.value) v.value = scrubDbText(v.value); });
    // Never let auth tokens — or the email — ride along in the user object.
    if (event.user) event.user = { id: event.user.id };
  } catch { /* never let scrubbing throw */ }
  return event;
}

// Breadcrumbs as they are recorded: no console lines; no query strings on fetch/xhr/navigation URLs.
export function beforeBreadcrumb(crumb) {
  try {
    if (!crumb || crumb.category === "console") return null;
    if (crumb.data) {
      for (const k of ["url", "from", "to"]) if (typeof crumb.data[k] === "string") crumb.data[k] = stripQuery(crumb.data[k]);
    }
  } catch { /* never let scrubbing throw */ }
  return crumb;
}

// Performance transactions skip beforeSend; their spans carry request URLs.
export function beforeSendTransaction(event) {
  try {
    if (typeof event.transaction === "string") event.transaction = stripQuery(event.transaction);
    if (event.request && event.request.url) { event.request.url = stripQuery(event.request.url); delete event.request.query_string; }
    if (Array.isArray(event.spans)) {
      event.spans.forEach(s => {
        if (!s) return;
        if (typeof s.description === "string") s.description = s.description.replace(/(https?:\/\/\S+)/g, (u) => stripQuery(u));
        if (s.data) {
          for (const k of Object.keys(s.data)) {
            if (typeof s.data[k] === "string" && /url|http\.query|query/i.test(k)) s.data[k] = /query/i.test(k) && !/url/i.test(k) ? "" : stripQuery(s.data[k]);
          }
        }
      });
    }
    if (event.user) event.user = { id: event.user.id };
  } catch { /* never let scrubbing throw */ }
  return event;
}

// True when a DSN is configured — lets error UI tell the truth about whether an error
// was actually reported, instead of claiming "notified" when no DSN is set.
export function isSentryEnabled() {
  return !!import.meta.env.VITE_SENTRY_DSN;
}

// Initialize Sentry. Safe to call always — does nothing without a DSN.
export function initSentry() {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.1,
    integrations: [Sentry.browserTracingIntegration(), Sentry.breadcrumbsIntegration({ console: false })],
    // Don't attach request bodies; we scrub anyway, but belt-and-suspenders.
    sendDefaultPii: false,
    beforeSend,
    beforeBreadcrumb,
    beforeSendTransaction,
  });
}

// Tie errors to the signed-in user + their active company (ids only — no financials, no email).
export function setSentryUser(user, company) {
  if (!import.meta.env.VITE_SENTRY_DSN) return;
  Sentry.setUser(user ? { id: user.id } : null);
  Sentry.setTag("company_id", company?.id || null);
}

export function clearSentryUser() {
  if (!import.meta.env.VITE_SENTRY_DSN) return;
  Sentry.setUser(null);
  Sentry.setTag("company_id", null);
}

export { Sentry };
