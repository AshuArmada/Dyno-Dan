import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../../src/ui/App";

const livePayload = { current: { temperature_2m: 21, apparent_temperature: 20, relative_humidity_2m: 55, precipitation: 0, precipitation_probability: 10, weather_code: 1, wind_speed_10m: 8, wind_gusts_10m: 12, is_day: 1 } };

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("App integration", () => {
  it("renders fallback data, then updates host and inspector for region and event changes", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, json: async () => livePayload } as Response);
    render(<App />);
    await waitFor(() => expect(screen.getByText("LIVE WEATHER")).toBeInTheDocument());
    expect(screen.getByText("ja-JP")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Berlin" }));
    await waitFor(() => expect(screen.getByText("de-DE")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Flash drop" }));
    expect(await screen.findByText("Limited-time drop")).toBeInTheDocument();
    expect(screen.getByText("Candidate promoted")).toBeInTheDocument();
    expect(screen.getByText(/Structural diff/)).toBeInTheDocument();
  });

  it("keeps the last healthy host build after a fault and shows rejection/rollback", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    render(<App />);
    await waitFor(() => expect(screen.getByText("OFFLINE FALLBACK")).toBeInTheDocument());
    const before = screen.getByText(/LIVE HOST · BUILD/).textContent;
    fireEvent.click(screen.getByRole("button", { name: "Break contrast" }));
    expect(await screen.findByText("Candidate rejected and rolled back")).toBeInTheDocument();
    expect(screen.getAllByText(/Fault injection "break-contrast"/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/LIVE HOST · BUILD/).textContent).toBe(before);
    expect(screen.getAllByText(/rolled-back/).length).toBeGreaterThanOrEqual(1);
  });

  it("allows the next event rebuild after a one-shot fault injection", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    render(<App />);
    await waitFor(() => expect(screen.getByText("OFFLINE FALLBACK")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Break contrast" }));
    expect(await screen.findByText("Candidate rejected and rolled back")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Flash drop" }));
    expect(await screen.findByText("Candidate promoted")).toBeInTheDocument();
    expect(screen.getByText("Limited-time drop")).toBeInTheDocument();
  });

  it("advances drift with fake timers and clears the interval on stop and unmount", async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    const { unmount } = render(<App />);
    await vi.waitFor(() => expect(screen.getByText("OFFLINE FALLBACK")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Autonomous drift loop" }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(screen.getByText((_, el) => el?.tagName === "SPAN" && el.textContent?.includes("Tick #1"))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Autonomous drift loop" }));
    await vi.advanceTimersByTimeAsync(10000);
    expect(screen.getByText((_, el) => el?.tagName === "SPAN" && el.textContent?.includes("Tick #1"))).toBeInTheDocument();
    unmount();
    await vi.advanceTimersByTimeAsync(10000);
  });
});
