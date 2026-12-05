// C834 — "Yes, start from $X" did nothing: it held the "opening" in-flight lock and called the
// guarded postOpeningBalances, which asked for the same lock and was refused as a double-click.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { makeKeyedInFlight } from "../src/lib/oneInFlight.js";

const app = readFileSync("src/App.jsx", "utf8");

describe("C834 — confirming the statement's starting balance actually saves it", () => {
  it("★★★ the mechanism: a guarded action that calls another guarded action with the same key is refused", async () => {
    const g = makeKeyedInFlight();
    let posted = false;
    const post = () => g.run("opening", async () => { posted = true; return true; });
    const confirm = () => g.run("opening", async () => post());
    expect(await confirm()).toBe(false);   // the inner call was refused…
    expect(posted).toBe(false);            // …and nothing was saved — the live bug
    // calling the un-guarded body from inside the lock works
    const postOnce = async () => { posted = true; return true; };
    const confirm2 = () => g.run("opening", async () => postOnce());
    expect(await confirm2()).toBe(true);
    expect(posted).toBe(true);
  });

  it("★★★ the confirm calls the un-guarded body, never the guarded wrapper", () => {
    const start = app.indexOf("const confirmOpeningFromStatementOnce = async");
    const body = app.slice(start, app.indexOf("const dismissOpeningProposal", start));
    expect(body).toMatch(/await postOpeningBalancesOnce\(\{ \[p\.accountCode\]: Number\(p\.openingBalance\) \}, \{ asOf: p\.periodStart \}\)/);
    expect(body).not.toMatch(/await postOpeningBalances\(/);
  });

  it("★★ and no other guarded handler calls a guarded wrapper under the same key", () => {
    // every `X = (...) => moneyMoves.current.run(KEY, () => XOnce(...))`: XOnce must not call another wrapper with KEY
    const wrappers = [...app.matchAll(/const (\w+) = \([^)]*\) => moneyMoves\.current\.run\(("[^"]+"|`[^`]+`), \(\) => (\w+Once)\(/g)]
      .map((m) => ({ name: m[1], key: m[2], once: m[3] }));
    expect(wrappers.length).toBeGreaterThan(5);
    for (const w of wrappers) {
      const start = app.indexOf(`const ${w.once} = async`);
      if (start < 0) continue;
      const next = app.indexOf("\n  const ", start + 10);
      const body = app.slice(start, next < 0 ? undefined : next);
      for (const other of wrappers.filter((o) => o.key === w.key && o.name !== w.name)) {
        expect(body, `${w.once} calls ${other.name} under the same lock ${w.key}`).not.toMatch(new RegExp(`\\b${other.name}\\(`));
      }
    }
  });
});
