# GitHub tokens

AgentDoc needs **Contents: read and write** on the repository holding the docs (and on the repository served by Pages when it is another one).

1. Open https://github.com/settings/personal-access-tokens/new (fine-grained token).
2. Resource owner: the user or organisation owning the repositories. Expiration: as the user's policy allows.
3. Repository access: **Only select repositories** - the docs repository (+ the Pages repository).
4. Repository permissions: **Contents: Read and write**, **Metadata: Read-only** (automatic). Optional: **Pages: Read and write** to let `doctor` read the Pages settings.
5. Generate, then store it WITHOUT pasting it in the chat - in Claude Code: `python3 <skill dir>/scripts/agentdoc.py credentials set github:acme`.

Already signed in with the GitHub CLI (`gh auth status`)? `python3 <skill dir>/scripts/agentdoc.py credentials set github:acme --from-gh --json` reuses that login.

GitHub Pages: in the repository settings, Pages, "Deploy from a branch", choose the branch / folder of the plan's hosting. A project site is served at `https://<owner>.github.io/<repo>/` - the site `baseUrl` must be `/<repo>/` (the install sets it).

The same token can serve the content repository and the hosting: omit `hosting.credential` and the project's account is reused.

GitLab: Project, Settings, Access tokens, scope `api`, role Developer. Store it as `gitlab:<name>`.
