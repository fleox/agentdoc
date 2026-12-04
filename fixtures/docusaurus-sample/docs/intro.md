---
id: intro
title: Welcome to Acme Widgets
sidebar_label: Introduction
sidebar_position: 1
slug: /
keywords: [widgets, dashboards, acme]
---

# Welcome to Acme Widgets

**Acme Widgets is a small toolkit for building dashboard widgets.** You describe a widget in a few lines of configuration, plug in a data source, and the runtime takes care of layout, theming and refreshing.

This documentation is organised in four parts:

- [Getting started](/getting-started) walks you from installation to your first widget.
- The [guides](./02-guides/index.md) cover everyday tasks: widgets, styling, deployment and data sources.
- The [tutorials](./03-tutorials/00-start-here.md) build a complete dashboard step by step.
- The [reference](./04-reference/overview.md) lists every command, option and API.

## Who is this for?

Front-end developers who need to put live numbers on a screen without writing a charting library from scratch. Some familiarity with JavaScript and the command line is assumed.

## Key ideas

### Widgets are data

A widget is a plain object: a `type`, a `source` and a few display options. Because it is data, it can be stored, versioned and generated.

### Sources are pluggable

The runtime ships with REST and WebSocket sources. See [Data sources](./02-guides/data/rest-sources.md) to write your own.

### Themes are CSS variables

Every visual decision is a CSS custom property, so a theme is just a stylesheet. Read [Themes](./02-guides/widgets/styling/themes.md).

## Getting help

Questions are welcome on the [support page](./05-community/support.md). Found a bug? Read [Contributing](./05-community/contributing.md) first.
