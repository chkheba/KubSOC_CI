
import os
import sys
import json
from pathlib import Path

import requests
from dotenv import load_dotenv


SECURITY_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = SECURITY_DIR.parent

load_dotenv(SECURITY_DIR / "elastic" / ".env")

RULE_PATH = Path(__file__).with_name("brute-force.ndjson")


def main():
    try:
        base = os.environ["KIBANA_URL"].rstrip("/")
        api_key = os.environ["RULES_API_KEY"]
        ca_path = PROJECT_DIR / os.environ["SIEM_CA"]

        headers = {
            "Authorization": f"ApiKey {api_key}",
            "kbn-xsrf": "true"
        }

        # 1. Identifier la règle dans le fichier NDJSON
        rules = []

        for line in RULE_PATH.read_text(encoding="utf-8").splitlines():
            if line.strip():
                item = json.loads(line)

                if "rule_id" in item and "type" in item:
                    rules.append(item)

        if len(rules) != 1:
            raise RuntimeError("Expected exactly one rule")

        rule_id = rules[0]["rule_id"]

        print(f"[INFO] Rule ID: {rule_id}")

        # 2. Importer la règle
        with RULE_PATH.open("rb") as f:
            response = requests.post(
                base + "/api/detection_engine/rules/_import",
                params={"overwrite": "true"},
                files={
                    "file": (
                        RULE_PATH.name,
                        f,
                        "application/x-ndjson"
                    )
                },
                headers=headers,
                verify=str(ca_path),
                timeout=30
            )

        response.raise_for_status()
        result = response.json()

        # 3. Vérifier le résultat de l'import
        if (
            result.get("success") is not True
            or result.get("errors")
            or result.get("exceptions_errors")
            or result.get("action_connectors_errors")
            or result.get("rules_count") != 1
            or result.get("success_count") != 1
        ):
            raise RuntimeError(f"Import failed: {result}")

        print("[OK] Rule imported successfully")

        # 4. Récupérer la règle importée
        response = requests.get(
            base + "/api/detection_engine/rules",
            params={"rule_id": rule_id},
            headers=headers,
            verify=str(ca_path),
            timeout=30
        )

        response.raise_for_status()
        rule = response.json()

        # 5. Vérifier l'identifiant et l'activation
        if rule.get("rule_id") != rule_id:
            raise RuntimeError("Rule ID mismatch")

        if rule.get("enabled") is not True:
            raise RuntimeError("Rule is not enabled")

        print(f"[OK] Rule name: {rule['name']}")
        print(f"[OK] Stable rule ID: {rule['rule_id']}")
        print(f"[OK] Internal ID: {rule['id']}")
        print("[OK] Rule is enabled")
        print("[SUCCESS] Detection rule deployment validated")

        return 0

    except (
        requests.RequestException,
        OSError,
        KeyError,
        ValueError,
        RuntimeError
    ) as error:
        print(f"[ERROR] {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
