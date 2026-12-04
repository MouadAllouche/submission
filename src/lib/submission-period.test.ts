import { describe, expect, it } from "vitest";
import {
  computeSubmissionPeriodState,
  formatAlgiers,
  periodStatusLabel,
  periodStatusMessage,
} from "./submission-period";

describe("submission period states", () => {
  const opensAt = new Date("2026-12-10T09:00:00Z");
  const closesAt = new Date("2026-12-10T18:00:00Z");

  it("returns not_configured when missing dates", () => {
    expect(computeSubmissionPeriodState({ activated: false, opensAt: null, closesAt: null })).toBe("not_configured");
  });

  it("returns not_configured when open/close are invalid", () => {
    expect(computeSubmissionPeriodState({ activated: true, opensAt: closesAt, closesAt: opensAt })).toBe("not_configured");
  });

  it("returns not_activated when configured but inactive", () => {
    expect(computeSubmissionPeriodState({ activated: false, opensAt, closesAt, now: new Date("2026-12-10T10:00:00Z") })).toBe("not_activated");
  });

  it("returns upcoming before open", () => {
    expect(computeSubmissionPeriodState({ activated: true, opensAt, closesAt, now: new Date("2026-12-10T08:59:59Z") })).toBe("upcoming");
  });

  it("returns open during the window", () => {
    expect(computeSubmissionPeriodState({ activated: true, opensAt, closesAt, now: new Date("2026-12-10T09:00:00Z") })).toBe("open");
    expect(computeSubmissionPeriodState({ activated: true, opensAt, closesAt, now: new Date("2026-12-10T12:00:00Z") })).toBe("open");
  });

  it("returns closed after close", () => {
    expect(computeSubmissionPeriodState({ activated: true, opensAt, closesAt, now: new Date("2026-12-10T18:00:01Z") })).toBe("closed");
  });

  it("formats dates in Africa/Algiers and handles unset", () => {
    expect(formatAlgiers(null)).toBe("Not set");
    // 09:00 UTC is 10:00 in Africa/Algiers (UTC+1)
    expect(formatAlgiers(opensAt)).toContain("10:00");
  });

  it("has labels/messages for all states", () => {
    const states = ["not_configured", "not_activated", "upcoming", "open", "closed"] as const;
    for (const state of states) {
      expect(periodStatusLabel(state).length).toBeGreaterThan(0);
      expect(periodStatusMessage(state).length).toBeGreaterThan(0);
    }
  });
});
