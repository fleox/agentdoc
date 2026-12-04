---
sidebar_position: 3
sidebar_label: Static hosts
---

# Static hosting

The output of `acme build` is a folder of static files. Upload it to any static host.

1. Run `acme build --out dist`.
2. Upload the content of `dist/`.
3. Configure the host to serve `index.html` for unknown paths.

Cloud-specific notes live in the cloud pages: [AWS](./cloud/aws.md), [Google Cloud](./cloud/gcp.md) and [Azure](./cloud/azure.md).
