export const MAX_PDF_BYTES = 20_971_520;
export const MAX_PDF_LABEL = "20 MiB";

export const DELIVERABLE_KINDS = ["marketing", "business", "evidence"] as const;
export type DeliverableKind = (typeof DELIVERABLE_KINDS)[number];

export function isDeliverableKind(value: string): value is DeliverableKind {
  return (DELIVERABLE_KINDS as readonly string[]).includes(value);
}

export function deliverableLabel(kind: DeliverableKind): string {
  switch (kind) {
    case "marketing":
      return "Marketing strategy PDF";
    case "business":
      return "Business document PDF";
    case "evidence":
      return "Problem-validation evidence PDF";
  }
}
