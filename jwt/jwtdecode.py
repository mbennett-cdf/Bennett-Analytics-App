import os
import json
from pathlib import Path
import requests


def fetch_jwt(config):
    """Hits the token URL to request a fresh JWT token via client credentials grant"""

    # Extract client credentials from environment variables
    client_id = os.getenv("client_id")
    client_secret = os.getenv("client_secret")

    if not client_id or not client_secret:
        raise ValueError(
            "Missing 'client_id' or 'client_secret' in environment variables."
        )

    # Prepare the payload for an OAuth2 Client Credentials Grant
    payload = {
        "grant_type": "client_credentials",
        "client_id": client_id,
        "client_secret": client_secret,
        # Scopes usually need to be a space-separated string for raw HTTP requests
        "scope": (
            " ".join(config["scopes"])
            if isinstance(config["scopes"], list)
            else config["scopes"]
        ),
    }

    headers = {"Content-Type": "application/x-www-form-urlencoded"}

    print(f"Requesting token from: {config['token_url']}...")

    # Make the POST request to the identity provider
    response = requests.post(config["token_url"], data=payload, headers=headers)

    # Raise an exception if the HTTP request failed (4xx or 5xx)
    response.raise_for_status()

    # Parse the JSON response
    token_data = response.json()

    # OAuth2 standard returns the JWT inside 'access_token'
    return token_data.get("access_token")


if __name__ == "__main__":
    try:
        config_settings = load_system_settings()
        jwt_token = fetch_jwt(config_settings)

        print("\n--- JWT Token Retrieved Successfully ---")
        print(jwt_token)
        print("---------------------------------------")

    except Exception as e:
        print(f"\nError retrieving token: {e}")
