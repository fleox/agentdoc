---
title: "Part 3: deploy it"
sidebar_label: 3. Deploy it
pagination_next: null
---

Build and ship the container described in the [Docker guide](../02-guides/deployment/docker.md).

```bash
acme build --out dist
docker build -t shop-monitor .
```

## You made it :tada:

Congratulations, the tutorial is over. :rocket:
