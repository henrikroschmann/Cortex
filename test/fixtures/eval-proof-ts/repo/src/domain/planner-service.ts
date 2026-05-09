import { ensureArchitectureBudget } from "./architecture-policy.ts";

function buildReviewerChecklist(reviewRequired: boolean, checklist: string[]) {
  return reviewRequired
    ? [...checklist, "architecture-signoff"]
    : checklist;
}

export function planArchitectureChange(changeType: string, riskLevel = "medium") {
  const budget = ensureArchitectureBudget(riskLevel);

  return {
    changeType,
    riskLevel,
    reviewRequired: budget.reviewRequired,
    checklist: buildReviewerChecklist(budget.reviewRequired, budget.checklist),
  };
}
