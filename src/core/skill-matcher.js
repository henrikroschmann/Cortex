"use strict";

import fsExtra from "fs-extra";
const { existsSync, readFileSync, readdirSync } = fsExtra;
import { join, dirname } from "path";
import { fileURLToPath } from "url";
const __dirname = dirname(fileURLToPath(import.meta.url));

const SKILLS_DIR = join(__dirname, "..", "skills");

function parseFrontmatter(content) {
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return {};

    const result = {};
    for (const line of match[1].split(/\r?\n/)) {
        const colonIdx = line.indexOf(":");
        if (colonIdx > 0) {
            result[line.slice(0, colonIdx).trim()] = line.slice(colonIdx + 1).trim();
        }
    }

    return result;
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
    scoreSkill,
};

export default {
    SKILLS_DIR,
    extractTriggers,
    findBestSkill,
    listSkills,
    listSkillDirs,
    parseFrontmatter,
    readSkill,
    scoreSkill,
};
