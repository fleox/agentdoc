---
slug: /migration
title: Migrating from version 1
sidebar_position: 4
tags: [upgrade]
---

Version 2 renames a few options and drops the XML configuration format.

## Renamed options

```diff
 {
-  "columns": 12,
+  "grid": { "columns": 12 },
-  "interval": 60
+  "refresh": 60
 }
```

## Removed features

- [x] XML configuration files
- [x] The `legacy` renderer
- [ ] Inline scripts (deprecated, removed in version 3)

Run `acme migrate` to rewrite a version 1 file automatically.
