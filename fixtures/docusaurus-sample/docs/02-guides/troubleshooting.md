---
sidebar_position: 5
---

# Troubleshooting

## The page stays blank

Open the browser console. Most of the time a data source URL is wrong.

<details>
  <summary>Still blank after fixing the URL?</summary>

Check that the API sends CORS headers allowing your dashboard origin.

```http
Access-Control-Allow-Origin: https://dashboard.example.com
```

</details>

## Widgets show stale data

<details>
<summary>Is a cache enabled?</summary>

Look for a `cache` block on the source, then read [Caching strategies](./data/caching.md).

</details>

## Checklist before opening an issue

- [ ] I ran `acme doctor`
- [ ] I tried with the `light` theme
- [x] I read the [FAQ](../faq.md)
