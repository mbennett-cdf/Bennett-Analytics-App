import requests
import time
import json
import urllib3

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)


# 1. Configuration variables
TENANT_ID = "8b08fbcb-274a-4a76-be0a-0181315139b5"
# Standard public client ID used for user login flows
PUBLIC_CLIENT_ID = "1b730954-1685-4b74-9117-5605f3164b6d"
CDF_CLUSTER = "greenfield"
CDF_PROJECT = "bennett-cdf"

# 2. Start Device Code Flow
device_code_url = f"https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/"
device_data = {
    "client_id": PUBLIC_CLIENT_ID,
    "scope": f"https://{CDF_CLUSTER}.cognitedata.com/user_impersonation",
}

print("Initiating user login flow...")
device_response = requests.post(device_code_url, data=device_data)
device_response.raise_for_status()
device_json = device_response.json()

# This will print instructions to your terminal screen
print("\n------------------------------------------------------------")
print(device_json["message"])
print("------------------------------------------------------------\n")

# 3. Poll Azure until you finish logging into the browser
token_url = f"https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/token"
token_data = {
    "grant_type": "urn:ietf:params:oauth:grant-type:device_code",
    "device_code": device_json["device_code"],
    "client_id": PUBLIC_CLIENT_ID,
}

print("Waiting for you to log in via the browser link above...")
while True:
    token_response = requests.post(token_url, data=token_data)
    token_json = token_response.json()

    if "access_token" in token_json:
        access_token = token_json["access_token"]
        print("✅ Logged in successfully! Token acquired.")
        break

    elif token_json.get("error") == "authorization_pending":
        time.sleep(3)  # Wait 3 seconds before checking again
    else:
        print(f"❌ Login failed: {token_json.get('error_description')}")
        token_response.raise_for_status()

# 4. Pull Assets using your personal user token
cdf_url = f"https://{CDF_CLUSTER}.cognitedata.com/api/v1/projects/{CDF_PROJECT}/assets?limit=3"
cdf_headers = {
    "Authorization": f"Bearer {access_token}",
    "content-type": "application/json",
}

print(f"\nTesting asset retrieval from {CDF_PROJECT} as user...")
cdf_response = requests.get(cdf_url, headers=cdf_headers)
cdf_response.raise_for_status()

print("\n🎉 Connection verified! Assets payload:")
print(json.dumps(cdf_response.json(), indent=2))


requests.post(url, data=data, proxies={"https": "http://127.0.0.1:8888"}, verify=False)
