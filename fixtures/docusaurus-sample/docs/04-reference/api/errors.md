---
sidebar_position: 3
description: Error codes raised by sources and renderers.
---

# Errors

## Error codes

| Code | Meaning | Retry? |
| --- | --- | :---: |
| `SOURCE_TIMEOUT` | The source did not answer in time. | yes |
| `SOURCE_HTTP` | The source answered with a 4xx or 5xx status. | depends |
| `PARSE` | The response is not valid JSON. | no |
| `RENDER` | The renderer threw. | no |

## Handling errors

See [Events](./events.md) to listen for `acme:error`.
