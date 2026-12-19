#!/bin/sh
set -eu
vite build
config=$(mktemp ./wrangler-build-XXXXXX.toml)
trap 'rm -f "$config"' EXIT
cp wrangler.toml.example "$config"
WRANGLER_HIDE_BANNER=true wrangler deploy --dry-run --config "$config" --outdir dist/worker
