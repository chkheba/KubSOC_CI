#!/usr/bin/env bash
set -euo pipefail

ENVIRONMENT="${1:?Indiquer staging ou production}"
REVISION="${2:?Indiquer la revision stable}"
EXPECTED_VERSION="${3:-}"
CONTEXT="kind-kubesoc-cluster"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

case "$ENVIRONMENT" in
    staging|production) ;;
    *) echo "Environnement invalide"; exit 1 ;;
esac

if [[ ! "$REVISION" =~ ^[1-9][0-9]*$ ]]; then
    echo "Revision invalide"
    exit 1
fi

echo "Rollback vers la revision $REVISION dans $ENVIRONMENT"

kubectl --context "$CONTEXT" -n "$ENVIRONMENT" \
    rollout undo deployment/kubesoc-app \
    --to-revision="$REVISION"

"$SCRIPT_DIR/health-check.sh" \
    "$ENVIRONMENT" "$EXPECTED_VERSION"

echo "Rollback termine avec succes."
