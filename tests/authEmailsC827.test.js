// ★ C827 — Shadow's sign-in emails (Supabase Auth templates, supabase/templates/). The files are pasted into the
// Supabase dashboard by hand, so this pins what a paste must carry: each email's own placeholder (or the button goes
// nowhere), the logo and links on the real address, nothing an email app strips or blocks, and the same subjects.
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const DIR = "supabase/templates";
const read = (k) => readFileSync(`${DIR}/${k}.html`, "utf8");
const SUBJECTS = JSON.parse(readFileSync(`${DIR}/subjects.json`, "utf8"));
const LINK_EMAILS = ["confirmation", "recovery", "email_change", "magic_link", "invite"];

describe("C827 — sign-in emails", () => {
  it("★★★ every link email's button AND its copy-paste fallback use {{ .ConfirmationURL }}", () => {
    for (const k of LINK_EMAILS) {
      const html = read(k);
      expect(html.match(/href="\{\{ \.ConfirmationURL \}\}"/g) || [], k).toHaveLength(2);
    }
  });
  it("★★★ the code email shows {{ .Token }} and has no button (there is no link to click)", () => {
    const html = read("reauthentication");
    expect(html).toContain("{{ .Token }}");
    expect(html).not.toContain("ConfirmationURL");
  });
  it("★★ an email-change email names both addresses, so the person sees what is changing", () => {
    const html = read("email_change");
    expect(html).toContain("{{ .Email }}");
    expect(html).toContain("{{ .NewEmail }}");
  });
  it("★★ only Supabase placeholders that exist for that email (a wrong one prints blank)", () => {
    const allowed = { confirmation: ["ConfirmationURL", "Email"], recovery: ["ConfirmationURL", "Email"], email_change: ["ConfirmationURL", "Email", "NewEmail"], magic_link: ["ConfirmationURL", "Email"], invite: ["ConfirmationURL", "Email"], reauthentication: ["Token"] };
    for (const [k, vars] of Object.entries(allowed)) {
      const used = [...new Set([...read(k).matchAll(/\{\{\s*\.(\w+)\s*\}\}/g)].map((m) => m[1]))].sort();
      expect(used, k).toEqual([...vars].sort());
    }
  });
  it("★★ nothing an email app strips or blocks: no scripts, no external stylesheets, no SVG logo, no <style> block", () => {
    for (const k of Object.keys(SUBJECTS)) {
      const html = read(k);
      expect(html, k).not.toMatch(/<script|<link[^>]+stylesheet|<style|\.svg|\son[a-z]+=/i);
    }
  });
  it("★★ logo and links point at the real address over https, and every email says we never ask for a password", () => {
    for (const k of Object.keys(SUBJECTS)) {
      const html = read(k);
      expect(html, k).toContain('src="https://www.shadowcfo.org/icon-192.png"');
      expect(html, k).toContain('href="https://www.shadowcfo.org/privacy/"');
      expect(html, k).not.toMatch(/http:\/\//);
      expect(html, k).toContain("never ask for your password");
    }
    expect(existsSync("public/icon-192.png")).toBe(true);
  });
  it("★ subjects say Shadow and match the six templates", () => {
    expect(Object.keys(SUBJECTS).sort()).toEqual(["confirmation", "email_change", "invite", "magic_link", "reauthentication", "recovery"]);
    for (const s of Object.values(SUBJECTS)) expect(s).toMatch(/Shadow/);
  });
  it("★ the committed files are what build.py writes (nobody hand-edited one copy)", () => {
    const out = execFileSync("python3", ["-c", `import importlib.util,sys,json
spec=importlib.util.spec_from_file_location("b","${DIR}/build.py");m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
print(json.dumps({k:e["html"] for k,e in m.EMAILS.items()}))`], { encoding: "utf8" });
    const built = JSON.parse(out);
    for (const k of Object.keys(SUBJECTS)) expect(read(k), k).toBe(built[k]);
  });
});
