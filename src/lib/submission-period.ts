import { prisma } from "@/lib/db";

export type SubmissionPeriodState =
  | "not_configured"
  | "not_activated"
  | "upcoming"
  | "open"
  | "closed";

export type SubmissionPeriodInfo = {
  state: SubmissionPeriodState;
  configured: boolean;
  activated: boolean;
  opensAt: Date | null;
  closesAt: Date | null;
  timezone: string;
};

export const DISPLAY_TIMEZONE = "Africa/Algiers";

export function computeSubmissionPeriodState(input: {
  activated: boolean;
  opensAt: Date | null;
  closesAt: Date | null;
  now?: Date;
}): SubmissionPeriodState {
  const now = input.now ?? new Date();
  if (!input.opensAt || !input.closesAt || input.opensAt >= input.closesAt) {
    return "not_configured";
  }
  if (!input.activated) return "not_activated";
  if (now < input.opensAt) return "upcoming";
  if (now > input.closesAt) return "closed";
  return "open";
}

export async function getSubmissionPeriodInfo(now = new Date()): Promise<SubmissionPeriodInfo> {
  const row = await prisma.submissionPeriod.findUnique({ where: { id: 1 } });
  const opensAt = row?.opensAt ?? null;
  const closesAt = row?.closesAt ?? null;
  const activated = row?.activated ?? false;
  const configured = !!opensAt && !!closesAt && opensAt < closesAt;
  const state = computeSubmissionPeriodState({ activated, opensAt, closesAt, now });
  return {
    state,
    configured,
    activated,
    opensAt,
    closesAt,
    timezone: row?.timezone ?? DISPLAY_TIMEZONE,
  };
}

export function formatAlgiers(date: Date | null): string {
  if (!date) return "Not set";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: DISPLAY_TIMEZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function periodStatusLabel(state: SubmissionPeriodState): string {
  switch (state) {
    case "not_configured":
      return "Not configured";
    case "not_activated":
      return "Configured but not activated";
    case "upcoming":
      return "Upcoming";
    case "open":
      return "Open";
    case "closed":
      return "Closed";
  }
}

export function periodStatusMessage(state: SubmissionPeriodState): string {
  switch (state) {
    case "not_configured":
      return "The submission period has not been configured yet. Submissions are disabled until an administrator configures and activates it.";
    case "not_activated":
      return "The submission period is configured but not activated. Submissions are disabled until an administrator activates it.";
    case "upcoming":
      return "The submission period is scheduled. You can review the requirements now; submissions will open at the scheduled time.";
    case "open":
      return "The submission period is open. You may prepare and submit the required deliverables before the deadline.";
    case "closed":
      return "The submission period is closed. Submissions are locked.";
  }
}
