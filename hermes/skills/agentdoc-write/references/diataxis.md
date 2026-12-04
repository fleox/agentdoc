# Diataxis in practice

## Tutorial

- Goal: the reader gains confidence by completing something real.
- One path, no alternatives ("you can also..." belongs elsewhere). Every step works when followed literally; show what the reader should see.
- Starts from zero (state prerequisites), ends with a working result and "Next steps" links to how-tos and explanations.
- Keep it short enough to finish in one sitting. Test it.

## How-to guide

- Goal: solve one real-world problem for someone who knows the basics.
- Title = the goal, verb first ("Publish to S3", "Add a language").
- "Before you start" (prerequisites), numbered steps, "Troubleshooting" for known failures, links to the reference for every option you mention.
- Choices are fine ("If you use GitLab, ..."), Tabs help.

## Reference

- Goal: accurate lookup. Consistent structure for every entry (same headings, same table columns).
- Describe, do not instruct. No opinions, minimal prose, an example per entry.
- Generate it when a source of truth exists (OpenAPI, CLI help, config schema): `reference from-openapi`, `reference from-cli-help`.

## Explanation

- Goal: understanding - why things are the way they are, trade-offs, architecture, history.
- Prose with headings, diagrams (mermaid code fences), links to the how-tos that apply the concept.
- No step-by-step instructions.

## Choosing

Ask: is the reader studying (tutorial, explanation) or working (how-to, reference)? Is the content practical steps (tutorial, how-to) or knowledge (reference, explanation)? When a draft answers two of these, split it into two pages and link them.
