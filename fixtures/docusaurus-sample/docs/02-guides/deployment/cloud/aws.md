# Amazon Web Services

Serve the bundle from an S3 bucket behind CloudFront.

```bash
aws s3 sync dist/ s3://my-dashboard --delete
```

Set the CloudFront error response for `403` and `404` to `/index.html` with status `200`.
