#!/usr/bin/env bash
set -euo pipefail

DOCKERHUB_USER="${1:-reemedris}"
TAG="${2:-$(git rev-parse --short HEAD 2>/dev/null || echo latest)}"
PREFIX="${DOCKERHUB_USER}/medistock"

echo ">>> Logging into Docker Hub as ${DOCKERHUB_USER}..."
docker login -u "${DOCKERHUB_USER}"

echo ">>> Building & pushing ${PREFIX}-web:${TAG} (same-origin Rancher Ingress)..."
docker build \
  --build-arg NEXT_PUBLIC_API_URL="" \
  -f apps/web/Dockerfile \
  -t "${PREFIX}-web:${TAG}" \
  -t "${PREFIX}-web:latest" \
  .
docker push "${PREFIX}-web:${TAG}"
docker push "${PREFIX}-web:latest"

for dir in services/*/; do
  svc="$(basename "$dir")"
  [ -f "${dir}Dockerfile" ] || continue
  echo ">>> Building & pushing ${PREFIX}-${svc}:${TAG} ..."
  docker build \
    -f "${dir}Dockerfile" \
    -t "${PREFIX}-${svc}:${TAG}" \
    -t "${PREFIX}-${svc}:latest" \
    .
  docker push "${PREFIX}-${svc}:${TAG}"
  docker push "${PREFIX}-${svc}:latest"
done

echo "All 9 images pushed to Docker Hub under ${PREFIX}-*:${TAG} and :latest!"
