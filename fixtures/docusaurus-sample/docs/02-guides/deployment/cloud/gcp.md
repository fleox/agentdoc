---
title: Google Cloud
---

Use a Cloud Storage bucket configured as a website.

```bash
gsutil -m rsync -r -d dist gs://my-dashboard
gsutil web set -m index.html -e index.html gs://my-dashboard
```
