#!/bin/sh
# Usage: pnpm images [ai-factory-base agent-base agent-node ...]. With no names, it builds only ai-factory-base.
# An agent-* image needs agent-base: give both names, or build agent-base first.
# Set FACTORY_IMAGE_REGISTRY to use your registry, for example FACTORY_IMAGE_REGISTRY=ghcr.io/you/ai-factory.
set -eu
cd "$(dirname "$0")/../.."

registry=${FACTORY_IMAGE_REGISTRY:-ghcr.io/akuchin/ai-factory}
names=${*:-ai-factory-base}

build() {
  case "$1" in
    ai-factory-base | agent-base) docker build -f "infra/images/$1/Dockerfile" -t "$registry/$1:1" . ;;
    *) docker build --build-arg "BASE=$registry/agent-base:1" -t "$registry/$1:1" "infra/images/$1" ;;
  esac
}

for base in ai-factory-base agent-base; do
  case " $names " in *" $base "*) build "$base" ;; esac
done
for name in $names; do
  case "$name" in ai-factory-base | agent-base) ;; *) build "$name" ;; esac
done

docker pull docker:29.9.2-dind
