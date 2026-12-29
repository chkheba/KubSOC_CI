#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
CLUSTER_NAME="kubesoc-cluster"

if kind get clusters | grep -Fxq "$CLUSTER_NAME"; then
    echo "Le cluster existe deja."
else
    kind create cluster \
        --name "$CLUSTER_NAME" \
        --config "$ROOT_DIR/infrastructure/kind-config.yaml"
fi

kubectl --context "kind-$CLUSTER_NAME" apply \
    -f "$ROOT_DIR/infrastructure/kubernetes/namespaces.yaml"

kubectl --context "kind-$CLUSTER_NAME" wait \
    --for=condition=Ready nodes --all --timeout=120s

echo "Infrastructure Kubernetes prete."
