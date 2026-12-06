import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../../src/ui/App";
import IntroPage from "../../src/ui/IntroPage";
import { BUILTIN_ARM_CATALOG } from "../../src/engine";
import type { VisitorOrigin } from "../../src/adapters";

afterEach(() => { cleanup(); vi.restoreAllMocks(); sessionStorage.clear(); localStorage.clear(); });

describe("v2 live workbench", () => {
  it("tracks detected origin changes until the visitor selects a manual region", () => {
    const origin = (region: VisitorOrigin["region"]): VisitorOrigin => ({ region, countryCode: region, timeZone: "UTC", locale: "en-US", source: "manual", detectedAt: 1 });
    const context = { region: "RU" as const, device: "desktop" as const, timeBucket: "day" as const, visitorType: "new" as const, network: "fast" as const, reducedMotionPref: false };
    const props = { origin: origin("RU"), context, arm: BUILTIN_ARM_CATALOG["cloud-saas"][0], onLaunchWorkbench: () => undefined, onOpenControl: () => undefined };
    const { rerender } = render(<IntroPage {...props} />);
    const regionSelect = screen.getByLabelText("Region");
    expect(regionSelect).toHaveValue("RU");

    rerender(<IntroPage {...props} origin={origin("IN")} context={{ ...context, region: "IN" }} />);
    expect(regionSelect).toHaveValue("IN");
    expect(document.querySelector(".intro-output-title small")?.textContent).toMatch(/^IN · in-/);

    fireEvent.change(regionSelect, { target: { value: "DE" } });
    rerender(<IntroPage {...props} origin={origin("JP")} context={{ ...context, region: "JP" }} />);
    expect(regionSelect).toHaveValue("DE");
  });
  it("opens the intro specimen, verifies live candidates and returns to the workbench", () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Intro" }));
    expect(screen.getByRole("heading", { name: "Ship adaptive pages that cannot break accessibility." })).toBeInTheDocument();
    expect(container.querySelector(".specimen-state")).toHaveTextContent("BLOCKED");
    expect(screen.getByText("insufficient-contrast")).toBeInTheDocument();
    expect(screen.getAllByText("missing-primary-cta").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Verified Candidate (Admitted)" }));
    expect(container.querySelector(".specimen-state")).toHaveTextContent("ADMITTED");
    expect(screen.getByText("All live AST, contrast, CTA, link, and motion checks passed.")).toBeInTheDocument();

    const regionSelect = screen.getByLabelText("Region");
    const regionalReadout = container.querySelector(".intro-output-title small");
    const nextRegion = (regionSelect as HTMLSelectElement).value === "IN" ? "US" : "IN";
    fireEvent.change(regionSelect, { target: { value: nextRegion } });
    expect(regionalReadout?.textContent).toMatch(new RegExp(`${nextRegion} · ${nextRegion.toLowerCase()}-`));

    fireEvent.click(screen.getByRole("button", { name: "Launch Live Workbench →" }));
    expect(screen.getByText("COHORT SIMULATOR")).toBeInTheDocument();
  });
  it("switches targets/personas, runs cohorts and AI evolution, and exercises all guardrails", async () => {
    const { container } = render(<App />);
    const lockedBefore = () => container.querySelector('[data-dyno-section="studio-scene"]');
    fireEvent.click(screen.getByRole("button", { name: "Online Store" })); expect(screen.getByText("NordCraft Mechanical Store")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Motion & Parallax Studio/ })); await waitFor(() => expect(screen.getByText("Kinetix 3D & Parallax Studio")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("reducedMotionPref"), { target: { value: "true" } });
    expect(container.querySelector('[data-dyno-motion="full-parallax"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /User A/ }));
    expect(container.querySelector('[data-dyno-region-event]')?.getAttribute("data-dyno-region-event")).toMatch(/^ru-/);
    fireEvent.click(screen.getByRole("button", { name: /User B/ }));
    expect(container.querySelector('[data-dyno-region-event]')?.getAttribute("data-dyno-region-event")).toMatch(/^in-/);
    const locked = lockedBefore(); expect(locked).not.toBeNull();
    for (const name of ["User A", "User B", "User C"]) fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
    expect(lockedBefore()).toBe(locked);
    fireEvent.click(screen.getByRole("button", { name: "Simulate 50 Visitors" })); expect(screen.getByText(/50 visitors/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Evolve Variants with AI" })); await waitFor(() => expect(screen.getByText(/Accepted new arms/)).toBeInTheDocument());
    expect(lockedBefore()).toBe(locked);
    for (const label of ["Break Contrast", "Remove Primary CTA", "Unsafe Link XSS", "Violate Reduced-Motion"]) fireEvent.click(screen.getByRole("button", { name: label }));
    fireEvent.click(screen.getByRole("button", { name: "Custom HTML" })); expect(screen.getByText("Safe HTML editor")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Motion & Parallax Studio/ })); await waitFor(() => expect(screen.getByText("Kinetix 3D & Parallax Studio")).toBeInTheDocument());
  });
  it("opens the Control Page with origin, telemetry, and policy sections", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Control Page" }));
    expect(await screen.findByText(/Shared Server|Local Browser Fallback/)).toBeInTheDocument();
    expect(screen.getByText("Visitor request")).toBeInTheDocument();
    expect(screen.getByText("Runtime telemetry")).toBeInTheDocument();
    expect(screen.getByText("Context posteriors")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Detect Geo-IP Location (uses ipwho.is)" })).toBeInTheDocument();
    expect(screen.getByText(/sends your browser’s IP address to ipwho\.is/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/variant-applied|Waiting for SDK activity/)).toBeInTheDocument());
  });
  it("runs a configurable location and event scenario in the light Control Page sandbox", async () => {
    render(<App />);
    const persistenceBefore = localStorage.getItem("dyno-dan-site:cloud-saas");
    fireEvent.click(screen.getByRole("button", { name: "Control Page" }));
    expect(document.querySelector(".workbench")?.classList.contains("light-control")).toBe(true);
    fireEvent.change(screen.getByLabelText("Test location"), { target: { value: "IN" } });
    fireEvent.change(screen.getByLabelText("Test event month"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Test device"), { target: { value: "mobile" } });
    fireEvent.change(screen.getByLabelText("Test sample count"), { target: { value: "50" } });
    expect(screen.getByText(/Diwali Season/, { selector: ".test-preview span" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run Location & Event Test" }));
    expect(screen.getByText("Sandbox test results")).toBeInTheDocument();
    expect(screen.getByText("Overall conversion").nextElementSibling).toHaveTextContent("%");
    expect(screen.getByRole("heading", { name: "Arm selection breakdown" })).toBeInTheDocument();
    expect(screen.getByText(/insufficient-data|exploring|significant-winner/)).toBeInTheDocument();
    expect(screen.getByText(/Collect about .* more visits|still have overlapping|leads with statistically separated/)).toBeInTheDocument();
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).toBe(persistenceBefore);
    fireEvent.click(screen.getByRole("button", { name: "Preview Brain 1 for Config" }));
    expect(await screen.findByText(/Illustrative Diwali Season visual preset/)).toBeInTheDocument();
    expect(screen.getByText(/Accepted:/)).toBeInTheDocument();
    expect(screen.getByText(/Rejected:/)).toBeInTheDocument();
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).toBe(persistenceBefore);
  });
  it("switches provider presets and keeps API keys out of browser storage on offline fallback", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "BYO endpoint" }));
    const provider = screen.getByRole("combobox", { name: "LLM provider" });
    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "sk-openai-temp" } });
    fireEvent.change(provider, { target: { value: "gemini" } });
    expect((screen.getByLabelText("Endpoint URL") as HTMLInputElement).value).toBe("https://generativelanguage.googleapis.com/v1beta");
    expect((screen.getByLabelText("Model") as HTMLInputElement).value).toBe("gemini-2.5-flash");
    expect((screen.getByLabelText("API key") as HTMLInputElement).value).toBe("");
    fireEvent.change(provider, { target: { value: "openai" } });
    expect((screen.getByLabelText("Endpoint URL") as HTMLInputElement).value).toBe("https://api.openai.com/v1/chat/completions");
    expect((screen.getByLabelText("Model") as HTMLInputElement).value).toBe("gpt-4o-mini");
    fireEvent.change(provider, { target: { value: "ollama" } });
    expect((screen.getByLabelText("Endpoint URL") as HTMLInputElement).value).toBe("http://localhost:11434/v1/chat/completions");
    expect((screen.getByLabelText("Model") as HTMLInputElement).value).toBe("llama3.2");
    expect((screen.getByLabelText("API key") as HTMLInputElement).value).toBe("");
    expect(screen.getByLabelText("API key")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Evolve Variants with AI" }));
    expect(await screen.findByText("Deterministic zero-key fallback")).toBeInTheDocument();
    const storedValues = [localStorage, sessionStorage].flatMap(storage => Array.from({ length: storage.length }, (_, index) => storage.getItem(storage.key(index) ?? "") ?? ""));
    expect(storedValues.join(" ")).not.toContain("sk-openai-temp");
  });
  it("breeds an arm, restores saved policy after remount, and reset clears site persistence", async () => {
    const first = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Breed New Variant (Genetic)" }));
    await waitFor(() => expect(screen.getByText(/Verification Gate:/)).toBeInTheDocument());
    await waitFor(() => expect(screen.getAllByText(/-evolved-/).length).toBeGreaterThanOrEqual(1));
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).not.toBeNull();
    first.unmount();
    render(<App />);
    await waitFor(() => expect(screen.getAllByText(/-evolved-/).length).toBeGreaterThanOrEqual(1));
    fireEvent.click(screen.getByRole("button", { name: "Control Page" }));
    expect(screen.getByText(/Persisted ·/)).toBeInTheDocument();
    const beforeVersion = JSON.parse(localStorage.getItem("dyno-dan-site:cloud-saas") ?? "{}").policy.version;
    expect(sessionStorage.getItem("dyno-dan-selection:cloud-saas")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reset Policy" }));
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).toBeNull();
    const resetSelection = JSON.parse(sessionStorage.getItem("dyno-dan-selection:cloud-saas") ?? "{}");
    expect(resetSelection.policyVersion).toBe(beforeVersion + 1);
    expect(resetSelection.rewarded).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Live Workbench" }));
    await waitFor(() => expect(JSON.parse((screen.getByLabelText("Policy JSON export") as HTMLTextAreaElement).value).version).toBe(beforeVersion + 1));
  });
  it("deduplicates repeated CTA rewards in the sticky session", async () => {
    const { container } = render(<App />);
    const cta = container.querySelector<HTMLButtonElement>("[data-dyno-cta]"); expect(cta).not.toBeNull();
    fireEvent.click(cta!);
    const afterFirst = localStorage.getItem("dyno-dan-site:cloud-saas"); expect(afterFirst).not.toBeNull();
    fireEvent.click(cta!);
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).toBe(afterFirst);
    expect(JSON.parse(sessionStorage.getItem("dyno-dan-selection:cloud-saas") ?? "{}").rewarded).toBe(true);
  });
  it("deduplicates repeated simulated bounces", () => {
    render(<App />);
    const bounce = screen.getByRole("button", { name: "Simulate Bounce (0)" });
    fireEvent.click(bounce);
    const afterFirst = localStorage.getItem("dyno-dan-site:cloud-saas");
    fireEvent.click(bounce);
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).toBe(afterFirst);
    const policy = JSON.parse(afterFirst ?? "{}").policy;
    const selection = JSON.parse(sessionStorage.getItem("dyno-dan-selection:cloud-saas") ?? "{}");
    expect(policy.contextPosteriors[selection.contextKey][selection.armId].beta).toBe(2);
  });
  it("upgrades a pagehide bounce after remount when the same visitor clicks", async () => {
    const first = render(<App />);
    await waitFor(() => expect(sessionStorage.getItem("dyno-dan-selection:cloud-saas")).not.toBeNull());
    window.dispatchEvent(new Event("pagehide"));
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem("dyno-dan-selection:cloud-saas") ?? "{}").rewardState).toBe("bounced"));
    first.unmount();
    const second = render(<App />);
    const cta = await screen.findByRole("button", { name: /start free|start your experiment/i });
    fireEvent.click(cta);
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem("dyno-dan-selection:cloud-saas") ?? "{}").rewardState).toBe("converted"));
    const selection = JSON.parse(sessionStorage.getItem("dyno-dan-selection:cloud-saas") ?? "{}");
    const stored = JSON.parse(localStorage.getItem("dyno-dan-site:cloud-saas") ?? "{}");
    expect(stored.policy.contextPosteriors[selection.contextKey][selection.armId]).toMatchObject({ alpha: 2, beta: 1 });
    second.unmount();
  });
  it("keeps simulated cohort learning out of persisted live policy", () => {
    render(<App />);
    const before = localStorage.getItem("dyno-dan-site:cloud-saas");
    fireEvent.click(screen.getByRole("button", { name: "Simulate 50 Visitors" }));
    expect(screen.getByText(/SYNTHETIC BENCHMARK SANDBOX · 50 visitors/)).toBeInTheDocument();
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).toBe(before);
  });
});
