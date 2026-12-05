import { describe, expect, it } from "vitest";
import { computeSubmissionCompleteness } from "./completeness";

const links = {
  githubUrl: "https://github.com/example/repo",
  designUrl: "https://figma.com/file/abc",
};

const noFiles = { marketing: null, business: null, evidence: null };
const marketing = { id: "m" };
const business = { id: "b" };
const evidence = { id: "e" };

describe("submission completeness (evidence optional)", () => {
  it("is fully submitted with all four mandatory deliverables and no evidence", () => {
    expect(
      computeSubmissionCompleteness({
        ...links,
        files: { ...noFiles, marketing, business },
      }),
    ).toEqual({ complete: true, mandatoryDone: 4, mandatoryTotal: 4, evidenceSubmitted: false });
  });

  it("is incomplete when one mandatory deliverable is missing", () => {
    expect(
      computeSubmissionCompleteness({
        githubUrl: links.githubUrl,
        designUrl: null,
        files: { ...noFiles, marketing, business },
      }),
    ).toEqual({ complete: false, mandatoryDone: 3, mandatoryTotal: 4, evidenceSubmitted: false });
  });

  it("is fully submitted when the optional evidence is also present", () => {
    expect(
      computeSubmissionCompleteness({
        ...links,
        files: { ...noFiles, marketing, business, evidence },
      }),
    ).toEqual({ complete: true, mandatoryDone: 4, mandatoryTotal: 4, evidenceSubmitted: true });
  });

  it("does not treat evidence alone as a complete submission", () => {
    expect(
      computeSubmissionCompleteness({
        githubUrl: null,
        designUrl: null,
        files: { ...noFiles, evidence },
      }),
    ).toEqual({ complete: false, mandatoryDone: 0, mandatoryTotal: 4, evidenceSubmitted: true });
  });
});
