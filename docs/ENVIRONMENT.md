# Environment

See `.env.example`. Nothing sensitive committed.

## Server
- `NODE_ENV`, `PORT`, `PUBLIC_BASE_URL`, `CORS_ORIGINS`
- `DATABASE_URL` (PostgreSQL+PostGIS)
- `JWT_SECRET` (**required production**), `JWT_ACCESS_TTL_SECONDS`, `JWT_REFRESH_TTL_SECONDS`
- `REALTIME_ENABLED`
- `STORAGE_DRIVER=local|s3`, `STORAGE_LOCAL_DIR`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
- `LOG_LEVEL`

## Web
- `NEXT_PUBLIC_API_BASE_URL`

## Mobile
- `EXPO_PUBLIC_API_BASE_URL`, `extra.apiBaseUrl`, `extra.eas.projectId`, push keys (`GOOGLE_SERVICES_JSON`, `GOOGLE_SERVICE_INFO_PLIST`)

## Secrets management
Use a secrets manager in production; rotate; never log secrets. 
