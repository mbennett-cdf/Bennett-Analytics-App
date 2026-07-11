import json
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent

# .env in this project is stored as JSON (holds secrets), settings.Flows.json holds
# the non-secret config. Merge them, with .env taking precedence.
env = json.loads((ROOT / ".env").read_text())
settings = json.loads((ROOT / "settings.Flows.json").read_text())
cfg = {**settings, **env}

client_id = cfg.get("client_id")
client_secret = cfg.get("client_secret")

print("client_id loaded:", bool(client_id))
print("client_secret loaded:", bool(client_secret))

if not client_id or not client_secret:
    raise SystemExit("Missing client_id/client_secret in .env")

token_resp = requests.post(
    cfg["token_url"],
    data={
        "grant_type": "client_credentials",
        "client_id": client_id,
        "client_secret": client_secret,
        "scope": cfg["scopes"],
    },
)

print("token status:", token_resp.status_code)
if token_resp.status_code != 200:
    body = token_resp.json()
    print("error:", body.get("error"))
    print("error_description:", (body.get("error_description") or "").splitlines()[0])
    raise SystemExit(1)

access_token = token_resp.json()["access_token"]
print("token acquired: True")

inspect = requests.get(
    f"{cfg['base_url']}/api/v1/token/inspect",
    headers={"Authorization": f"Bearer {access_token}"},
)
print("cdf inspect status:", inspect.status_code)
if inspect.status_code == 200:
    data = inspect.json()
    print("projects:", [p.get("projectUrlName") for p in data.get("projects", [])])
else:
    print("cdf error:", inspect.text[:200])
