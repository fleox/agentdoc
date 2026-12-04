# Generated reference docs

## OpenAPI

`reference from-openapi <file> --into reference/api` reads an OpenAPI 3.x or Swagger 2.0 document (JSON or YAML) and writes:

- `index.md` - API title, version, servers, authentication schemes, a table of endpoint groups;
- one page per tag - every operation with method and path, parameters, request body, responses;
- `schemas.md` - every component schema with its fields.

## CLI help

`reference from-cli-help <source> --into reference/cli` reads the JSON help of a CLI built like AgentDoc / AgentCRM (`<cli> help --json`: `{ name, version, commands: [{ name, summary, usage, options, subcommands }] }`). The source is a JSON file or a command to run (`"mycli help"`; `--json` is appended). It writes an index and one page per command.

## Rules

- Run without `--yes` first: the plan lists `create`, `update`, `unchanged`, `kept` (hand-written pages at a generated path, never touched) and `stale` (pages an earlier run generated that the source no longer has - delete them yourself if the user agrees).
- Generated pages carry `agentdoc_generated` in their front matter. Do not edit them by hand: improve the source (spec descriptions, CLI summaries) and regenerate.
- Put the conceptual and task pages next to the generated folder and link to the generated pages (`./reference/api/pets.md#listpets`).
- In CI, regenerate on a schedule and open a pull request with the result, or publish directly when the source is trusted.
