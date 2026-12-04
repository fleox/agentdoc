---
title: Publish to an S3 bucket
description: Publish an AgentDoc site to an S3-compatible bucket (AWS, Cloudflare R2, OVHcloud, Scaleway) behind HTTPS.
sidebar_position: 4
---

## Before you start

- A bucket with static website hosting (or a CDN in front of it) and an HTTPS URL, for example `https://docs.acme.com`.
- An access key limited to that bucket with `GetObject`, `PutObject`, `DeleteObject` and `ListBucket`.

## Steps

1. Store the key in your terminal:

   ```bash
   agentdoc credentials set s3:main
   ```

2. Write the plan:

   ```json title="plan.json"
   {
     "alias": "acme-docs",
     "project": { "location": { "type": "local-folder", "settings": { "path": "/Users/me/acme-docs" } } },
     "hosting": { "type": "s3", "settings": { "region": "eu-west-3", "bucket": "docs-acme-com", "siteUrl": "https://docs.acme.com" }, "credential": "s3:main" }
   }
   ```

3. Install and publish:

   ```bash
   agentdoc install --plan plan.json
   agentdoc publish --site acme-docs
   agentdoc publish --site acme-docs --yes
   ```

For OVHcloud or Scaleway buckets without a bucket policy, add `"publicRead": true` to the hosting settings.

:::warning
Serve the site over HTTPS. The admin, uploaded to `admin/`, signs storage requests with WebCrypto, which browsers only allow on secure pages.
:::
