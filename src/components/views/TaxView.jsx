import React from "react";
import { unsortedSpending, UNSORTED_COPY } from "../../lib/accountUse";   // C812
import { fmtMoney, fmtDate, todayLocal, fmtApprox } from "../../lib/format";
import { useERP } from "../ERPContext";
import LoadFailedNotice from "../LoadFailedNotice";
import { taxEstimate, getTaxDeadlines, deductionBreakdown, filedKey, taxYearFor1099, LEGAL_FORMS, taxProfileFrom, estimateTaxYearFor } from "../../lib/tax";
import { FILING_STATUSES } from "../../lib/taxGuidance.js";
import { mileageRatesFor } from "../../lib/mileage.js";
import { plan1099, plan1099Copy, plan1099ForYear, tracker1099Rows } from "../../lib/form1099";
import { taxPacketRows, taxPacketFilename, TAX_PACKET_HEADERS } from "../../lib/taxPacket.js";
import { downloadCSV } from "../../lib/insights";
import { sourcePurchaseLive } from "../../lib/depreciation.js";   // C705
import { vendorGroupKey } from "../../lib/vendorIdentity";
import { effectiveEstPaid, TAX_PAID_FOUND_COPY } from "../../lib/specialLines";   // C803
import PlatformPayouts from "../PlatformPayouts";   // C804

export default function TaxView() {
  const { invoices, contacts, currentCompany, setView, showNotification, getAccountByRole, CHART_OF_ACCOUNTS, supabase, setFiledDeadlines, hasAttester, companySettings, saveLegalForm, taxAssets, bankAccounts, filedDeadlinesPrev, cutoffDate, setEstPaidThisYear, estPaidPrevYear, estPaidFound, statementExceptions } = useERP();
  const fmt = fmtMoney;
  const year = new Date().getFullYear();
  const year1099 = taxYearFor1099();   // C549 — the year the next 1099 deadline is about
  // C693 — the device mirror is per YEAR: without the year, a new January showed last year's
  // estimated payments (and "Still owed" understated by them) until a row was saved.
  const lsKey = `cfai_tax_${currentCompany?.id || "x"}_${year}`;

  // Tax compliance state lives in Supabase (tax_settings). Falls back to the
  // legacy localStorage blob (and migrates it) or defaults until a row exists.
  const [taxState, setTaxState] = React.useState({ estPaid: 0, filed: {}, workFromHome: false });
  // C417 — did the read of the saved figures RUN? On a failed read the screen showed $0 of
  // estimated payments (and a "Still owed" inflated by the same amount), and a blur on the
  // input would have saved that 0 OVER the real figure. False → the box is replaced by a
  // notice and the save refuses.
  const [loadOk, setLoadOk] = React.useState(true);
  const rowExists = React.useRef(false);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!currentCompany?.id) return;
      let loaded = null; let ok = true;
      try {
        const { data, error } = await supabase.from("tax_settings")
          .select("*").eq("company_id", currentCompany.id).eq("tax_year", year).maybeSingle();
        if (error) { ok = false; console.warn("[tax_settings] load failed:", error.message); }
        if (!error && data) {
          rowExists.current = true;
          loaded = {
            estPaid: Number(data.estimated_payments_made) || 0,
            workFromHome: !!data.work_from_home,
            filed: (data.filed_deadlines && typeof data.filed_deadlines === "object" && !Array.isArray(data.filed_deadlines)) ? data.filed_deadlines : {},
          };
        }
      } catch (e) { ok = false; console.warn("[tax_settings] load error:", e?.message || e); }
      if (!cancelled) setLoadOk(ok);
      // the device-local mirror stands in only for a company with NO row yet — never for a read
      // that failed, where it could be stale against a figure the database holds
      if (!loaded && ok) {
        try { const ls = JSON.parse(localStorage.getItem(lsKey)); if (ls) loaded = { estPaid: Number(ls.estPaid) || 0, filed: ls.filed || {}, workFromHome: !!ls.workFromHome }; } catch {}
      }
      if (!cancelled && loaded) setTaxState(loaded);
    })();
    return () => { cancelled = true; };
  }, [currentCompany?.id, year]);

  const save = async (next) => {
    if (!loadOk) { showNotification && showNotification("We couldn't load your saved tax figures, so nothing can be changed here until the page reloads — nothing was saved.", "error"); return; }   // C417
    setTaxState(next);
    try { localStorage.setItem(lsKey, JSON.stringify(next)); } catch {} // keep a local mirror as a backup
    try {
      const payload = {
        company_id: currentCompany.id, tax_year: year,
        estimated_payments_made: Number(next.estPaid) || 0,
        work_from_home: !!next.workFromHome,
        filed_deadlines: next.filed || {},
      };
      // ★★ THIS USED TO FAIL TO A `console.warn` AND NOTHING ELSE. What is being saved here
      // is the figures a person typed — estimated payments made, which deadlines are filed —
      // so a silent failure means they enter their tax position, see no complaint, and find
      // it gone next time they open the page. **A silent failure of the user's own typing is
      // the worst kind**: they have no reason to suspect it and no way to notice.
      const { data, error } = await supabase.from("tax_settings")
        .upsert(payload, { onConflict: "company_id,tax_year" })
        .select("company_id");
      if (error || !data || !data.length) {
        console.error("[tax_settings] save failed:", error?.message || "no rows written");
        showNotification && showNotification("Couldn't save your tax figures — they haven't been kept. Please try again.", "error");
        return;
      }
      rowExists.current = true;
      setFiledDeadlines && setFiledDeadlines(next.filed || {});   // C388 — Home and the bell read this map
      setEstPaidThisYear && setEstPaidThisYear(Number(next.estPaid) || 0);   // C701 — and what's been paid
    } catch (e) {
      console.error("[tax_settings] save failed:", e?.message || e);
      showNotification && showNotification("Couldn't save your tax figures — they haven't been kept. Please try again.", "error");
    }
  };
  // ★ C803 — what the owner typed, or the federal tax payments the bank brought in — whichever is higher (never both)
  const estPaidTyped = Number(taxState.estPaid) || 0;
  const thisYearNow = new Date().getFullYear();
  const found = (estPaidFound && (year === thisYearNow ? estPaidFound.thisYear : year === thisYearNow - 1 ? estPaidFound.lastYear : null)) || { total: 0, count: 0 };
  const estPaid = effectiveEstPaid(estPaidTyped, found.total);
  const filed = taxState.filed || {};
  const workFromHome = !!taxState.workFromHome;

  const legalForm = companySettings?.legalForm || "";
  // ★ C678 — current IRS guidance (lib/taxGuidance.js): every spending account on its Schedule C
  // line, meals at 50%, entertainment 0%, the simplified home office, the current federal rules.
  // The home-office size is kept in the year's tax settings (filed_deadlines.home_office_sqft).
  // ★ C690 — the owner's filing status and other income, for the year's tax brackets.
  const profile = taxProfileFrom(filed, filedDeadlinesPrev || {});   // C693 — last year's answers carry forward
  const homeOfficeSqft = profile.homeOfficeSqft;
  const est = taxEstimate(invoices, year, estPaid, { chart: CHART_OF_ACCOUNTS || [], legalForm, assets: taxAssets || null, ...profile, priorProfile: taxProfileFrom(filedDeadlinesPrev || {}, filed), cutoffDate: cutoffDate || null });   // C683, C690, C695, C698
  const passThrough = legalForm !== "c_corp";
  // C705 — Schedule C line numbers only for a sole proprietor (a partnership files Form 1065, an S
  // corporation 1120-S, a C corporation 1120 — different lines)
  const scheduleC = !legalForm || legalForm === "sole_prop";
  // C704 — January's Q4 deadline is about LAST year: its own estimate, its own payments
  const lastYearEst = React.useMemo(() => taxEstimate(invoices, year - 1, estPaidPrevYear || 0, { chart: CHART_OF_ACCOUNTS || [], legalForm, assets: taxAssets || null, ...taxProfileFrom(filedDeadlinesPrev || {}, {}), priorProfile: taxProfileFrom({}, filedDeadlinesPrev || {}), cutoffDate: cutoffDate || null }),   // C712 — as Home and the assistant compute it
    [invoices, year, estPaidPrevYear, CHART_OF_ACCOUNTS, legalForm, taxAssets, filedDeadlinesPrev, cutoffDate]);
  const [otherDraft, setOtherDraft] = React.useState("");
  React.useEffect(() => { setOtherDraft(profile.otherIncome ? String(profile.otherIncome) : ""); }, [profile.otherIncome]);
  const [shareDraft, setShareDraft] = React.useState("");   // C703 — a partner's / shareholder's share
  React.useEffect(() => { setShareDraft(profile.ownerShareAssumed ? "" : String(Math.round(profile.ownerShare * 100))); }, [profile.ownerShare, profile.ownerShareAssumed]);
  const [healthDraft, setHealthDraft] = React.useState("");   // C700
  React.useEffect(() => { setHealthDraft(profile.healthPremiums ? String(profile.healthPremiums) : ""); }, [profile.healthPremiums]);
  const [wagesDraft, setWagesDraft] = React.useState("");
  React.useEffect(() => { setWagesDraft(profile.ownWages ? String(profile.ownWages) : ""); }, [profile.ownWages]);
  const deadlines = getTaxDeadlines(new Date(), { legalForm: legalForm || null });   // O140/C559
  const deductions = deductionBreakdown(invoices, year, getAccountByRole, { chart: CHART_OF_ACCOUNTS || [], legalForm, assets: taxAssets || null, ...profile });   // C692 — miles and home office from the profile
  // ★ C692 — business miles, by the IRS standard mileage rate (lib/mileage.js)
  const [milesDraft, setMilesDraft] = React.useState("");
  const [milesAfterDraft, setMilesAfterDraft] = React.useState("");
  React.useEffect(() => { setMilesDraft(profile.businessMiles ? String(profile.businessMiles) : ""); }, [profile.businessMiles]);
  React.useEffect(() => { setMilesAfterDraft(profile.businessMilesAfterChange != null ? String(profile.businessMilesAfterChange) : ""); }, [profile.businessMilesAfterChange]);
  const mileageRates = mileageRatesFor(year);
  const carRow = deductions.find(d => d.line === "9");
  const mileageInfo = carRow && carRow.mileage;
  const [sqftDraft, setSqftDraft] = React.useState("");
  React.useEffect(() => { setSqftDraft(homeOfficeSqft ? String(homeOfficeSqft) : ""); }, [homeOfficeSqft]);
  const homeOfficeApplies = !legalForm || legalForm === "sole_prop";
  const totalDeductible = deductions.reduce((s, d) => s + (d.amount || 0), 0);
  // ── 1099s ARE WORKED OUT, NOT COUNTED OFF A FLAG ─────────────────────────────
  // This used to count `is1099` — a badge that was effectively defaulted on, so on one
  // company nearly every supplier carried it: food, equipment, a utility, none of them
  // reportable. A 1099 is filed with the IRS under the accountant's name, and that count is
  // what tells them how much work there is.
  //
  // ★ THE VENDOR'S PAYMENTS COME FROM THE LEDGER, matched on the same grouping key the
  // vendor list uses (O111), so a supplier known by two names is one supplier here too.
  // ★★★ C316 — BOTH SIDES OF THIS LOOKUP MUST BE NORMALISED THE SAME WAY, AND THEY WERE
  // NOT. The map was keyed on the row's `vendor_key` (O111's grouping key: legal suffixes,
  // trailing periods and "&" all normalised away) and read with the CONTACT's raw name
  // lower-cased. "Hill Country Milling Co." therefore looked up `hill country milling co.`
  // against rows filed under `hill country milling` and found NOTHING — so the vendor's
  // payments read as $0, fell under the $600 threshold, and were never reported.
  //
  // ★★ THE FAILURE DIRECTION IS THE DANGEROUS ONE: A MISSING 1099, SILENTLY. The plan says
  // "nothing to file" for a supplier who is owed one, and there is no screen on which that
  // absence looks like anything. C256's own note names this exact failure — "otherwise
  // their payments split and both halves fall under the threshold, which is a wrong answer
  // that looks tidy" — it got the ROW side right and the CONTACT side wrong.
  const keyOf = React.useCallback((s) => vendorGroupKey(s) || String(s || "").trim().toLowerCase(), []);
  // ★★ C549 — THE 1099 YEAR IS NOT THIS SCREEN'S YEAR. Everything else here (the estimate,
  // the deduction tracker, the header) is about the calendar year in progress; a 1099 is about
  // the payments of the year before its deadline. The two coincide for nine months and diverge
  // every January, when this card would count three weeks of the new year while the tracker it
  // links to correctly lists the year just ended. One question, one year — `taxYearFor1099`.
  const plan = React.useMemo(() => plan1099ForYear({ invoices, contacts, chart: CHART_OF_ACCOUNTS, year: year1099, keyOf, bankAccounts: bankAccounts || [] }),   // C435 — one builder with Home and the bell
    [invoices, contacts, CHART_OF_ACCOUNTS, year1099, keyOf, bankAccounts]);
  const need1099 = plan.outstanding;

  const card = { background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, padding: "18px 20px" };

  // ★ C699 — the preparer's summary. Defaults to the year a preparer is working on: the one the
  // next 1099 deadline is about (last year from January to the filing season), else this year.
  // That year's own saved answers are read on click (this screen only loads this year's).
  const [packetYear, setPacketYear] = React.useState(year1099 < year ? year1099 : year);
  const [packetBusy, setPacketBusy] = React.useState(false);
  const downloadPacket = async () => {
    setPacketBusy(true);
    try {
      let rowFiled = packetYear === year ? filed : (filedDeadlinesPrev || {});
      let paidThatYear = packetYear === year ? estPaid : 0;
      if (packetYear !== year && currentCompany?.id) {
        // C701 — a failed read stops the download rather than writing "$0 paid" (C417's rule)
        let readErr = null;
        try {
          const { data, error } = await supabase.from("tax_settings").select("filed_deadlines, estimated_payments_made")
            .eq("company_id", currentCompany.id).eq("tax_year", packetYear).maybeSingle();
          if (error) readErr = error;
          if (data) { rowFiled = data.filed_deadlines || {}; paidThatYear = Number(data.estimated_payments_made) || 0; }
          else if (!error) rowFiled = {};
        } catch (err) { readErr = err; }
        if (readErr) { showNotification && showNotification(`We couldn't load your ${packetYear} tax answers, so the summary wasn't made — try again.`, "error"); return; }
      }
      // C701 — last year's summary uses LAST YEAR's answers only, never this year's (a preparer
      // can't tell a borrowed figure from a real one); this year's may carry last year's, said in the file
      const p = packetYear === year ? taxProfileFrom(rowFiled, filedDeadlinesPrev || {}) : taxProfileFrom(rowFiled, {});
      const opts = { chart: CHART_OF_ACCOUNTS || [], legalForm, assets: taxAssets || null, ...p };
      const e = taxEstimate(invoices, packetYear, paidThatYear, opts);
      const d = deductionBreakdown(invoices, packetYear, getAccountByRole, opts);
      const f99 = tracker1099Rows({ invoices, contacts, chart: CHART_OF_ACCOUNTS, year: packetYear, bankAccounts: bankAccounts || [] });
      const rows = taxPacketRows({ year: packetYear, companyName: currentCompany?.name || "", legalForm, profile: p, est: e, deductions: d,
        assets: ((taxAssets && taxAssets.assets) || []).filter(a => a && !a.deleted_at && sourcePurchaseLive(invoices, a.source_journal_entry_id)), estPaid: paidThatYear, form1099: f99, preparedOn: fmtDate(todayLocal()), cutoffDate: cutoffDate || null, yearSoFar: packetYear === year });
      const ok = downloadCSV(taxPacketFilename(currentCompany?.name, packetYear), TAX_PACKET_HEADERS, rows);
      showNotification && showNotification(ok === false ? "The download didn't start — try again." : `Your ${packetYear} tax summary is downloading.`, ok === false ? "error" : "success");
    } finally { setPacketBusy(false); }
  };

  const toggleFiled = key => save({ ...taxState, filed: { ...filed, [key]: !filed[key] } });

  // ★ C732 — TAXES, ANSWER FIRST. The page opened on a spreadsheet download, then six tiles, a
  // dozen inputs and paragraphs of rules, all open at once — the answer an owner came for ("how
  // much do I keep aside, and what's due next?") was in the middle of a grid. Now: the answer and
  // the next deadline at the top; the next three deadlines; then "Your tax details", "How we
  // worked this out" and the deductions folded (native <details> — closed until opened, and the
  // content stays in the page). The 1099 card rises to the top only when something needs filing.
  // Nothing was removed.
  const isFiledD = d => !!filed[filedKey(d)] || !!(filedDeadlinesPrev || {})[filedKey(d)];   // C704
  const upcoming = deadlines.filter(d => !isFiledD(d)).slice(0, 3);
  const laterDeadlines = deadlines.filter(d => !upcoming.includes(d));
  const nextDl = upcoming[0] || null;
  const nextEst = nextDl && nextDl.est ? (estimateTaxYearFor(nextDl) === year ? est : lastYearEst) : null;
  const assumptions = [
    ...(passThrough && profile.assumed ? ["you file single with no other income"] : []),
    ...(!legalForm ? ["every deadline applies to you (you haven't said how your business files)"] : []),
  ];
  // open on arrival while the filing type is unknown — decided once, so answering it doesn't snap
  // the section shut while the rest of it is being filled in
  const [detailsOpenAtFirst] = React.useState(() => !legalForm);
  const deductionsNeedInput = homeOfficeApplies && (!homeOfficeSqft || !profile.businessMiles);
  const foldCard = { ...card, marginBottom: 16, padding: 0, overflow: "hidden" };
  const foldSummary = { padding: "16px 20px", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--sc-text)" };
  const foldHint = { fontWeight: 400, color: "var(--sc-text-2)", fontSize: 12 };
  const deadlineRow = d => {
          const isFiled = !!filed[filedKey(d)] || !!(filedDeadlinesPrev || {})[filedKey(d)];   // C704 — a Q4 payment marked in December
          return (
            <div key={`${d.key}-${d.year}`} className="sc-deadline-row" style={{ display: "flex", alignItems: "center", gap: 14, padding: "13px 20px", borderBottom: "1px solid var(--sc-surface-2)", opacity: isFiled ? 0.55 : 1 }}>
              <div style={{ width: 6, height: 38, borderRadius: 3, background: isFiled ? "var(--sc-text-mut)" : d.color, flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, textDecoration: isFiled ? "line-through" : "none" }}>{d.plain}</div>
                <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 2 }}>
                  {d.date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                  {d.est && (() => { const e = estimateTaxYearFor(d) === year ? est : lastYearEst; return e && e.quarterly > 0 ? <span> · est. {fmt(e.quarterly)}{e === lastYearEst ? ` (for ${year - 1})` : ""}</span> : null; })()}
                  {" · "}<a href={d.url} target="_blank" rel="noreferrer" style={{ color: "var(--sc-gold)" }}>{d.form} ↗</a>
                </div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: isFiled ? "var(--sc-text-mut)" : d.color }}>{isFiled ? "Done" : d.days === 0 ? "Due today" : `${d.days} days`}</div>
              </div>
              <button onClick={() => toggleFiled(`${d.key}-${d.year}`)} title="Mark as filed/paid"
                style={{ flexShrink: 0, padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer", background: isFiled ? "var(--sc-success-soft)" : "var(--sc-surface-2)", border: `1px solid ${isFiled ? "var(--sc-success-soft)" : "var(--sc-border-2)"}`, color: isFiled ? "var(--sc-success)" : "var(--sc-text-2)" }}>
                {isFiled ? "✓ Filed" : "Mark filed"}
              </button>
              {/* C579 — "Remind me" showed a toast and set nothing; a reminder that does not remind is
                  worse than none. Deadlines inside the window already come to Home's waiting list. */}
            </div>
          );
  };

  const unsorted = unsortedSpending(statementExceptions || []);   // C812
  return (
    <div style={{ maxWidth: 960 }}>
      <div style={{ marginBottom: 22 }}>
        <h1 style={{ fontSize: 28, fontWeight: 600, margin: 0, letterSpacing: -0.5 }}>Taxes</h1>
        <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 6 }}>What to keep aside, what's due next, and what you can deduct — worked out from your books.</div>
      </div>

      {/* ── ★ C732 — THE ANSWER: what to keep aside, and the next deadline ── */}
      <div data-tax-answer style={{ ...card, marginBottom: 16, padding: "22px 24px" }}>
        <div style={{ fontSize: 13, color: "var(--sc-text-2)", fontWeight: 600 }}>Keep aside for taxes · {year}</div>
        <div data-tax-keep style={{ fontSize: 34, fontWeight: 700, fontFamily: "'DM Mono',monospace", marginTop: 4, letterSpacing: -0.5, color: est.owed > 0 ? "var(--sc-text)" : "var(--sc-success)" }}>{est.owed > 0 ? fmtApprox(est.owed) : "$0"}</div>
        <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 4 }}>
          {est.owed > 0
            ? `On this year's profit so far (${fmt(est.net)})${estPaid > 0 ? `, after the ${fmt(estPaid)} you've already paid` : ""}.`
            : est.total > 0 ? "What you've already paid covers this year's profit so far." : "No taxable profit yet this year, so nothing to keep aside."}
        </div>
        {nextDl && (
          <div data-tax-next style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--sc-surface-2)", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Next: {nextDl.plain}</div>
              <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 2 }}>
                {nextDl.date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} · {nextDl.days === 0 ? "due today" : `in ${nextDl.days} day${nextDl.days === 1 ? "" : "s"}`}
                {nextEst && nextEst.quarterly > 0 ? ` · pay about ${fmt(nextEst.quarterly)}${nextEst === lastYearEst ? ` (for ${year - 1})` : ""}` : ""}
              </div>
            </div>
            {nextDl.url && <a href={nextDl.url} target="_blank" rel="noreferrer" style={{ padding: "8px 14px", borderRadius: 8, fontSize: 13, fontWeight: 600, background: "var(--sc-gold)", color: "var(--sc-on-accent)", textDecoration: "none" }}>Pay or file ↗</a>}
          </div>
        )}
        {unsorted.count > 0 && (
          <div data-tax-unsorted style={{ fontSize: 12.5, color: "var(--sc-warning)", marginTop: 12, lineHeight: 1.5 }}>
            {UNSORTED_COPY.line(unsorted.count, fmt(unsorted.amount))}{" "}
            <button onClick={() => setView("home")} style={{ background: "none", border: "none", padding: 0, color: "var(--sc-gold)", fontWeight: 600, cursor: "pointer", fontSize: 12.5 }}>{UNSORTED_COPY.go}</button>
          </div>
        )}
        {assumptions.length > 0 && <div data-tax-assumes style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 12 }}>This assumes {assumptions.join(" and ")} — open “Your tax details” below for a closer figure.</div>}
        {!loadOk && <div style={{ marginTop: 14 }}><LoadFailedNotice what="saved tax figures" table="tax_settings" /></div>}
      </div>

      {/* ★ C804 — platforms that pay net of their fees: add the fees back so income matches their 1099-K (this year, and last year's return) */}
      <PlatformPayouts years={[year, year - 1]} />

      {/* 1099s rise to the top only when something needs filing */}
      {need1099 > 0 && (<>
      {/* ── 1099 INTEGRATION ── */}
      <div style={{ ...card, marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>1099 contractors</div>
          <div style={{ fontSize: 12, color: need1099 > 0 ? "var(--sc-warning)" : "var(--sc-text-2)", marginTop: 3 }}>
            {plan1099Copy(plan, { year: year1099 })}
          </div>
        </div>
        <button onClick={() => setView("tax1099")} style={{ padding: "9px 18px", borderRadius: 10, fontSize: 13, fontWeight: 600, background: "var(--sc-gold-soft)", border: "1px solid var(--sc-gold-soft)", color: "var(--sc-gold)", cursor: "pointer" }}>Open 1099 tracker →</button>
      </div>
      </>)}

      {/* ── DEADLINE TRACKER — the next three; the rest folded ── */}
      <div style={{ ...card, marginBottom: 16, padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--sc-surface-2)", fontSize: 13, fontWeight: 600 }}>Upcoming tax deadlines</div>
        {upcoming.length ? upcoming.map(deadlineRow) : <div style={{ padding: "14px 20px", fontSize: 13, color: "var(--sc-text-2)" }}>Nothing due — every deadline here is marked done.</div>}
        {laterDeadlines.length > 0 && (
          <details data-tax-more-deadlines>
            <summary style={{ ...foldSummary, fontWeight: 500, color: "var(--sc-gold)" }}>More deadlines ({laterDeadlines.length})</summary>
            {laterDeadlines.map(deadlineRow)}
          </details>
        )}
      </div>

      {/* ── YOUR TAX DETAILS — open until the business's filing type is set ── */}
      <details data-tax-details open={detailsOpenAtFirst} style={foldCard}>
        <summary style={foldSummary}>Your tax details <span style={foldHint}>— how your business files, how you file, other income, payments made</span></summary>
        {/* ★★ O140/C559 — THE CALENDAR NEEDS TO KNOW HOW THE BUSINESS FILES. Until it does it shows
            every deadline (a partnership return to a sole owner, a personal return to a
            corporation), and says so rather than leaving the reader to wonder. The control sits
            beside the list it changes (O129). */}
        <div style={{ padding: "12px 20px", borderBottom: "1px solid var(--sc-surface-2)", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <label htmlFor="tax-legal-form" style={{ fontSize: 12, color: "var(--sc-text-2)" }}>How does your business file taxes?</label>
          <select id="tax-legal-form" value={legalForm} onChange={e => saveLegalForm && saveLegalForm(e.target.value)}
            style={{ flex: "1 1 260px", padding: "7px 10px", borderRadius: 8, border: "1px solid var(--sc-border-2)", fontSize: 13, color: "var(--sc-text)", background: "var(--sc-surface)" }}>
            <option value="">I'm not sure</option>
            {LEGAL_FORMS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          {!legalForm && (
            <div style={{ fontSize: 12, color: "var(--sc-text-mut)", flexBasis: "100%" }}>
              Until you choose, we show every deadline — some of them won't apply to your business.
            </div>
          )}
        </div>
        <div style={{ padding: "0 20px 18px" }}>
        {passThrough && (
          <div data-tax-profile style={{ marginTop: 14, padding: "12px 14px", background: "var(--sc-bg)", border: "1px solid var(--sc-surface-2)", borderRadius: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>For a closer estimate</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <label style={{ fontSize: 12, color: "var(--sc-text-2)" }}>How you file:</label>
              <select disabled={!loadOk} value={profile.assumed ? "" : profile.filingStatus}
                onChange={e => save({ ...taxState, filed: { ...filed, filing_status: e.target.value || null } })}
                style={{ background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", fontSize: 13, color: "var(--sc-text)" }}>
                <option value="">Choose…</option>
                {FILING_STATUSES.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
              {(legalForm === "partnership" || legalForm === "s_corp") && (<>
                <label style={{ fontSize: 12, color: "var(--sc-text-2)" }}>Your share of the profit (%):</label>
                <input type="number" min="0" max="100" disabled={!loadOk} value={shareDraft} placeholder="100" onChange={e => setShareDraft(e.target.value)}
                  onBlur={() => { const raw = String(shareDraft).trim(); const v = raw === "" ? null : Math.max(0, Math.min(100, Number(raw) || 0)); if (v !== (profile.ownerShareAssumed ? null : Math.round(profile.ownerShare * 100))) save({ ...taxState, filed: { ...filed, owner_share: v } }); }}
                  style={{ width: 70, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", fontSize: 13, color: "var(--sc-text)", outline: "none" }} />
              </>)}
              <label style={{ fontSize: 12, color: "var(--sc-text-2)" }}>Your pay from a job this year:</label>
              <input type="number" min="0" disabled={!loadOk} value={wagesDraft} placeholder="0" onChange={e => setWagesDraft(e.target.value)}
                onBlur={() => { const v = Math.max(0, Math.round(Number(wagesDraft) || 0)); if (v !== profile.ownWages || profile.carried) save({ ...taxState, filed: { ...filed, own_wages: v } }); }}
                style={{ width: 130, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", fontSize: 13, color: "var(--sc-text)", outline: "none" }} />
              <label style={{ fontSize: 12, color: "var(--sc-text-2)" }}>Other household income (a spouse's pay, interest):</label>
              <input type="number" min="0" disabled={!loadOk} value={otherDraft} placeholder="0" onChange={e => setOtherDraft(e.target.value)}
                onBlur={() => { const v = Math.max(0, Math.round(Number(otherDraft) || 0)); if (v !== profile.otherIncome || profile.carried) save({ ...taxState, filed: { ...filed, other_income: v } }); }}
                style={{ width: 130, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", fontSize: 13, color: "var(--sc-text)", outline: "none" }} />
            </div>
            <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginTop: 8 }}>
              {profile.assumed ? "Until you choose, we assume you file single with no other income. " : profile.carried ? "Carried over from last year — change anything that's different this year. " : ""}
              {(legalForm === "partnership" || legalForm === "s_corp") && profile.ownerShareAssumed ? "We've assumed you own all of the business — enter your share so the tax is on your part only. " : ""}
              {est.total < 0 ? "Your business lost money, which lowers the tax on your other income. " : ""}
              The federal figure is the extra tax this business adds, after the {fmt(est.standardDeduction)} standard deduction and the 20% small-business deduction — a paycheck's withholding already covers the tax on a job.
              {est.qbiMayBeLimited ? " At this income the 20% small-business deduction can be limited — your tax preparer will check." : ""}
            </div>
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
          <label style={{ fontSize: 12, color: "var(--sc-text-2)" }}>Estimated payments already made this year:</label>
          <input type="number" disabled={!loadOk} defaultValue={estPaidTyped || ""} placeholder="0" onBlur={e => save({ ...taxState, estPaid: parseFloat(e.target.value) || 0 })}
            style={{ width: 140, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", fontSize: 13, color: "var(--sc-text)", outline: "none" }} />
          <span style={{ fontSize: 11, color: "var(--sc-text-mut)" }}>Updates what to keep aside, at the top.</span>
        </div>
        {found.count > 0 && <div data-tax-paid-found style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 8 }}>{TAX_PAID_FOUND_COPY(found, estPaidTyped)}</div>}
        </div>
      </details>

      {/* ── HOW WE WORKED THIS OUT ── */}
      <details data-tax-how style={foldCard}>
        <summary style={foldSummary}>How we worked this out <span style={foldHint}>— the tax for the year, piece by piece, and what to pay each quarter</span></summary>
        <div style={{ padding: "0 20px 18px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14 }}>
          {[
            ["Profit so far this year", fmt(est.net), est.net >= 0 ? "var(--sc-text)" : "var(--sc-error)"],
            [legalForm === "c_corp" ? "Corporate income tax (21%)" : `Federal income tax (${year} brackets)`, fmt(est.federal), "var(--sc-text)"],   // C690
            // C685 — an S corporation's or C corporation's profit carries no self-employment tax; the owner's payroll covers it
            [legalForm === "s_corp" || legalForm === "c_corp" ? "Self-employment tax (none — your payroll covers it)" : "Self-Employment Tax (15.3%)", fmt(est.seTax), "var(--sc-text)"],
            ["Estimated tax for the year", fmt(est.total), "var(--sc-gold)"],
            ["Estimated Payments Made", fmt(estPaid), "var(--sc-success)"],
            ["Still Owed", fmt(est.owed), est.owed > 0 ? "var(--sc-warning)" : "var(--sc-success)"],
          ].map(([k, v, col]) => (
            <div key={k} style={{ background: "var(--sc-bg)", border: "1px solid var(--sc-surface-2)", borderRadius: 10, padding: "12px 14px" }}>
              <div style={{ fontSize: 11, color: "var(--sc-text-2)", marginBottom: 5 }}>{k}</div>
              <div style={{ fontSize: 20, fontWeight: 700, fontFamily: "'DM Mono',monospace", color: col }}>{v}</div>
            </div>
          ))}
        </div>
        {/* ★ C695 — what to pay each quarter, by the IRS safe harbor */}
        {est.total > 0 && (
          <div data-safe-harbor style={{ fontSize: 12, color: "var(--sc-text)", marginTop: 12 }}>
            {est.safeHarbor?.basis === "last_year" ? (<>
              <strong>Pay about {fmt(est.quarterly)} each quarter</strong>{" "}
              {`— ${est.safeHarbor.factor > 1 ? "110%" : "100%"} of last year's tax from the business (${fmt(est.safeHarbor.lastYearTax)}, from your books — if last year's tax return shows a different figure, use that). Paid by each deadline, this avoids an underpayment penalty whatever this year turns out to be (assuming any job's withholding covers the rest); anything more you owe is due in April.`}
              {est.safeHarbor.behind > 0 && <div data-behind style={{ marginTop: 6, color: "var(--sc-warning)" }}>{`You're about ${fmt(est.safeHarbor.behind)} behind on this year's earlier payments — pay that now to catch up. Paying on time from here doesn't undo a late quarter, so ask your tax preparer whether a small penalty applies.`}</div>}
            </>) : est.safeHarbor?.basis === "so_far" ? (<>
              <strong>Pay about {fmt(est.quarterly)} by the next deadline</strong>{" "}
              — the tax on this year's profit so far, less what you've already paid. Paying as you go like this keeps you close to what you'll owe; your tax preparer can tell you the exact amount that avoids a penalty.
            </>) : (<><strong>Pay about {fmt(est.quarterly)} each quarter</strong> — a quarter of this year's estimate.</>)}
          </div>
        )}
        <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginTop: 10 }}>This is an estimate. Consult your tax advisor for exact amounts.</div>
        </div>
      </details>

      {/* ── DEDUCTION TRACKER ── */}
      <details data-tax-deductions style={foldCard}>
        <summary style={foldSummary}>Deductions tracker · {year} <span style={foldHint}>— {fmt(totalDeductible)} so far, est. tax savings ≈ <span style={{ color: "var(--sc-success)", fontWeight: 600 }}>{fmt(totalDeductible * est.marginalRate)}</span>{deductionsNeedInput ? " · add your home office and business miles here" : ""}</span></summary>
        <div style={{ borderTop: "1px solid var(--sc-surface-2)" }}>
        {deductions.filter(d => !d.ask && d.line !== "none" && d.line !== "30" && d.line !== "personal").map(d => (   // C703 — personal-return items have their own rows
          <div key={d.key} data-deduction-line={d.line} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 20px", borderBottom: "1px solid var(--sc-surface-2)" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>{d.label}{scheduleC && <span style={{ fontSize: 11, color: "var(--sc-text-mut)", fontWeight: 400 }}> · line {d.line}</span>}</div>
              <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginTop: 2 }}>{d.hint}{d.notDeductible > 0.004 ? ` · ${fmt(d.notDeductible)} of this doesn't count (meals count at 50%)` : ""}{d.mileage ? " · your car by the IRS mileage rate, plus parking and tolls" : d.taxAdjusted ? " · for tax, equipment is mostly deducted in full in the year you start using it, not spread out like in your books" : ""}{d.vehicleCapped > 0.004 ? ` · the IRS caps a car's write-off each year, so ${fmt(d.vehicleCapped)} of it comes off in later years (no cap if it weighs over 6,000 lbs, like a full-size pickup or SUV)` : ""}</div>
            </div>
            <div style={{ textAlign: "right", minWidth: 110 }}>
              <div style={{ fontSize: 15, fontWeight: 700, fontFamily: "'DM Mono',monospace", color: "var(--sc-text)" }}>{fmt(d.amount)}</div>
              <div style={{ fontSize: 11, color: "var(--sc-success)" }}>~{fmt(d.amount * est.marginalRate)} saved</div>
            </div>
          </div>
        ))}
        {deductions.filter(d => d.line === "none").map(d => (
          <div key={d.key} data-deduction-line="none" style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 20px", borderBottom: "1px solid var(--sc-surface-2)" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>Not deductible</div>
              <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginTop: 2 }}>{d.hint} — entertainment, fines and income tax don't reduce your tax</div>
            </div>
            <div style={{ textAlign: "right", minWidth: 110, fontSize: 13, fontFamily: "'DM Mono',monospace", color: "var(--sc-text-mut)" }}>{fmt(d.raw)}</div>
          </div>
        ))}
        {/* ★ C678 — the home office by the IRS simplified method: $5 a square foot, up to 300. */}
        {homeOfficeApplies && (
          <div data-home-office style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 20px", borderBottom: "1px solid var(--sc-surface-2)", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>Home office <span style={{ fontSize: 11, color: "var(--sc-text-mut)", fontWeight: 400 }}>· line 30</span></div>
              <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginTop: 2 }}>If part of your home is used only and regularly for work, enter its size. We use the IRS simplified method: $5 a square foot, up to 300 sq ft ($1,500).</div>
            </div>
            <input type="number" inputMode="numeric" min="0" max="300" placeholder="sq ft" value={sqftDraft} onChange={e => setSqftDraft(e.target.value)}
              onBlur={() => { const v = Math.max(0, Math.min(300, Math.floor(Number(sqftDraft) || 0))); if (v !== homeOfficeSqft) save({ ...taxState, filed: { ...filed, home_office_sqft: v } }); }}
              style={{ width: 90, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", color: "var(--sc-text)", fontSize: 13 }} />
            <div style={{ textAlign: "right", minWidth: 110, fontSize: 15, fontWeight: 700, fontFamily: "'DM Mono',monospace" }}>{fmt((deductions.find(d => d.line === "30") || {}).amount || 0)}</div>
            {homeOfficeSqft > 0 && ((deductions.find(d => d.line === "30") || {}).amount || 0) < Math.min(300, homeOfficeSqft) * 5 && (
              <div style={{ fontSize: 11, color: "var(--sc-text-mut)", width: "100%" }}>Limited to what the business made after its other costs — the home office can't create a loss, and nothing carries over with this method.</div>
            )}
          </div>
        )}
        {/* ★ C692 — the car by the IRS standard mileage rate (sole proprietor, Schedule C line 9). */}
        {homeOfficeApplies && (
          <div data-mileage style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 20px", borderBottom: "1px solid var(--sc-surface-2)", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>Business miles <span style={{ fontSize: 11, color: "var(--sc-text-mut)", fontWeight: 400 }}>· line 9</span></div>
              <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginTop: 2 }}>
                Miles you drove for work this year (not your commute). We use the IRS rate — {mileageRates.map((r, i) => `${(r.rate * 100).toFixed(1).replace(/\.0$/, "")}¢ a mile${mileageRates.length > 1 ? (i === 0 ? " until " + fmtDate(mileageRates[1].from) : " from then") : ""}`).join(", ")} — which covers gas, repairs and insurance. Parking and tolls still count on top. Keep a simple log of your trips.
                {mileageInfo && mileageInfo.assumedSplit ? ` We've assumed your miles were spread evenly through the year; enter the miles from ${fmtDate(mileageRates[1].from)} for an exact figure.` : ""}
                {mileageInfo && mileageInfo.replaced > mileageInfo.amount ? ` The car costs you recorded (${fmt(mileageInfo.replaced)}) are more than the mileage rate gives — if you've never used the mileage rate for this car, deducting actual costs may save more; ask your tax preparer.` : ""}
              </div>
            </div>
            <input type="number" inputMode="numeric" min="0" placeholder="miles" value={milesDraft} onChange={e => setMilesDraft(e.target.value)}
              onBlur={() => { const v = Math.max(0, Math.floor(Number(milesDraft) || 0)); if (v !== profile.businessMiles) save({ ...taxState, filed: { ...filed, business_miles: v } }); }}
              style={{ width: 90, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", color: "var(--sc-text)", fontSize: 13 }} />
            {mileageRates.length > 1 && (
              <input type="number" inputMode="numeric" min="0" placeholder={`since ${fmtDate(mileageRates[1].from)}`} value={milesAfterDraft} onChange={e => setMilesAfterDraft(e.target.value)}
                onBlur={() => { const raw = String(milesAfterDraft).trim(); const v = raw === "" ? null : Math.max(0, Math.floor(Number(raw) || 0)); if (v !== profile.businessMilesAfterChange) save({ ...taxState, filed: { ...filed, business_miles_after_change: v } }); }}
                style={{ width: 120, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", color: "var(--sc-text)", fontSize: 13 }} />
            )}
            <div style={{ textAlign: "right", minWidth: 110, fontSize: 15, fontWeight: 700, fontFamily: "'DM Mono',monospace" }}>{fmt(mileageInfo ? mileageInfo.amount : 0)}</div>
          </div>
        )}
        {deductions.filter(d => d.ask && legalForm !== "c_corp").map(d => (   // C705 — a C corporation's owners have none of these here
          <div key={d.key} style={{ padding: "12px 20px", borderBottom: "1px solid var(--sc-surface-2)" }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{d.label}</div>
            <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginTop: 2 }}>{legalForm === "s_corp" ? (d.key === "retirement" ? "As an S corporation owner, what you can put into a retirement plan is based on the salary the company pays you, not its profit — your tax preparer or plan provider can work it out." : "") : d.hint}</div>
            {/* ★ C696 — the room, worked out from this year's profit so far, and what it would save */}
            {/* ★ C700 — premiums the owner pays, counted in the estimate (sole proprietor / partner) */}
            {d.key === "health" && legalForm === "s_corp" && (
              <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginTop: 6 }}>As an S corporation owner, health insurance the company pays and adds to your W-2 is deducted on your personal return — your tax preparer handles it, so it isn't in this estimate.</div>
            )}
            {d.key === "health" && legalForm !== "s_corp" && legalForm !== "c_corp" && (
              <div data-health-premiums style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
                <label style={{ fontSize: 12, color: "var(--sc-text-2)" }}>Health insurance you pay for yourself (and family) this year:</label>
                <input type="number" min="0" disabled={!loadOk} value={healthDraft} placeholder="0" onChange={e => setHealthDraft(e.target.value)}
                  onBlur={() => { const v = Math.max(0, Math.round(Number(healthDraft) || 0)); if (v !== profile.healthPremiums || profile.carried) save({ ...taxState, filed: { ...filed, health_premiums: v } }); }}
                  style={{ width: 120, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", fontSize: 13, color: "var(--sc-text)", outline: "none" }} />
                {est.healthDeduction > 0 && <span style={{ fontSize: 12, color: "var(--sc-success)" }}>{fmt(est.healthDeduction)} counted in your estimate</span>}
                {d.booked > 0 && !(profile.healthPremiums > 0) && <div style={{ fontSize: 11, color: "var(--sc-text-2)", width: "100%" }}>Your books show {fmt(d.booked)} paid from the business for health insurance — it counts here, on your personal return, not as a business cost.</div>}
                <div style={{ fontSize: 11, color: "var(--sc-text-mut)", width: "100%" }}>It lowers your income tax (not self-employment tax), up to your business profit. It doesn't count for any month you could have joined a plan through a job — yours or a spouse's.</div>
              </div>
            )}
            {d.key === "retirement" && d.booked > 0 && (
              <div style={{ fontSize: 11, color: "var(--sc-text-2)", marginTop: 6 }}>Your books show {fmt(d.booked)} paid into your own retirement plan from the business — it counts on your personal return (it lowers income tax, not self-employment tax), and it's in your estimate.</div>
            )}
            {d.key === "retirement" && est.retirement && est.retirement.sep > 0 && (
              <div data-retirement-room style={{ fontSize: 12, color: "var(--sc-text)", marginTop: 6 }}>
                From your profit so far, you could put up to <strong>{fmt(est.retirement.sep)}</strong> into a SEP-IRA (saving about {fmt(est.retirement.sepSaves)} in tax this year){est.retirement.hasEmployees ? "" : <>, or up to <strong>{fmt(est.retirement.solo401k)}</strong> into a Solo 401(k) (saving about {fmt(est.retirement.solo401kSaves)}){est.retirement.catchUp50 > 0 ? ` — the Solo 401(k) allows ${fmt(est.retirement.catchUp50)} more if you're 50 or older${est.retirement.catchUp6063 > est.retirement.catchUp50 ? ` (${fmt(est.retirement.catchUp6063)} at 60–63)` : ""}` : ""}</>}.
                {est.retirement.hasEmployees ? " Because you have employees, a SEP must give them the same percentage, and a Solo 401(k) isn't available — ask your tax preparer which plan fits." : ""}
                {!est.retirement.hasEmployees && est.retirement.hasJob ? " If you also save in a 401(k) at your job, that counts against the Solo 401(k)'s employee limit." : ""}
                {" "}Both can be opened for this year until your tax return is due (a new Solo 401(k) by the return's original due date).
              </div>
            )}
          </div>
        ))}
        </div>
      </details>

      {/* ── FOR YOUR TAX PREPARER ── */}
      {/* ── ★ C699 — ONE FILE FOR THE TAX PREPARER ── */}
      <div data-tax-packet style={{ ...card, marginBottom: 16, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>For your tax preparer</div>
          <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 3 }}>One spreadsheet with your income, spending by tax-form line, miles, home office, equipment, estimated payments and 1099s — the things a preparer asks for.</div>
        </div>
        <select value={packetYear} onChange={e => setPacketYear(Number(e.target.value))}
          style={{ background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 10px", fontSize: 13, color: "var(--sc-text)" }}>
          {[year - 1, year].map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <button onClick={downloadPacket} disabled={packetBusy}
          style={{ padding: "8px 14px", borderRadius: 8, fontSize: 13, fontWeight: 600, background: "var(--sc-gold)", border: "none", color: "var(--sc-on-accent)", cursor: packetBusy ? "wait" : "pointer" }}>
          {packetBusy ? "Preparing…" : "Download"}
        </button>
      </div>

      {need1099 <= 0 && (<>
      {/* ── 1099 INTEGRATION ── */}
      <div style={{ ...card, marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>1099 contractors</div>
          <div style={{ fontSize: 12, color: need1099 > 0 ? "var(--sc-warning)" : "var(--sc-text-2)", marginTop: 3 }}>
            {plan1099Copy(plan, { year: year1099 })}
          </div>
        </div>
        <button onClick={() => setView("tax1099")} style={{ padding: "9px 18px", borderRadius: 10, fontSize: 13, fontWeight: 600, background: "var(--sc-gold-soft)", border: "1px solid var(--sc-gold-soft)", color: "var(--sc-gold)", cursor: "pointer" }}>Open 1099 tracker →</button>
      </div>
      </>)}

      {/* ── DISCLAIMERS ── */}
      <div data-tax-disclaimer style={{ padding: "4px 4px 0" }}>
        <div style={{ fontSize: 12, color: "var(--sc-text-mut)", lineHeight: 1.6 }}>
          Tax estimates are for planning purposes only and are based on general federal tax rates. State taxes, deductions and your specific situation can change what you actually owe by a lot. Always consult a qualified tax professional before filing.
        </div>
        {/* ★★★ C550 — THIS PROMISED A REVIEW NOBODY MAY BE DOING, AND NAMED A PRODUCT THAT DOES
            NOT EXIST. It read "Your CFAI advisor reviews your books monthly and can provide
            personalized guidance" — "CFAI" is the old working name, surviving in exactly one
            user-visible string (and in a localStorage key just above), and the sentence is FALSE
            for anyone who signed up alone: `O131`/`D2` record that a solo owner has no reviewer
            until they invite an accountant. Sitting directly under a tax disclaimer, on the
            screen about money owed to the IRS, it is the worst place in the product to overstate
            who is watching. `hasAttester` already answers this and DEFAULTS TRUE, so a failed
            membership read can never manufacture "you have no accountant" (O131's own rule). */}
        <div style={{ fontSize: 12, color: "var(--sc-text-2)", lineHeight: 1.6, marginTop: 6 }}>
          {/* C739 — the Shadow team is every client's reviewer */}
          Questions? Ask the assistant, or ask our team to go through these figures with you.
        </div>
      </div>
    </div>
  );
}
