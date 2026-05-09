import { planArchitectureChange } from "../domain/planner-service.ts";

export function handlePlanArchitectureChange(changeType: string, riskLevel = "medium") {
  return planArchitectureChange(changeType, riskLevel);
}
