---
sidebar_position: 2
---

# Kubernetes

Use the [Docker image](./docker.md) in a Deployment.

```yaml title="deployment.yaml" {6-7}
apiVersion: apps/v1
kind: Deployment
metadata:
  name: dashboard
spec:
  replicas: 2
  revisionHistoryLimit: 3
  selector:
    matchLabels:
      app: dashboard
```

:::danger

Never mount data source credentials in the static bundle: they would be readable by every visitor. Use a backend proxy.

:::
