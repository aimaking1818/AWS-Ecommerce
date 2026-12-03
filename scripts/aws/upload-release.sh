#!/usr/bin/env bash
set -euo pipefail
export AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1
if [[ "${CLOUDCOMMERCE_USE_DEFAULT_AWS_CHAIN:-false}" == true ]]; then
  unset AWS_PROFILE
else
  export AWS_PROFILE="${AWS_PROFILE:-cloudcommerce}"
fi
account=${1:?Expected AWS account ID}
bucket=${2:?Terraform artifacts bucket name}
release=${3:?Git release SHA}
directory=${4:?Release directory}
[[ "$account" =~ ^[0-9]{12}$ && "$release" =~ ^[0-9a-f]{40}$ ]]
grep -qx "release_version=$release" "$directory/release.txt"
[[ $(aws sts get-caller-identity --query Account --output text) == "$account" ]]
for artifact in backend.tar.gz orders.zip; do
  checksum=$(openssl dgst -sha256 -binary "$directory/$artifact" | openssl base64 -A)
  key="releases/$release/$artifact"
  # The conditional write prevents silently changing a published release.
  if version=$(aws s3api put-object --bucket "$bucket" --key "$key" \
    --body "$directory/$artifact" --checksum-sha256 "$checksum" --if-none-match '*' \
    --expected-bucket-owner "$account" --query VersionId --output text); then
    printf '%s %s\n' "$artifact" "$version"
    continue
  fi
  # Permit retry after an interrupted upload only if the previously stored object matches.
  read -r previous version < <(aws s3api head-object --bucket "$bucket" --key "$key" --checksum-mode ENABLED \
    --expected-bucket-owner "$account" --query '[ChecksumSHA256,VersionId]' --output text)
  [[ "$previous" == "$checksum" && "$version" != None ]] || exit 1
  printf '%s %s\n' "$artifact" "$version"
done
