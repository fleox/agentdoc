# Review checklist

Run `lint --all --json` first and fix its errors. Then, page by page:

- [ ] The page has ONE type (tutorial, how-to, reference, explanation) and its title says what it is.
- [ ] Front matter: specific title, one-sentence description, position consistent with its siblings.
- [ ] The first paragraph says what the reader gets.
- [ ] Prerequisites are listed before the steps.
- [ ] Steps are numbered, one action each, with the expected result.
- [ ] Code blocks have a language; commands run as written; no secrets or personal data.
- [ ] Links are relative `.md` paths and their text describes the target.
- [ ] Images have alt text and still match the product.
- [ ] Terms match the rest of the site and the style guide.
- [ ] The page links to the next logical page; some other page links to it (no orphan).
- [ ] Translations of the page are not stale (`locales status <code>`).

Report findings grouped by severity with the proposed fix, and change nothing before the user picks what to do.
