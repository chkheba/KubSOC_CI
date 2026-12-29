#!/usr/bin/env bash
set -euo pipefail

ENVIRONMENT="${1:?Indiquer environnement}"
IMAGE="${2:?Indiquer image Docker}"
VERSION="${3:?Indiquer version}"
CONTEXT="kind-kubesoc-cluster"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

case "$ENVIRONMENT" in
    staging|production) ;;
    *) echo "Environnement invalide"; exit 1 ;;
esac

[[ "$IMAGE" =~ ^[a-zA-Z0-9./_:@-]+$ ]] || exit 1
[[ "$VERSION" =~ ^[a-zA-Z0-9._-]+$ ]] || exit 1

k() {
    kubectl --context "$CONTEXT" -n "$ENVIRONMENT" "$@"
}

# Verifier et memoriser la version stable
"$SCRIPT_DIR/health-check.sh" "$ENVIRONMENT"

REVISION=$(k get deployment kubesoc-app \
    -o jsonpath='{.metadata.annotations.deployment\.kubernetes\.io/revision}')

OLD_VERSION=$(k exec deployment/kubesoc-app -- \
    node -p 'process.env.APP_VERSION')

MIGRATION_JOB="kubesoc-migrate-$(date +%s)-$$"

# Executer les migrations
k create -f - <<YAML
apiVersion: batch/v1
kind: Job
metadata:
  name: $MIGRATION_JOB
spec:
  backoffLimit: 1
  activeDeadlineSeconds: 120
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: $IMAGE
          imagePullPolicy: IfNotPresent
          command: ["npm", "run", "db:migrate"]
          envFrom:
            - secretRef:
                name: kubesoc-app-secret
YAML

if ! k wait --for=condition=complete \
    "job/$MIGRATION_JOB" --timeout=150s; then
    k logs "job/$MIGRATION_JOB" || true
    echo "Migration echouee. Deploiement annule."
    exit 1
fi

# Mettre a jour le Deployment
k patch deployment kubesoc-app --type=strategic -p \
"{
  \"spec\": {
    \"template\": {
      \"metadata\": {
        \"annotations\": {
          \"kubesoc-deployment\": \"$MIGRATION_JOB\"
        }
      },
      \"spec\": {
        \"containers\": [{
          \"name\": \"kubesoc-app\",
          \"image\": \"$IMAGE\",
          \"env\": [
            {\"name\": \"APP_VERSION\", \"value\": \"$VERSION\"},
            {\"name\": \"DEPLOYMENT_ID\", \"value\": \"$ENVIRONMENT-$VERSION\"}
          ]
        }]
      }
    }
  }
}"

# Valider ou restaurer
if "$SCRIPT_DIR/health-check.sh" "$ENVIRONMENT" "$VERSION"; then
    echo "Deploiement reussi : $ENVIRONMENT"
else
    echo "Deploiement echoue. Lancement du rollback."
    "$SCRIPT_DIR/rollback.sh" \
        "$ENVIRONMENT" "$REVISION" "$OLD_VERSION"
    exit 1
fi
