---
title: Installation
description: Install the Acme Widgets CLI and runtime on macOS, Linux or Windows.
tags: [setup]
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Installation

Acme Widgets needs **Node.js 18 or newer**. Check your version first:

```bash
node --version
```

## Install the CLI

<Tabs groupId="package-manager">
  <TabItem value="npm" label="npm" default>

```bash
npm install --global @acme/widgets-cli
```

  </TabItem>
  <TabItem value="yarn" label="Yarn">

```bash
yarn global add @acme/widgets-cli
```

  </TabItem>
  <TabItem value="pnpm" label="pnpm">

```bash
pnpm add --global @acme/widgets-cli
```

  </TabItem>
</Tabs>

## Install the runtime

The runtime is a regular dependency of your project:

<Tabs groupId="package-manager">
  <TabItem value="npm" label="npm" default>

```bash
npm install @acme/widgets
```

  </TabItem>
  <TabItem value="yarn" label="Yarn">

```bash
yarn add @acme/widgets
```

  </TabItem>
  <TabItem value="pnpm" label="pnpm">

```bash
pnpm add @acme/widgets
```

  </TabItem>
</Tabs>

:::tip

Pin the runtime version in production. The CLI follows its own release cycle and is safe to keep up to date.

:::

## Verify the installation

```bash title="terminal"
acme --version
acme doctor
```

:::warning Corporate proxies

Behind a proxy, set `HTTPS_PROXY` before running `acme doctor`, otherwise the registry check times out.

:::

Next, follow the [quick start](./02-quick-start.mdx).
