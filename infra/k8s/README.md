# Kubernetes

`base/` holds plain manifests for the three runtime workloads (API, workers, web). Apply with:

```bash
kubectl apply -k infra/k8s/base
```

`lume-secrets` must provide `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `UPLOAD_SIGNING_SECRET`,
`STORAGE_DRIVER`, `STORAGE_ROOT`, `STORAGE_PUBLIC_PREFIX` and `PUBLIC_ORIGIN`. The workers image
bundles FFmpeg; media should live on a shared ReadWriteMany volume or, preferably, in S3/R2 with
`STORAGE_DRIVER=s3`.

Health endpoints: API `GET /v1/health`, workers `GET /health`, web `GET /`.
