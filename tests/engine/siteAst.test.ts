import { describe, expect, it } from "vitest";
import { BUILTIN_TARGETS, isSafeHref, parseCustomHtmlToAST } from "../../src/engine";

describe("target site AST", () => {
  it("ships all built-in targets and locks the motion scene", () => {
    expect(Object.keys(BUILTIN_TARGETS)).toEqual(["cloud-saas", "online-store", "motion-studio"]);
    for (const ast of Object.values(BUILTIN_TARGETS)) {
      expect(ast.source).toBe("builtin");
      expect(ast.sections.find(section => section.id === ast.primaryCtaId)?.kind).toBe("cta");
    }
    expect(BUILTIN_TARGETS["motion-studio"].sections.find(section => section.id === "studio-scene")?.locked).toBe(true);
  });

  it("parses semantic custom sections while removing executable content and preserving locks", () => {
    const result = parseCustomHtmlToAST(`
      <script>alert(1)</script><section class="hero" onclick="bad()"><h1>Hello</h1><p>Safe copy</p><a href="#cta">Jump</a><a href="javascript:alert(1)">bad</a></section>
      <div class="proof"><h2>Trusted</h2><p>Evidence</p></div>
      <canvas id="scene" data-dyno-lock="true"></canvas><form id="signup"><input value="x"></form><video id="video"></video>
      <section class="cta" id="cta"><h2>Start</h2><a href="/go">Go</a><a href="https://example.com">Docs</a><a href="data:text/html,bad">bad</a><a href="vbscript:bad">bad</a></section>`);
    expect(result.ast.sections.map(section => section.kind)).toEqual(["hero", "proof", "locked-scene", "locked-scene", "locked-scene", "cta"]);
    expect(result.ast.sections.find(section => section.kind === "hero")?.links).toEqual([{ href: "#cta", label: "Jump" }]);
    expect(result.ast.sections.find(section => section.id === "cta")?.links).toEqual([{ href: "/go", label: "Go" }, { href: "https://example.com", label: "Docs" }]);
    expect(result.ast.sections.filter(section => section.locked)).toHaveLength(3);
    expect(result.warnings.join(" ")).toMatch(/removed|discarded|Unsafe/i);
    expect(result.ast.sections.every(section => !JSON.stringify(section).includes("alert"))).toBe(true);
  });

  it("accepts only local fragment/path and HTTPS links", () => {
    expect(["#x", "/x", "https://example.com/x"].every(isSafeHref)).toBe(true);
    expect(["//evil.example", "javascript:alert(1)", "data:text/html,x", "vbscript:bad"].some(isSafeHref)).toBe(false);
    expect(["/\\evil", "https://example.com\\@evil.test", "/%5cfoo", "/%00", "/%1f", "/%7f", "/x\u0000y", "https://"].some(isSafeHref)).toBe(false);
  });

  it("keeps nested div content inside its enclosing semantic section", () => {
    const result = parseCustomHtmlToAST(`<section class="features" id="features"><h2>Capabilities</h2><div class="inner"><div><p>Nested detail</p></div></div></section>`);
    const section = result.ast.sections.find(item => item.id === "features");
    expect(section?.text).toContain("Nested detail");
    expect(section?.heading).toBe("Capabilities");
  });
});
