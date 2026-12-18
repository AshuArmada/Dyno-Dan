import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../src/ui/App";
import IntroPage, { resolveDefaultGitifyUrl } from "../../src/ui/IntroPage";
import { BUILTIN_ARM_CATALOG } from "../../src/engine";
import type { VisitorOrigin } from "../../src/adapters";

beforeEach(() => { window.history.replaceState(null, "", "/?view=workbench"); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, "", "/"); });

describe("v2 live workbench", () => {
  it("accepts only HTTP(S) Gitify query overrides", () => {
    window.history.replaceState(null, "", "/?gitify=javascript%3Aalert(1)");
    expect(resolveDefaultGitifyUrl()).not.toMatch(/^javascript:/i);
    expect(resolveDefaultGitifyUrl()).toMatch(/^(https?:\/\/|http:\/\/localhost)/i);
  });
  it("tracks detected origin changes until the visitor selects a manual region", () => {
    const origin = (region: VisitorOrigin["region"]): VisitorOrigin => ({ region, countryCode: region, timeZone: "UTC", locale: "en-US", source: "manual", detectedAt: 1 });
    const context = { region: "RU" as const, device: "desktop" as const, timeBucket: "day" as const, visitorType: "new" as const, network: "fast" as const, reducedMotionPref: false };
    const props = { origin: origin("RU"), context, arm: BUILTIN_ARM_CATALOG["cloud-saas"][0], onLaunchWorkbench: () => undefined, onOpenLearning: () => undefined };
    const { rerender } = render(<IntroPage {...props} />);
    const regionSelect = screen.getByLabelText("Region");
    expect(regionSelect).toHaveValue("RU");

    rerender(<IntroPage {...props} origin={origin("IN")} context={{ ...context, region: "IN" }} />);
    expect(regionSelect).toHaveValue("IN");

    fireEvent.change(regionSelect, { target: { value: "DE" } });
    rerender(<IntroPage {...props} origin={origin("JP")} context={{ ...context, region: "JP" }} />);
    expect(regionSelect).toHaveValue("DE");
  });
  it("renders the interactive Beta curve race, pins the real baseline for delta, and writes nothing to browser storage", () => {
    window.history.replaceState(null, "", "/");
    const context = { region: "US" as const, device: "desktop" as const, timeBucket: "day" as const, visitorType: "new" as const, network: "fast" as const, reducedMotionPref: false };
    const origin: VisitorOrigin = { region: "US", countryCode: "US", timeZone: "UTC", locale: "en-US", source: "manual", detectedAt: 1 };
    const snapshotStorage = (storage: Storage) => Array.from({ length: storage.length }, (_, i) => { const key = storage.key(i) ?? ""; return [key, storage.getItem(key)]; }).sort();
    localStorage.clear();
    sessionStorage.clear();
    const localBefore = snapshotStorage(localStorage);
    const sessionBefore = snapshotStorage(sessionStorage);

    const arms = [...BUILTIN_ARM_CATALOG["cloud-saas"]];
    const policy = {
      version: 2,
      decayFactor: 0.99,
      globalPriors: {
        [arms[0].id]: { armId: arms[0].id, alpha: 3, beta: 7, updatedAt: 1 }, // 30% baseline (10 pulls)
        [arms[1].id]: { armId: arms[1].id, alpha: 24, beta: 16, updatedAt: 1 }, // 60% busiest (40 pulls)
      },
      contextPosteriors: {},
    };
    const { container } = render(<IntroPage origin={origin} context={context} arm={arms[0]} arms={arms} policy={policy} onLaunchWorkbench={() => undefined} onOpenLearning={() => undefined} />);
    expect(container.querySelector('svg[aria-label="Beta probability density curves for baseline and leading variants"]')).toBeInTheDocument();
    expect(container.querySelectorAll(".beta-curve").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(new RegExp(`Δ vs ${arms[0].id}`))).toBeInTheDocument();
    expect(screen.getByText("+30.0 pp")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Dyno-Dan system pipeline" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Draw 1 sample" }));
    expect(screen.getByText("1", { selector: ".delta-readout strong" })).toBeInTheDocument();
    expect(screen.getByText(/last winning draw:/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run 5-visit demo" }));
    expect(screen.getByText("6", { selector: ".delta-readout strong" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Demo delta .* percentage points/)).toBeInTheDocument();
    expect([...container.querySelectorAll("a")].every(link => new URL(link.href).host === new URL(resolveDefaultGitifyUrl()).host)).toBe(true);
    expect(snapshotStorage(localStorage)).toEqual(localBefore);
    expect(snapshotStorage(sessionStorage)).toEqual(sessionBefore);
  });
  it("lands on the intro by default and simulates a visitor end to end", () => {
    window.history.replaceState(null, "", "/");
    const { container } = render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: /re-lit for every visitor/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Without Dyno-Dan" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "With Dyno-Dan" })).toBeInTheDocument();
    for (const cue of ["User visits", "Engine reads context & season", "Safety check", "Page adapts live"]) expect(screen.getByRole("heading", { name: cue })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Diwali Night · IN/ }));
    expect(screen.getByLabelText("Date")).toHaveValue("2026-10-18");
    expect(screen.getByLabelText("Time")).toHaveValue("21:00");
    expect(container.querySelector(".stage")?.getAttribute("data-dyno-region-event")).toBe("in-10");
    expect(screen.getByText("Diwali Season", { selector: ".cue-card li strong" })).toBeInTheDocument();
    expect(container.querySelector("[data-dyno-festival-preview] strong")?.textContent).toBe("Diwali Season");
    const gos = screen.getAllByRole("link", { name: "Open Gitify as This Visitor →" });
    expect(new Set(gos.map(link => link.getAttribute("href"))).size).toBe(1);
    const go = gos[0];
    const href = new URL(go.getAttribute("href")!);
    expect(Object.fromEntries(href.searchParams)).toMatchObject({ dyno_region: "IN", dyno_date: "2026-10-18", dyno_time: "21:00", dyno_device: "mobile", dyno_network: "fast" });
    expect(go).toHaveAttribute("rel", "noopener noreferrer");

    fireEvent.click(screen.getByRole("button", { name: /Holiday Morning · US/ }));
    expect(container.querySelector(".stage")?.getAttribute("data-dyno-region-event")).toBe("us-12");
    fireEvent.click(screen.getByRole("button", { name: /Sakura · JP/ }));
    expect(container.querySelector("[data-dyno-festival-preview] strong")?.textContent).toBe("Sakura Season");

    fireEvent.click(screen.getByRole("button", { name: /Winter Night/ }));
    const winterGo = screen.getAllByRole("link", { name: /Open Gitify as This Visitor/ })[0];
    expect(new URL(winterGo.getAttribute("href")!).searchParams.get("dyno_motion")).toBe("reduced");

    fireEvent.change(screen.getByLabelText("Gitify URL"), { target: { value: "javascript:alert(1)" } });
    expect(screen.queryAllByRole("link", { name: "Open Gitify as This Visitor →" })).toHaveLength(0);
    expect(screen.getByRole("alert")).toHaveTextContent(/full http/);

    const verdicts = [...container.querySelectorAll(".strip .specimen-state")].map(node => node.textContent);
    expect(verdicts).toEqual(["BLOCKED", "ADMITTED"]);
    expect(screen.getAllByText("missing-primary-cta").length).toBeGreaterThan(0);
    expect(screen.getByText("All live AST, contrast, CTA, link, and motion checks passed.")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);

    expect(container.querySelector(".rig .packet")).not.toBeNull();
    expect(screen.getByRole("heading", { name: /Rig plot/ })).toBeInTheDocument();
    expect(container.querySelector('svg[aria-label="Beta probability density curves for baseline and leading variants"]')).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Dyno-Dan system pipeline" })).toBeNull();
    expect(screen.getByRole("heading", { name: /How it learns: Contextual Thompson Sampling/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /What Dyno-Dan has already learned/ })).toBeInTheDocument();
    expect(screen.getByText(/test target:/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Launch Live Workbench" }));
    expect(screen.getByRole("heading", { level: 1, name: "Live workbench" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
  it("switches targets/personas, runs cohorts and AI evolution, and exercises all guardrails", async () => {
    const { container } = render(<App />);
    const lockedBefore = () => container.querySelector('[data-dyno-section="studio-scene"]');
    fireEvent.click(screen.getByRole("button", { name: "Online Store" })); expect(screen.getByText("NordCraft Mechanical Store")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Motion & Parallax Studio/ })); await waitFor(() => expect(screen.getByText("Kinetix 3D & Parallax Studio")).toBeInTheDocument());
    fireEvent.change(within(screen.getByRole("region", { name: "Visitor" })).getByLabelText("Reduced motion"), { target: { value: "true" } });
    expect(container.querySelector('[data-dyno-motion="full-parallax"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /User A/ }));
    expect(container.querySelector('[data-dyno-region-event]')?.getAttribute("data-dyno-region-event")).toMatch(/^ru-/);
    fireEvent.click(screen.getByRole("button", { name: /User B/ }));
    expect(container.querySelector('[data-dyno-region-event]')?.getAttribute("data-dyno-region-event")).toMatch(/^in-/);
    const locked = lockedBefore(); expect(locked).not.toBeNull();
    for (const name of ["User A", "User B", "User C"]) fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
    expect(lockedBefore()).toBe(locked);
    fireEvent.click(screen.getByRole("button", { name: "Run cohort test" })); expect(screen.getByText("Sandbox test results")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Evolve variants with AI" })); await waitFor(() => expect(screen.getByText(/Accepted new arms/)).toBeInTheDocument());
    expect(lockedBefore()).toBe(locked);
    for (const label of ["Break contrast", "Remove main button", "Inject unsafe link", "Ignore reduced motion"]) fireEvent.click(screen.getByRole("button", { name: label }));
    expect(container.querySelectorAll(".fault-list li.is-blocked")).toHaveLength(4);
    expect(screen.getAllByText("Blocked")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Custom HTML" })); expect(screen.getByText("Safe HTML editor")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Motion & Parallax Studio/ })); await waitFor(() => expect(screen.getByText("Kinetix 3D & Parallax Studio")).toBeInTheDocument());
  });
  it("merges the old Control Page into the workbench and states each fact once", async () => {
    window.history.replaceState(null, "", "/?view=control");
    const { container } = render(<App />);
    expect(screen.queryByRole("button", { name: "Control Page" })).toBeNull();
    expect(await screen.findByText(/Learning on the shared server|Learning in this browser only/)).toBeInTheDocument();
    for (const name of ["Visitor", "Two brains", "Try to break it", "What it learned", "Cohort test", "Embed & export"]) expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Detect my location" })).toBeInTheDocument();
    expect(screen.getByText(/sends your IP address to ipwho\.is/)).toBeInTheDocument();
    expect(container.querySelectorAll(".follow-spot")).toHaveLength(1);
    expect(container.querySelector('input[type="password"]:not([aria-label="API key"])')).toBeNull();
    await waitFor(() => expect(screen.getAllByText(/variant-applied|Waiting for SDK activity/).length).toBeGreaterThan(0));
  });
  it("runs a configurable location and event scenario in the light Control Page sandbox", async () => {
    render(<App />);
    const persistenceBefore = localStorage.getItem("dyno-dan-site:cloud-saas");
    fireEvent.change(screen.getByLabelText("Test location"), { target: { value: "IN" } });
    fireEvent.change(screen.getByLabelText("Test event month"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Test device"), { target: { value: "mobile" } });
    fireEvent.change(screen.getByLabelText("Test sample count"), { target: { value: "50" } });
    expect(screen.getByText(/Diwali Season/, { selector: ".test-preview span" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run cohort test" }));
    expect(screen.getByText("Sandbox test results")).toBeInTheDocument();
    expect(screen.getByText("Overall conversion").nextElementSibling).toHaveTextContent("%");
    expect(screen.getByRole("heading", { name: "Arm selection breakdown" })).toBeInTheDocument();
    expect(screen.getByText(/insufficient-data|exploring|significant-winner/)).toBeInTheDocument();
    expect(screen.getByText(/Collect about .* more visits|still have overlapping|leads with statistically separated/)).toBeInTheDocument();
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).toBe(persistenceBefore);
    fireEvent.click(screen.getByRole("button", { name: "Ask Brain 1 about this cohort" }));
    expect(await screen.findByText(/Illustrative Diwali Season visual preset/)).toBeInTheDocument();
    expect(screen.getByText(/Accepted:.*Rejected:/)).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole("button", { name: "Evolve variants with AI" }));
    expect(await screen.findByText("Deterministic zero-key fallback")).toBeInTheDocument();
    const storedValues = [localStorage, sessionStorage].flatMap(storage => Array.from({ length: storage.length }, (_, index) => storage.getItem(storage.key(index) ?? "") ?? ""));
    expect(storedValues.join(" ")).not.toContain("sk-openai-temp");
  });
  it("breeds an arm, restores saved policy after remount, and reset clears site persistence", async () => {
    const first = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Breed a variant" }));
    await waitFor(() => expect(screen.getByText(/Verification Gate:/)).toBeInTheDocument());
    await waitFor(() => expect(screen.getAllByText(/-evolved-/).length).toBeGreaterThanOrEqual(1));
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).not.toBeNull();
    first.unmount();
    render(<App />);
    await waitFor(() => expect(screen.getAllByText(/-evolved-/).length).toBeGreaterThanOrEqual(1));
    expect(screen.getByText(/Persisted ·/)).toBeInTheDocument();
    const beforeVersion = JSON.parse(localStorage.getItem("dyno-dan-site:cloud-saas") ?? "{}").policy.version;
    expect(sessionStorage.getItem("dyno-dan-selection:cloud-saas")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reset policy" }));
    expect(localStorage.getItem("dyno-dan-site:cloud-saas")).toBeNull();
    const resetSelection = JSON.parse(sessionStorage.getItem("dyno-dan-selection:cloud-saas") ?? "{}");
    expect(resetSelection.policyVersion).toBe(beforeVersion + 1);
    expect(resetSelection.rewarded).toBe(false);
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
    const bounce = screen.getByRole("button", { name: "Visitor bounces (0)" });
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
  it("replays the rig cue and keeps the hero lamps keyed to the visitor", () => {
    window.history.replaceState(null, "", "/");
    const { container } = render(<App />);
    const plate = container.querySelector(".rig-plate");
    const beam = container.querySelector(".beam");
    fireEvent.click(screen.getByRole("button", { name: /Holiday Morning · US/ }));
    expect(container.querySelector(".rig-plate")).not.toBe(plate);
    expect(container.querySelector(".beam")).not.toBe(beam);
    expect(container.querySelectorAll(".rig-wide .unit:not(.is-off)")).toHaveLength(6);
  });
});
