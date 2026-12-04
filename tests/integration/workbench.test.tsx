import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../../src/ui/App";

afterEach(() => { cleanup(); vi.restoreAllMocks(); sessionStorage.clear(); localStorage.clear(); });

describe("v2 live workbench", () => {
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
