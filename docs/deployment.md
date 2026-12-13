# Production Deployment Guide

This guide describes how to deploy Sabha in production using `docker-compose.prod.yml` and Caddy for automatic HTTPS. The local development configuration in `docker-compose.yml` remains separate and unchanged.

## Architecture Overview

- **Project name**: `sabha-prod` (isolated from the default local development Compose project).
- **Public ingress**: Only `caddy` (`caddy:2-alpine`) publishes ports (`80` and `443`) and proxies requests for `DOMAIN` to `frontend:3001`.
- **Internal services**: `db` (`postgres:17-alpine`), `backend` (Express 5 on port `3000`), and `frontend` (Next.js on port `3001`) stay on the internal Compose network with no host port mappings.
- **API proxy**: `BACKEND_INTERNAL_URL=http://backend:3000` is passed to `frontend` both as a Docker build argument (baking Next.js `/api/*` rewrites at build time) and as a runtime environment variable.
- **Reliability**: All services use `restart: unless-stopped`, service healthchecks, and `json-file` log rotation (`max-size: 10m`, `max-file: 3`).
- **Persistence**: Named volumes `postgres_prod_data`, `caddy_data` (TLS certificates), and `caddy_config`.
- **Fail-fast secrets**: `DOMAIN`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` have no defaults and must be provided via `.env`. Both Docker Compose and the backend (`NODE_ENV=production`) fail at startup if required variables are missing.

## 1. Prerequisites

- A Linux server with Docker Engine and Docker Compose v2 (`docker compose version`).
- A domain name (for example, `tickets.example.com`) with DNS `A` (and optional `AAAA`) records pointing to the server's public IP address.
- Firewall rules allowing inbound TCP ports `80` (ACME HTTP-01 challenge and HTTP-to-HTTPS redirect) and `443` (HTTPS). Keep port `5432`, `3000`, and `3001` closed externally.

## 2. Create 2 GB of Swap Before the First Build

On small virtual machines (1-2 GB RAM), building the Next.js production bundle inside Docker can exhaust memory. Create a 2 GB swap file before running the first build:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
swapon --show
```

## 3. Clone and Configure `.env`

Clone the repository and create `.env` from `.env.production.example`:

```bash
git clone <your-repository-url> sabha
cd sabha
cp .env.production.example .env
```

`.env` is ignored by git (`.gitignore`) and excluded from both Docker build contexts (`backend/.dockerignore` and `frontend/.dockerignore`).

Generate URL-safe secrets for `POSTGRES_PASSWORD` and `JWT_SECRET` using `openssl rand -hex 32` so special characters (such as `@`, `/`, `:`, or `?`) cannot break `DATABASE_URL`:

```bash
openssl rand -hex 32   # use output for POSTGRES_PASSWORD
openssl rand -hex 32   # use output for JWT_SECRET
```

Edit `.env` and fill in all required values:

```dotenv
DOMAIN=tickets.example.com

POSTGRES_USER=postgres
POSTGRES_DB=tickets_prod
POSTGRES_PASSWORD=<64-char-hex-from-openssl>

JWT_SECRET=<64-char-hex-from-openssl>

ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=<8-to-128-char-strong-password>
```

> Note: `ADMIN_PASSWORD` must be between 8 and 128 characters.

## 4. Validate and Start the Production Stack

Validate that all required environment variables are resolved cleanly:

```bash
docker compose -f docker-compose.prod.yml config > /dev/null
```

If any required variable is missing or empty, Compose exits immediately with an error naming the missing variable.

Build and start all containers in detached mode:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

On startup, `backend` automatically runs database migrations (`npm run migrate:up`), seeds the initial admin user (`npm run seed:admin`), and starts the API server once `db` is healthy.

## 5. Verify the Deployment

Check container states and health:

```bash
docker compose -f docker-compose.prod.yml ps
```

Wait until `db`, `backend`, `frontend`, and `caddy` show `healthy` (or `running` / `healthy`).

Inspect logs for migrations, admin seeding, and TLS certificate issuance:

```bash
docker compose -f docker-compose.prod.yml logs -f backend caddy
```

Verify the internal backend health endpoint through the running backend container:

```bash
docker compose -f docker-compose.prod.yml exec backend node -e "fetch('http://127.0.0.1:3000/health').then(r => r.json()).then(console.log)"
```

Open `https://<DOMAIN>` in a browser (or test `/api/auth/login` against `https://<DOMAIN>`) and verify the TLS certificate and admin login.

## 6. Operations

### Updating and Redeploying

Pull the latest code and rebuild images without deleting persistent volumes:

```bash
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

### Viewing Logs

```bash
docker compose -f docker-compose.prod.yml logs --tail=100 -f
```

### Stopping and Starting

```bash
docker compose -f docker-compose.prod.yml stop
docker compose -f docker-compose.prod.yml start
```

Do **not** pass `-v` to `down` unless you intend to destroy `postgres_prod_data`, `caddy_data`, and `caddy_config`.

### Database Backup and Restore

Create a compressed SQL dump from the running `db` container:

```bash
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U postgres -d tickets_prod -Fc > backup-$(date +%F).dump
```

Restore from a dump into `tickets_prod`:

```bash
docker compose -f docker-compose.prod.yml exec -T db pg_restore -U postgres -d tickets_prod --clean --if-exists < backup-YYYY-MM-DD.dump
```

### Rotating Secrets or Admin Credentials

- **JWT secret**: Updating `JWT_SECRET` in `.env` and recreating `backend` (`docker compose -f docker-compose.prod.yml up -d backend`) invalidates all previously issued JWTs immediately.
- **Admin credentials**: The startup admin seed is idempotent; changing `ADMIN_PASSWORD` in `.env` does not overwrite the password hash of an already-seeded admin account.

## 7. Troubleshooting

- **Compose fails with `must be set in .env`**: Ensure `.env` exists in the repository root and `DOMAIN`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` are all non-empty.
- **Caddy fails to bind ports 80 or 443**: Stop any other web server (such as Nginx or Apache) running on the host before starting `docker-compose.prod.yml`.
- **TLS certificate fails to issue**: Confirm DNS for `DOMAIN` resolves to the server's public IP and ports `80` and `443` are reachable from the internet.
- **Local smoke test without public DNS**: Set `DOMAIN=localhost` in `.env` to test the full stack locally with Caddy's internal self-signed TLS certificate (`curl -k https://localhost/`).
