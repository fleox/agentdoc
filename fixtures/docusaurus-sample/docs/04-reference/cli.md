---
sidebar_position: 1
---

# The `acme` CLI

`acme` is the command line tool installed by `@acme/widgets-cli`.

## acme new

Creates a project.

```bash
acme new <name> [--template blank|metrics]
```

## acme build

Builds the static bundle.

```js title="acme.build.js" showLineNumbers {2}
export default {
  out: 'dist',
  // highlight-start
  minify: true,
  sourcemaps: false,
  // highlight-end
};
```

## acme check

Validates `widgets.config.json` and exits with a non-zero code on errors.

```js
const config = loadConfig();
// this-will-error
config.widgets.push(undefined);
```

## acme doctor

Prints environment diagnostics.

## acme migrate

Rewrites a version 1 configuration. See the [migration guide](/migration).
