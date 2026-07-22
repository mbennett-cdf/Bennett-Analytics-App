#!/usr/bin/env python3
"""Upload a file to CDF and link it to a CogniteAsset for Asset 360 testing.

The Bennett Analytics app discovers documents by querying CogniteFile instances
whose `assets` property contains the selected asset (space + externalId). Files
are not linked to time series directly — link the file to the asset that owns
the time series instead.

Requires cognite-sdk and CDF credentials via environment variables:
  CDF_PROJECT, CDF_CLUSTER, CDF_CLIENT_ID, CDF_CLIENT_SECRET
  plus either CDF_TENANT_ID or CDF_TOKEN_URL
  (IDP_* / COGNITE_* aliases are also accepted).

Example:
  python scripts/link_file_to_asset.py \\
    --asset-space publicdatacdm \\
    --asset-external-id LOPRMI10TA243 \\
    --file ./sample.pdf
"""

from __future__ import annotations

import argparse
import mimetypes
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from cognite.client import CogniteClient
from cognite.client.data_classes.data_modeling.cdm.v1 import CogniteFileApply
from cognite.client.data_classes.data_modeling.ids import NodeId, ViewId
from cognite.client.data_classes.data_modeling import filters as f


def env_required(*names: str) -> str:
    for name in names:
        value = os.environ.get(name)
        if value:
            return value.strip()
    raise SystemExit(f"Missing environment variable. Set one of: {', '.join(names)}")


def tenant_id_from_token_url(token_url: str) -> str | None:
    match = re.search(r"/([^/]+)/oauth2/", token_url)
    return match.group(1) if match else None


def create_client() -> CogniteClient:
    project = env_required("CDF_PROJECT", "COGNITE_PROJECT")
    cluster = env_required("CDF_CLUSTER", "COGNITE_CLUSTER")
    client_id = env_required("CDF_CLIENT_ID", "IDP_CLIENT_ID", "COGNITE_CLIENT_ID")
    client_secret = env_required(
        "CDF_CLIENT_SECRET",
        "IDP_CLIENT_SECRET",
        "COGNITE_CLIENT_SECRET",
    )
    tenant_id = os.environ.get("CDF_TENANT_ID") or os.environ.get("AZURE_TENANT_ID")
    if tenant_id:
        tenant_id = tenant_id.strip()
    if not tenant_id:
        token_url = os.environ.get("CDF_TOKEN_URL") or os.environ.get("IDP_TOKEN_URL")
        if token_url:
            tenant_id = tenant_id_from_token_url(token_url.strip())
    if not tenant_id:
        raise SystemExit("Missing CDF_TENANT_ID or CDF_TOKEN_URL for authentication.")

    return CogniteClient.default_oauth_client_credentials(
        project=project,
        cdf_cluster=cluster,
        tenant_id=tenant_id,
        client_id=client_id,
        client_secret=client_secret,
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--asset-space", required=True, help="Instance space of the asset")
    parser.add_argument("--asset-external-id", required=True, help="External ID of the asset")
    parser.add_argument("--file", type=Path, help="Local file to upload")
    parser.add_argument(
        "--file-space",
        help="Instance space for the file node (defaults to asset space)",
    )
    parser.add_argument(
        "--file-external-id",
        help="External ID for the file node (defaults to <asset-id>-<filename>)",
    )
    parser.add_argument(
        "--link-only",
        action="store_true",
        help="Only update metadata/link an existing file node; do not upload content",
    )
    parser.add_argument(
        "--check-auth",
        action="store_true",
        help="Verify CDF credentials and exit",
    )
    return parser.parse_args()


def guess_mime_type(path: Path) -> str:
    mime_type, _ = mimetypes.guess_type(path.name)
    return mime_type or "application/octet-stream"


def verify_link(client: CogniteClient, asset_ref: NodeId, file_ref: NodeId) -> int:
    file_view = ViewId("cdf_cdm", "CogniteFile", "v1")
    result = client.data_modeling.instances.list(
        instance_type="node",
        sources=file_view,
        filter=f.And(
            f.HasData(views=[file_view]),
            f.ContainsAny(file_view.as_property_ref("assets"), values=[asset_ref]),
        ),
        limit=5,
    )
    print(f"Found {len(result)} file(s) linked to {asset_ref.space}/{asset_ref.external_id}")
    for item in result:
        marker = " <-- linked" if item.space == file_ref.space and item.external_id == file_ref.external_id else ""
        print(f"  - {item.space}/{item.external_id}{marker}")
    return len(result)


def main() -> int:
    args = parse_args()
    client = create_client()
    if args.check_auth:
        print(f"Authenticated to project {client.config.project}")
        return 0

    if args.file is None:
        raise SystemExit("--file is required unless --check-auth is used")

    file_path = args.file.expanduser().resolve()
    if not args.link_only and not file_path.is_file():
        print(f"File not found: {file_path}", file=sys.stderr)
        return 1

    asset_ref = NodeId(args.asset_space, args.asset_external_id)
    file_space = args.file_space or args.asset_space
    file_external_id = args.file_external_id or f"{args.asset_external_id}-{file_path.name}"
    file_ref = NodeId(file_space, file_external_id)
    mime_type = guess_mime_type(file_path)

    print(f"Linking file {file_ref.space}/{file_ref.external_id} -> asset {asset_ref.space}/{asset_ref.external_id}")

    client.data_modeling.instances.apply(
        CogniteFileApply(
            space=file_ref.space,
            external_id=file_ref.external_id,
            name=file_path.name,
            mime_type=mime_type,
            assets=[asset_ref],
        )
    )

    if not args.link_only:
        client.files.upload_content(
            str(file_path),
            instance_id=file_ref,
            mime_type=mime_type,
            overwrite=True,
        )
        client.data_modeling.instances.apply(
            CogniteFileApply(
                space=file_ref.space,
                external_id=file_ref.external_id,
                is_uploaded=True,
                uploaded_time=datetime.now(timezone.utc),
                assets=[asset_ref],
            )
        )
        print(f"Uploaded {file_path.name} ({mime_type})")

    count = verify_link(client, asset_ref, file_ref)
    if count == 0:
        print(
            "Warning: query found no linked files. Check that asset space/externalId "
            "match exactly what the app shows in the overview.",
            file=sys.stderr,
        )
        return 2

    print("Done. Open the asset in Asset 360 and check the Documents tab.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
