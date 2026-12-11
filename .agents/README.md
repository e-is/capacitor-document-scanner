# AI agents configuration

All the configuration of AI agents (rules, skills) lives in **`.agents/`**, with a single entry point:
[`AGENTS.md`](../AGENTS.md) at the repository root (same organisation as the SUMARiS app).
Tool-specific folders only contain **directory symlinks** to `.agents/` (never copies).

```text
AGENTS.md            entry point: general instructions + index of rules and skills
CLAUDE.md            "@AGENTS.md" (import)
.agents/
├── README.md        this file
├── rules/           development rules (loaded on demand, see `paths:`)
└── skills/<name>/   procedures (SKILL.md)
.claude/{rules,skills}       -> ../.agents/...
.junie/{AGENTS.md,rules,skills} -> ...
.aiassistant/{rules,skills}  -> ../.agents/...
```

Rules: technical knowledge (how to code and test). Skills: procedures (branching, upgrades, upstream sync,
release, test app). When an agent learns a technical pitfall, it updates the matching rule or skill.
