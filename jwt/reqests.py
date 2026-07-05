from client_auth import get_client
import requests

client = get_client()
token_url = "https://login.microsoftonline.com/8b08fbcb-274a-4a76-be0a-0181315139b5/oauth2/v2.0/token"
project = "greenfield"
tenant = "8b08fbcb-274a-4a76-be0a-0181315139b5"
CDF_CLUSTER = "greenfield"
CDF_PROJECT = "bennett-cdf"

token_url = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"
token_data = {
    "grant_type": "client_credentials",
    "client_id": "2f35fd06-1681-4496-bded-6fd9870fd1f9",
    "client_secret": "xml8Q~.RweliwoVZEvP0OEZxiLr31LMobTR.pbi9",
    "scope": f"https://{project}.cognitedata.com/.default",
}

print("Fetching access token from Azure...")
token_response = requests.post(token_url, data=token_data)

# --- SAFETY PRINT BLOCK ---
if token_response.status_code != 200:
    print("\n⚠️ AZURE ERROR DETAILS:")
    print(token_response.text)
    print("-----------------------\n")
# --------------------------

token_response.raise_for_status()
access_token = token_response.json().get("access_token")
print("✅ Token successfully fetched!")

# 3. Use the token to make a quick request to CDF
cdf_url = f"https://{CDF_CLUSTER}.cognitedata.com/api/v1/projects/{CDF_PROJECT}"
cdf_headers = {
    "Authorization": f"Bearer {access_token}",
    "content-type": "application/json",
}


print(f"https://jwt.ms/#access_token={access_token}")


print(f"Connecting to CDF project: {CDF_PROJECT}...")
cdf_response = requests.get(cdf_url, headers=cdf_headers)

if cdf_response.status_code != 200:
    print("\n⚠️ CDF ERROR DETAILS:")
    print(cdf_response.text)
    print("---------------------\n")

cdf_response.raise_for_status()


print(f"https://jwt.ms/#access_token={access_token}")


print("\n🎉 Successfully connected! Project Info:")
print(cdf_response.json())
