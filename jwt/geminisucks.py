from cognite.client import CogniteClient
from cognite.client.config import ClientConfig
from azure.identity import InteractiveBrowserCredential

# 1. This uses your personal browser session to authenticate
azure_credential = InteractiveBrowserCredential(
    tenant_id="8b08fbcb-274a-4a76-be0a-0181315139b5"
)


def get_token():
    # Automatically gets a fresh token whenever the SDK needs to talk to CDF
    token = azure_credential.get_token("https://greenfield.cognitedata.com/.default")
    return token.token


# 2. Configure the Cognite Client using the token function directly
config = ClientConfig(
    client_name="my-test-script",
    project="bennett-cdf",
    base_url="https://greenfield.cognitedata.com",
    credentials=get_token,  # Passing the function directly bypasses the import issue
)

client = CogniteClient(config)

# 3. Pull your data!
print("Fetching assets directly using your user identity...")
assets = client.assets.list(limit=3)
print(assets)
