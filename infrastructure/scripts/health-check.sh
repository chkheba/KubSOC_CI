#!/usr/bin/env bash
set -euo pipefail

ENVIRONMENT="${1:-staging}"
EXPECTED_VERSION="${2:-}"
CONTEXT="kind-kubesoc-cluster"

case "$ENVIRONMENT" in
    staging|production) ;;
    *) echo "Environnement invalide"; exit 1 ;;
esac

kubectl --context "$CONTEXT" -n "$ENVIRONMENT" \
    rollout status deployment/kubesoc-app --timeout=120s

kubectl --context "$CONTEXT" -n "$ENVIRONMENT" \
    exec deployment/kubesoc-app -- node -e '
const expected = process.argv[1];

async function check() {
    for (const path of ["/health", "/ready", "/version"]) {
        const response = await fetch(
            "http://kubesoc-app:3000" + path,
            { signal: AbortSignal.timeout(5000) }
        );

        if (!response.ok) {
            throw new Error(path + " HTTP " + response.status);
        }

        const data = await response.json();

        if (path === "/health" && data.status !== "ok")
            throw new Error("API indisponible");

        if (path === "/ready" &&
            (data.status !== "ready" || data.checks?.database !== "ok"))
            throw new Error("Application non prete");

        if (path === "/version" && expected && data.version !== expected)
            throw new Error("Version incorrecte");

        console.log(path, "OK", JSON.stringify(data));
    }
}

check().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
' "$EXPECTED_VERSION"

echo "Health checks reussis : $ENVIRONMENT"
