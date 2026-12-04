# Default style guide

Apply the site's `styleGuide` (`config get styleGuide`) first; these defaults fill the gaps.

- **Audience:** say who the page is for in the intro when it is not obvious.
- **Voice:** second person, present tense, active voice. "Run `agentdoc lint`", not "The lint command should be run".
- **Sentences:** short (under ~25 words), one idea per paragraph, the key information first.
- **Words:** the same term for the same concept on every page; define it once (link to the explanation). Avoid "simply", "just", "easy", "obviously", "please", "note that". Spell out acronyms on first use.
- **Titles:** sentence case, specific, under 60 characters, no trailing punctuation. Navigation labels can be shorter (`sidebar_label`).
- **Descriptions:** one sentence, under 160 characters, says what the reader gets.
- **Numbers and UI:** UI labels in bold (**Settings**), file names, commands, keys and values in code (`agentdoc.config.json`).
- **Examples:** realistic (acme, docs.acme.com), complete, copy-pasteable; never real secrets or personal data.
- **Accessibility:** alt text on every image (what it shows, not "image"), meaningful link text, no information given only by colour.
- **Freshness:** when behaviour changes, update the page in the same change; lint's `stale-page` lists pages not touched for `staleAfterDays`.

To make a rule enforceable, add it to the site config, e.g. `config set --patch '{"styleGuide":{"forbiddenTerms":[{"term":"simply"},{"term":"login","replacement":"sign in"}],"requireDescription":true,"maxTitleLength":60}}'`.
