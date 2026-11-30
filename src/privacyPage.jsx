// ★ C809 — the privacy policy at its own address (www.shadowcfo.org/privacy), for anyone who isn't signed in:
// Plaid's Production review asks for a link, and a pop-up inside the app has none. It renders the SAME LegalView
// the app shows, so the two can never say different things. No sign-in, no Supabase, no Sentry.
import React from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import LegalView from "./components/LegalView.jsx";

const initialTab = /terms/i.test(window.location.hash) ? "terms" : "privacy";
ReactDOM.createRoot(document.getElementById("root")).render(
  <LegalView initialTab={initialTab} onBack={() => { window.location.href = "/"; }} />
);
