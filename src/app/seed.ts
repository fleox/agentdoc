// Seeds a new project: seedProject (templates owned by the engine), with a
// minimal fallback (site config + one doc through the docs ops) while the
// engine's seed op is not available.
import type { OpsContext } from "../ops/context";
import { seedProject } from "../ops/seed";
import { createDoc } from "../ops/docs";
import { updateSiteConfig } from "../ops/site";

const WELCOME = `Welcome to your documentation, written in Markdown.

:::tip

Press **+** in the editor to insert admonitions, code blocks, tabs and more — or ask the assistant to draft a page.

:::

## Next steps

- Create pages in **Docs** and drag them to reorder the sidebar.
- Configure the hosting in **Settings**, then **Publish**.
`;

export async function seedNewProject(ctx: OpsContext, opts: { template: "starter" | "empty"; title?: string; url?: string; locale?: string }): Promise<void> {
  try {
    await seedProject(ctx, opts);
  } catch (err) {
    if (!/not implemented/i.test((err as Error).message)) throw err;
    await updateSiteConfig(ctx, { title: opts.title || "My Docs", ...(opts.url ? { url: opts.url } : {}) });
    await createDoc(ctx, { path: "intro.md", title: "Introduction", frontMatter: { sidebar_position: 1 }, body: opts.template === "starter" ? WELCOME : "" });
  }
}
