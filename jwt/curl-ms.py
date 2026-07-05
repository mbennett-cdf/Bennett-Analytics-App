import subprocess
import json

# 1. Configuration variables
TENANT_ID = "8b08fbcb-274a-4a76-be0a-0181315139b5"
client_id = "2f35fd06-1681-4496-bded-6fd9870fd1f9"
project = "bennett-cdf"
client_secret = "xml8Q~.RweliwoVZEvP0OEZxiLr31LMobTR.pbi9"
scope = f"https://{project}.cognitedata.com/.default"
CDF_CLUSTER = "greenfield"
CDF_PROJECT = "bennett-cdf"

print("Step 1: Fetching access token via native curl...")

# Constructing a direct bash curl command for Azure
token_cmd = [
    "curl",
    "-X",
    "POST",
    "-k",
    "-s",
    f"https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/token",
    "-d",
    f"grant_type=client_credentials",
    "-d",
    f"client_id={client_id}",
    "-d",
    f"client_secret={client_secret}",
    "-d",
    f"scope=https://greenfield.cognitedata.com/.default",
]

token_result = subprocess.run(token_cmd, capture_output=True, text=True)
token_data = json.loads(token_result.stdout)

if "access_token" not in token_data:
    print("\n⚠️ AZURE BLOCKED THE NATIVE CURL:")
    print(token_result.stdout)
    exit(1)

access_token = token_data["access_token"]
print("✅ Token successfully fetched via curl!")

print(f"\nStep 2: Testing asset retrieval from {CDF_PROJECT} via native curl...")

# Constructing a direct bash curl command for CDF
cdf_url = f"https://{CDF_CLUSTER}.cognitedata.com/api/v1/projects/{CDF_PROJECT}/assets?limit=3"
cdf_cmd = [
    "curl",
    "-X",
    "GET",
    "-k",
    "-s",
    cdf_url,
    "-H",
    f"Authorization: Bearer {access_token}",
    "-H",
    "Content-Type: application/json",
]

cdf_result = subprocess.run(cdf_cmd, capture_output=True, text=True)

try:
    cdf_data = json.loads(cdf_result.stdout)
    print("\n🎉 RESPONSE RECEIVED:")
    print(json.dumps(cdf_data, indent=2))
except Exception:
    print("\n❌ Raw output from server could not be parsed as JSON:")
    print(cdf_result.stdout)
