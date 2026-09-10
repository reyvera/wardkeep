#!/usr/bin/env bash
# Read-only diagnostics for a Wardkeep Compose deployment.
# Run from the directory containing docker-compose.yml and .env.

set -u

failures=0
web_port=3000

pass() { printf '  [ok] %s\n' "$1"; }
warn() { printf '  [!!] %s\n' "$1"; failures=$((failures + 1)); }

if ! command -v docker >/dev/null 2>&1; then
  printf 'Wardkeep doctor: Docker is not installed or not on PATH.\n' >&2
  exit 2
fi
if ! docker compose version >/dev/null 2>&1; then
  printf 'Wardkeep doctor: Docker Compose v2 is required.\n' >&2
  exit 2
fi

printf 'Wardkeep doctor\n\n'

if [ -f .env ]; then
  pass 'Found .env configuration.'
  configured_port=$(sed -n 's/^WEB_PORT=//p' .env | tail -n 1)
  case "$configured_port" in
    '' | *[!0-9]*) ;;
    *) web_port=$configured_port ;;
  esac
  image_tag=$(sed -n 's/^WARDKEEP_IMAGE_TAG=//p' .env | tail -n 1)
  if [ -n "$image_tag" ]; then
    pass "Configured release image tag: $image_tag"
  else
    warn 'WARDKEEP_IMAGE_TAG is not set; add an explicit release tag before upgrading.'
  fi
  encryption_key=$(sed -n 's/^ENCRYPTION_KEY=//p' .env | tail -n 1)
  case "$encryption_key" in
    '') warn 'ENCRYPTION_KEY is missing or empty.' ;;
    change-me-in-production) warn 'ENCRYPTION_KEY still uses the unsafe placeholder.' ;;
    *) pass 'ENCRYPTION_KEY is configured.' ;;
  esac
  postgres_password=$(sed -n 's/^POSTGRES_PASSWORD=//p' .env | tail -n 1)
  case "$postgres_password" in
    '') warn 'POSTGRES_PASSWORD is missing or empty.' ;;
    postgres) warn 'POSTGRES_PASSWORD still uses the unsafe placeholder.' ;;
    *) pass 'POSTGRES_PASSWORD is configured.' ;;
  esac
else
  warn 'No .env file found in this directory.'
fi

if docker compose config --quiet >/dev/null 2>&1; then
  pass 'Compose configuration is valid.'
else
  warn 'Compose configuration is invalid; run docker compose config for details.'
fi

running_services=$(docker compose ps --status running --services 2>/dev/null || true)
for service in web api worker postgres redis; do
  if printf '%s\n' "$running_services" | grep -Fx "$service" >/dev/null 2>&1; then
    pass "$service container is running."
  else
    warn "$service container is not running."
  fi
done

if command -v curl >/dev/null 2>&1; then
  if curl --fail --silent --show-error --max-time 5 "http://127.0.0.1:${web_port}/api/health" >/dev/null; then
    pass "API health endpoint responded through web port $web_port."
  else
    warn "API health endpoint did not respond through web port $web_port."
  fi
else
  warn 'curl is unavailable; could not verify the API health endpoint.'
fi

printf '\n'
if [ "$failures" -eq 0 ]; then
  printf 'Wardkeep doctor: no problems found.\n'
  exit 0
fi

printf 'Wardkeep doctor: %s check(s) need attention. See docker compose logs and the deployment guide.\n' "$failures" >&2
exit 1
