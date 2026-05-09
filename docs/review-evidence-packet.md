# Reviewer Evidence Packet

This document defines the minimum review summary an agent should produce when using Cortex-guided workflows.

As of `v0.1.5`, Cortex writes this packet as `review-evidence.json` inside proposal directories. It complements `verification.json`, `verification-result.json`, `approval.json`, and `memory-update.proposed.json`.

## Required Fields

- task intent
- file scope
- selected tier
- budget summary
- verification results
- proposal or risk summary
- memory impact, if any

## Recommended Shape

```json
{
  "intent": "fix bug in reminder worker",
  "fileScope": ["src/workers/reminder.js"],
  "selectedTier": "tier-3-implement",
  "budget": {
    "estimatedTokens": 18000,
    "sizeBytes": 72000,
    "localInferenceProfile": "safe",
    "safeOnLocalLlm": true
  },
  "verification": {
    "status": "pass",
    "overall": "Verification passed for 1 command(s).",
    "checks": [{ "command": "npm test", "status": "passed", "durationMs": 1200, "failure": null }],
    "passCount": 1,
    "failCount": 0,
    "blocked": false
  },
  "riskSummary": "Low-risk change limited to worker scheduling path.",
  "memoryImpact": {
    "status": "proposed",
    "durable": false,
    "entryCount": 0
  }
}
```

## Notes

- This packet complements the current proposal, verification, and memory lifecycle.
- It is a review-facing summary, not a replacement for lifecycle artifacts.
- The packet should prefer evidence and bounded facts over free-form model reasoning.
