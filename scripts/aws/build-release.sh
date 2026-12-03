#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
if [[ -n "$(git status --porcelain)" ]]; then
  echo 'Build from a clean commit.' >&2
  exit 1
fi
version=$(git rev-parse HEAD)
output=$(realpath -m "${1:?Supply an output directory outside the checkout}")
case "$output/" in "$PWD/"*) echo 'Use an output directory outside the checkout.' >&2; exit 1;; esac
mkdir -p "$output"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
if [[ -n "${RDS_CA_FILE:-}" ]]; then
  cp "$RDS_CA_FILE" "$stage/rds-ca.pem"
else
  curl --fail --silent --show-error --proto '=https' https://truststore.pki.rds.amazonaws.com/ap-south-1/ap-south-1-bundle.pem -o "$stage/rds-ca.pem"
fi
grep -q -- '-----BEGIN CERTIFICATE-----' "$stage/rds-ca.pem"

build_options=()
if [[ -n "${NPM_CA_FILE:-}" ]]; then
  build_options+=(--secret "id=npm_ca,src=$NPM_CA_FILE")
fi
DOCKER_BUILDKIT=1 docker build "${build_options[@]}" --platform linux/amd64 -f backend/Dockerfile -t "cloudcommerce-backend-base:$version" .
printf 'FROM cloudcommerce-backend-base:%s\nCOPY --chmod=0444 rds-ca.pem /app/rds-ca.pem\n' "$version" > "$stage/Dockerfile"
DOCKER_BUILDKIT=1 docker build --platform linux/amd64 -t "cloudcommerce-backend:$version" "$stage"
docker save "cloudcommerce-backend:$version" | gzip > "$output/backend.tar.gz"

mkdir -p "$stage/lambda/workers"
container=$(docker create "cloudcommerce-backend:$version")
trap 'docker rm "$container" >/dev/null; rm -rf "$stage"' EXIT
for item in backend shared node_modules package.json rds-ca.pem; do
  docker cp "$container:/app/$item" "$stage/lambda/"
done
docker cp "$container:/app/workers/aws-order-processor" "$stage/lambda/workers/"
if find "$stage/lambda/node_modules" -type f -name '*.node' | grep -q .; then
  echo 'Native dependencies require a Lambda-compatible build environment.' >&2
  exit 1
fi
rm -f "$output/orders.zip"
(cd "$stage/lambda" && zip -q -r "$output/orders.zip" .)
npm ci
npm run build
tar -czf "$output/frontend.tar.gz" -C frontend/dist .
{
  printf 'release_version=%s\n' "$version"
  printf 'backend_sha256=%s\n' "$(sha256sum "$output/backend.tar.gz" | cut -d' ' -f1)"
  printf 'lambda_sha256_base64=%s\n' "$(openssl dgst -sha256 -binary "$output/orders.zip" | openssl base64 -A)"
} > "$output/release.txt"
cat "$output/release.txt"
