import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// C837 — C834's class, made impossible to reintroduce quietly. "Yes, start from $X" held the
// "opening" lock and called postOpeningBalances, which asked for the same lock, was refused as a
// double-click, and returned false. Nothing was said, nothing was saved — a tester pressed the
// button and the app did nothing. The lock is right for a double-click and fatal for a call from
// inside itself, so: no guarded body may reach (directly or through any helper) a guarded wrapper
// that takes a lock it might already hold.

const src = readFileSync("src/App.jsx", "utf8");

// Every function declared at the ERP's own indent: `  const name = … =>`.
function functionBodies(text) {
  const re = /\n {2}const (\w+) = [^\n]*=>/g;
  const starts = [];
  let m;
  while ((m = re.exec(text))) starts.push([m[1], m.index]);
  const bodies = {};
  starts.forEach(([name, at], i) => { bodies[name] = text.slice(at, i + 1 < starts.length ? starts[i + 1][1] : text.length); });
  return bodies;
}

const bodies = functionBodies(src);
const names = Object.keys(bodies);
const calls = (body, name) => new RegExp(`(?<![\\w.])${name}\\s*\\(`).test(body);
const graph = Object.fromEntries(names.map(n => [n, names.filter(x => x !== n && calls(bodies[n], x))]));

// The wrappers and the lock key each takes — the key's fixed prefix is what can collide.
const wrappers = {};
for (const [n, b] of Object.entries(bodies)) {
  const m = b.match(/^\n {2}const \w+ = [^\n]*?moneyMoves\.current\.run\(\s*(["`])([^"`$]*)/);
  if (m) wrappers[n] = m[2];
}
const collide = (a, b) => a === b || a.startsWith(b) || b.startsWith(a);

function reachable(from) {
  const seen = new Set();
  const stack = [...(graph[from] || [])];
  while (stack.length) { const x = stack.pop(); if (seen.has(x)) continue; seen.add(x); stack.push(...(graph[x] || [])); }
  return seen;
}

describe("C837 — a guarded save never calls a save guarded by the same lock", () => {
  it("finds the guarded saves (so the check below is not vacuous)", () => {
    expect(Object.keys(wrappers).length).toBeGreaterThanOrEqual(12);
    expect(wrappers.postOpeningBalances).toBe("opening");
    expect(wrappers.confirmOpeningFromStatement).toBe("opening");
    expect(bodies.confirmOpeningFromStatementOnce).toBeTruthy();
  });

  it("★★★ no guarded body reaches a wrapper whose lock could already be held", () => {
    const problems = [];
    for (const [w, key] of Object.entries(wrappers)) {
      const once = `${w}Once`;
      if (!bodies[once]) continue;
      for (const hit of reachable(once)) {
        if (hit in wrappers && collide(key, wrappers[hit])) problems.push(`${once} → ${hit} (both take "${key}")`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("the check itself catches C834's shape", () => {
    const planted = bodies.confirmOpeningFromStatementOnce + "\n    postOpeningBalances({}, {});\n";
    const g = { ...graph, confirmOpeningFromStatementOnce: names.filter(x => x !== "confirmOpeningFromStatementOnce" && calls(planted, x)) };
    expect(g.confirmOpeningFromStatementOnce).toContain("postOpeningBalances");
  });
});
