# Deep Codebase Intelligence

**Start with broad context and explore deeply where needed.**

VdevAI starts with a structural understanding of your project, then performs targeted exploration for the specific context a task needs. Changes stay informed and aligned with your architecture instead of relying on guessed context.

Click **Initialize Project Intelligence** (or type `/init-pi`) once and VdevAI writes a compact `.project-ai/` snapshot into your repository: `overview.md` (stack, layout, commands, entry points), `patterns.md` (architecture and conventions) and `progress.md` (a capped rolling log). It is injected once at the start of each task — never in the system prompt — so the prompt prefix stays stable, caching keeps working, and the agent spends its turns on your code instead of re-discovering it.

Updates cost nothing extra: milestones and decisions are merged into `.project-ai/` locally when a task finishes or before the conversation is compacted. Turn it off anytime in **Settings → Features → Project Intelligence**.
