---
sidebar_position: 1
tags: [deployment]
---

# Docker

Build a static bundle, then serve it with any web server image.

```dockerfile title="Dockerfile" showLineNumbers
FROM node:20-alpine AS build
WORKDIR /app
COPY . .
# highlight-next-line
RUN npx acme build --out dist

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
```

Run it locally:

```bash
docker build -t my-dashboard .
docker run -p 8080:80 my-dashboard
```
