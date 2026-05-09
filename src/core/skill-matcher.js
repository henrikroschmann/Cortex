"use strict";

import fsExtra from "fs-extra";
const { existsSync, readFileSync, readdirSync } = fsExtra;
import { join, dirname } from "path";
import { fileURLToPath } from "url";
const __dirname = dirname(fileURLToPath(import.meta.url));

const SKILLS_DIR = join(__dirname, "..", "skills");

const DEFAULT_SUPPORT_TIER = "experimental";

function parseScalar(value) {
    if (value === "true") return true;
    if (value === "false") return false;
    if (/^-?\d+$/.test(value)) return Number.parseInt(value, 10);
    if (/^-?\d+\.\d+$/.test(value)) return Number.parseFloat(value);
    return value.replace(/^['"]|['"]$/g, "");
}

function nextSignificantLine(lines, startIdx) {
    for (let idx = startIdx; idx < lines.length; idx += 1) {
        const trimmed = lines[idx].trim();
        if (trimmed.length > 0 && !trimmed.startsWith("#")) {
            return {
                index: idx,
                indent: lines[idx].match(/^\s*/)?.[0]?.length || 0,
                trimmed,
            };
        }
    }
    return null;
}

function parseArrayBlock(lines, startIdx, indent) {
    const values = [];
    let idx = startIdx;

    while (idx < lines.length) {
        const raw = lines[idx];
        const currentIndent = raw.match(/^\s*/)?.[0]?.length || 0;
        const trimmed = raw.trim();

        if (trimmed.length === 0 || trimmed.startsWith("#")) {
            idx += 1;
            continue;
        }
        if (currentIndent < indent || !trimmed.startsWith("- ")) break;

        values.push(parseScalar(trimmed.slice(2).trim()));
        idx += 1;
    }

    return { value: values, nextIndex: idx };
}

function parseObjectBlock(lines, startIdx, indent) {
    const result = {};
    let idx = startIdx;

    while (idx < lines.length) {
        const raw = lines[idx];
        const currentIndent = raw.match(/^\s*/)?.[0]?.length || 0;
        const trimmed = raw.trim();

        if (trimmed.length === 0 || trimmed.startsWith("#")) {
            idx += 1;
            continue;
        }
        if (currentIndent < indent) break;
        if (currentIndent > indent) {
            idx += 1;
            continue;
        }

        const colonIdx = trimmed.indexOf(":");
        if (colonIdx <= 0) {
            idx += 1;
            continue;
        }

        const key = trimmed.slice(0, colonIdx).trim();
        const rest = trimmed.slice(colonIdx + 1).trim();

        if (rest.length > 0) {
            result[key] = parseScalar(rest);
            idx += 1;
            continue;
        }

        const next = nextSignificantLine(lines, idx + 1);
        if (!next || next.indent <= currentIndent) {
            result[key] = {};
            idx += 1;
            continue;
        }

        const parsed = next.trimmed.startsWith("- ")
            ? parseArrayBlock(lines, next.index, next.indent)
            : parseObjectBlock(lines, next.index, next.indent);
        result[key] = parsed.value;
        idx = parsed.nextIndex;
    }

    return { value: result, nextIndex: idx };
}

function parseFrontmatter(content) {
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return {};

    return parseObjectBlock(match[1].split(/\r?\n/), 0, 0).value;
}

function normalizeTokenPolicy(tokenPolicy = {}) {
    if (!tokenPolicy || typeof tokenPolicy !== "object" || Array.isArray(tokenPolicy)) {
        return null;
    }

    const requiredEvidence = Array.isArray(tokenPolicy.requiredEvidence)
        ? tokenPolicy.requiredEvidence.map(item => String(item))
        : [];

    return {
        defaultBudgetTokens: Number.isFinite(tokenPolicy.defaultBudgetTokens) ? tokenPolicy.defaultBudgetTokens : null,
        maxBudgetTokens: Number.isFinite(tokenPolicy.maxBudgetTokens) ? tokenPolicy.maxBudgetTokens : null,
        allowFullTier: typeof tokenPolicy.allowFullTier === "boolean" ? tokenPolicy.allowFullTier : true,
        outputMode: tokenPolicy.outputMode || "standard",
        requiredEvidence,
    };
}

function normalizeSupportMetadata(support = {}) {
    if (!support || typeof support !== "object" || Array.isArray(support)) {
        return {
            tier: DEFAULT_SUPPORT_TIER,
            workflowRole: null,
            owner: null,
            lastReviewed: null,
            staleAfterDays: null,
            evalSuiteIds: [],
        };
    }

    return {
        tier: support.tier ? String(support.tier) : DEFAULT_SUPPORT_TIER,
        workflowRole: support.workflowRole ? String(support.workflowRole) : null,
        owner: support.owner ? String(support.owner) : null,
        lastReviewed: support.lastReviewed ? String(support.lastReviewed) : null,
        staleAfterDays: Number.isFinite(support.staleAfterDays) ? Math.max(0, Math.floor(support.staleAfterDays)) : null,
        evalSuiteIds: Array.isArray(support.evalSuiteIds)
            ? support.evalSuiteIds.map(item => String(item).trim()).filter(Boolean)
            : [],
    };
}

function deriveSkillSupportState(support = {}, options = {}) {
    const normalized = normalizeSupportMetadata(support);
    const staleReasons = [];
    const nowMs = options.now ? new Date(options.now).getTime() : Date.now();
    const evalSuiteStatusById = options.evalSuiteStatusById && typeof options.evalSuiteStatusById === "object"
        ? options.evalSuiteStatusById
        : null;

    if (normalized.staleAfterDays !== null) {
        if (!normalized.lastReviewed) {
            staleReasons.push("Support metadata is missing lastReviewed.");
        } else {
            const reviewedAtMs = Date.parse(normalized.lastReviewed);
            if (!Number.isFinite(reviewedAtMs)) {
                staleReasons.push(`Support metadata has an invalid lastReviewed value: ${normalized.lastReviewed}.`);
            } else if (Number.isFinite(nowMs) && nowMs > reviewedAtMs + (normalized.staleAfterDays * 24 * 60 * 60 * 1000)) {
                staleReasons.push(`Support review is older than ${normalized.staleAfterDays} days.`);
            }
        }
    }

    if (evalSuiteStatusById) {
        for (const suiteId of normalized.evalSuiteIds) {
            const status = evalSuiteStatusById[suiteId];
            if (!status) {
                staleReasons.push(`Required eval suite ${suiteId} is missing from the latest run.`);
            } else if (status.pass !== true) {
                staleReasons.push(`Required eval suite ${suiteId} did not pass in the latest run.`);
            }
        }
    }

    return {
        ...normalized,
        isStale: staleReasons.length > 0,
        staleReasons,
    };
}

function extractTriggers(content) {
    const section = content.match(/## When to Use\s+([\s\S]*?)(?=\n## |\n---\s*$|$)/i);
    if (!section) return [];

    return section[1]
        .split(/\r?\n/)
        .flatMap(line => line.replace(/^[-*]\s*/, "").split(","))
        .map(line => line.trim().replaceAll(/^"+|"+$/g, "").toLowerCase())
        .filter(line => line.length > 2 && !line.startsWith("#") && !line.startsWith("|"));
}

function scoreSkill(task, dirName, meta, triggers) {
    const t = String(task || "").toLowerCase();
    let score = 0;
    const nameWords = (meta.name || dirName).toLowerCase().split(/[\s-]+/);
    const descWords = (meta.description || "").toLowerCase().split(/\s+/);

    dirName.split("-").filter(word => word.length > 3).forEach(word => {
        if (t.includes(word)) score += 2;
    });
    nameWords.filter(word => word.length > 3).forEach(word => {
        if (t.includes(word)) score += 3;
    });
    descWords.filter(word => word.length > 5).forEach(word => {
        if (t.includes(word)) score += 1;
    });
    triggers.forEach(trigger => {
        if (t.includes(trigger) || trigger.includes(t.slice(0, 20))) score += 5;
    });

    return score;
}

function readSkill(skillId, options = {}) {
    const skillsDir = options.skillsDir || SKILLS_DIR;
    const skillMdPath = join(skillsDir, skillId, "SKILL.md");
    if (!existsSync(skillMdPath)) return null;

    const content = readFileSync(skillMdPath, "utf8");
    const meta = parseFrontmatter(content);

    return {
        id: skillId,
        displayName: meta.name || skillId,
        description: meta.description || "",
        content,
        path: skillMdPath,
        meta,
        tokenPolicy: normalizeTokenPolicy(meta.tokenPolicy),
        support: deriveSkillSupportState(meta.support, {
            now: options.now,
            evalSuiteStatusById: options.evalSuiteStatusById,
        }),
    };
}

function listSkillDirs(options = {}) {
    const skillsDir = options.skillsDir || SKILLS_DIR;

    try {
        return readdirSync(skillsDir, { withFileTypes: true })
            .filter(entry => entry.isDirectory() && existsSync(join(skillsDir, entry.name, "SKILL.md")))
            .map(entry => entry.name);
    } catch {
        return [];
    }
}

function listSkills(options = {}) {
    return listSkillDirs(options)
        .map(skillId => readSkill(skillId, options))
        .filter(Boolean)
        .map(skill => ({
            id: skill.id,
            displayName: skill.displayName,
            description: skill.description,
            path: skill.path,
            tokenPolicy: skill.tokenPolicy,
            support: skill.support,
        }));
}

function findBestSkill(task, options = {}) {
    const skillsDir = options.skillsDir || SKILLS_DIR;
    let entries;

    try {
        entries = readdirSync(skillsDir, { withFileTypes: true });
    } catch {
        return null;
    }

    const availableSkills = [];
    let bestScore = 0;
    let bestSkill = null;

    for (const entry of entries) {
        if (!entry.isDirectory()) continue;

        const skill = readSkill(entry.name, options);
        if (!skill) continue;

        availableSkills.push({
            id: entry.name,
            displayName: skill.displayName,
            description: skill.description,
            score: 0,
            tokenPolicy: skill.tokenPolicy,
            support: skill.support,
        });

        const triggers = extractTriggers(skill.content);
        const score = scoreSkill(task, entry.name, {
            name: skill.displayName,
            description: skill.description,
        }, triggers);

        if (score > bestScore) {
            bestScore = score;
            bestSkill = {
                id: entry.name,
                displayName: skill.displayName,
                description: skill.description,
                score,
                tokenPolicy: skill.tokenPolicy,
                support: skill.support,
            };
        }
    }

    if (!bestSkill && availableSkills.length > 0) {
        const documentationSkill = availableSkills.find(skill => skill.id === "update-repo-documentation");
        if (documentationSkill) return documentationSkill;
        return availableSkills.toSorted((left, right) => left.id.localeCompare(right.id))[0];
    }

    return bestSkill;
}

export {
    SKILLS_DIR,
    extractTriggers,
    findBestSkill,
    listSkills,
    listSkillDirs,
    parseFrontmatter,
    readSkill,
    normalizeTokenPolicy,
    normalizeSupportMetadata,
    scoreSkill,
    deriveSkillSupportState,
};

export default {
    SKILLS_DIR,
    extractTriggers,
    findBestSkill,
    listSkills,
    listSkillDirs,
    parseFrontmatter,
    readSkill,
    normalizeTokenPolicy,
    normalizeSupportMetadata,
    scoreSkill,
    deriveSkillSupportState,
};
