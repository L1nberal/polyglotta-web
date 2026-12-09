<!-- GSD:project-start source:PROJECT.md -->

## Project

**Polyglot**

Polyglot is a public, SEO-optimized web application that helps language learners turn authentic content into useful vocabulary practice. Users choose a native language and one target language from Vietnamese, English, or Chinese, paste a target-language passage or YouTube URL, and receive contextual vocabulary analysis that can become flashcards and spaced-repetition study sessions.

The product replaces the friction of looking up words while reading and manually building Anki decks, while keeping the learning experience clean, minimal, and focused.

**Core Value:** A learner can turn content they already want to understand into accurate, contextual vocabulary practice with minimal manual work.

### Constraints

- **Languages**: v1 supports only Vietnamese, English, and Chinese — keeps language QA and content coverage manageable.
- **Cost**: Minimize AI token usage — deterministic language checks first; no automatic image generation or image search in v1.
- **Account access**: Email/password accounts require verified email before learning pages; authentication and onboarding gates must be enforced server-side, not only in the UI.
- **SEO**: Public landing and discoverable marketing/content pages must be crawlable, fast, localized appropriately, and include useful metadata and structured content.
- **Maintainability**: Frontend features and backend layers must remain modular with clear separation of concerns; avoid monolithic feature components or controllers.
- **Security**: AI keys, OAuth secrets, email credentials, database credentials, and other provider configuration must remain in environment variables and never be exposed to clients.

<!-- GSD:project-end -->

<!-- GSD:stack-start source:STACK.md -->

## Technology Stack

Technology stack not yet documented. Will populate after codebase mapping or first phase.
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
