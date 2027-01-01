
from datetime import datetime, timezone
import json
from pathlib import Path
from uuid import uuid4


OUTPUT_DIR = Path(__file__).resolve().parent / "generated"


def event(ip, outcome, deployment_id, test_id):
    """Génère un événement d'authentification ECS."""

    return {
        "@timestamp": datetime.now(timezone.utc).isoformat(),
        "event": {
            "category": ["authentication"],
            "action": "login",
            "outcome": outcome
        },
        "source": {
            "ip": ip
        },
        "user": {
            "name": "test-user"
        },
        "service": {
            "name": "kubesoc-app",
            "version": "1.0.0",
            "environment": "staging"
        },
        "labels": {
            "deployment_id": deployment_id,
            "test_run_id": test_id
        }
    }


def save_events(events, path):
    """Enregistre les événements au format NDJSON."""

    Path(path).write_text(
        "".join(json.dumps(e) + "\n" for e in events),
        encoding="utf-8"
    )


def generate_scenarios():
    deployment_id = f"deploy-{uuid4().hex}"
    test_id = f"test-{uuid4().hex}"

    scenarios = {
        "positive_bruteforce": [
            event("192.0.2.10", "failure",
                  deployment_id, test_id)
            for _ in range(8)
        ],

        "positive_threshold": [
            event("192.0.2.11", "failure",
                  deployment_id, test_id)
            for _ in range(5)
        ],

        "negative_below_threshold": [
            event("192.0.2.20", "failure",
                  deployment_id, test_id)
            for _ in range(3)
        ],

        "negative_success": [
            event("192.0.2.30", "success",
                  deployment_id, test_id)
            for _ in range(8)
        ],

        "negative_distributed": [
            event(f"192.0.2.{i}", "failure",
                  deployment_id, test_id)
            for i in range(40, 46)
        ],

        "negative_mixed": [
            event("192.0.2.50", outcome,
                  deployment_id, test_id)
            for outcome in ["failure"] * 3 + ["success"] * 5
        ]
    }

    return scenarios, deployment_id, test_id


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    scenarios, deployment_id, test_id = generate_scenarios()

    all_events = []

    for name, events in scenarios.items():
        path = OUTPUT_DIR / f"{name}.ndjson"

        save_events(events, path)
        all_events.extend(events)

        print(f"[OK] {name}: {len(events)} events")

    save_events(all_events, OUTPUT_DIR / "all_events.ndjson")

    print(f"\nTotal events: {len(all_events)}")
    print(f"Deployment ID: {deployment_id}")
    print(f"Test Run ID: {test_id}")


if __name__ == "__main__":
    main()
