import type { DeliverableKind } from "./constants";

// A team is fully submitted when all four mandatory deliverables exist:
// GitHub URL, design/UI-UX URL, marketing PDF, business PDF. The
// Problem-validation evidence PDF is optional and never affects completion.
export type SubmissionCompletenessInput = {
  githubUrl: string | null;
  designUrl: string | null;
  files: Record<DeliverableKind, unknown | null>;
};

export type SubmissionCompleteness = {
  complete: boolean;
  mandatoryDone: number;
  mandatoryTotal: number;
  evidenceSubmitted: boolean;
};

export function computeSubmissionCompleteness(
  input: SubmissionCompletenessInput,
): SubmissionCompleteness {
  const mandatory = [
    !!input.githubUrl,
    !!input.designUrl,
    !!input.files.marketing,
    !!input.files.business,
  ];
  const mandatoryDone = mandatory.filter(Boolean).length;
  return {
    complete: mandatoryDone === mandatory.length,
    mandatoryDone,
    mandatoryTotal: mandatory.length,
    evidenceSubmitted: !!input.files.evidence,
  };
}
