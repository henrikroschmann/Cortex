export function ensureArchitectureBudget(riskLevel: string) {
  if (riskLevel === "high") {
    return {
      reviewRequired: true,
      checklist: ["security-review", "integration-tests", "review-evidence"],
    };
  }

  return {
    reviewRequired: false,
    checklist: ["unit-tests", "review-evidence"],
  };
}
