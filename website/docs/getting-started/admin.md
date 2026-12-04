---
title: The browser admin
description: Edit pages, structure and settings in the browser admin, served locally or next to your published site.
sidebar_position: 3
---

The admin is a web app that edits the same project files as the CLI. It has no server: it talks directly to your repository, bucket or folder from the browser.

## Open it

- **On your computer:** `agentdoc serve` in a project folder serves the admin on `http://localhost:4173/` and a live preview of the site.
- **Next to the published site:** an installed site gets its admin under `<site>/admin/`. `agentdoc deploy-admin` updates it to the current release.

## Sign in

The admin's `config.js` only says where the project lives (public settings). Each browser asks once for its own access — a GitHub token, bucket keys, or a folder picked with the browser's folder picker — and keeps it in that browser.

## What you can do

- Write and edit pages with a Markdown editor and a live preview.
- Reorder the sidebar, rename folders, move pages (links are rewritten and a redirect is added).
- Release versions, add languages and follow translation status.
- Edit the navbar, footer, colors and the style guide.
- Run lint and publish, with the same plan as the CLI.
