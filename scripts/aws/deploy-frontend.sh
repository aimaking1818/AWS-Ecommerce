#!/usr/bin/env bash
set -euo pipefail
export AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1
if [[ "${CLOUDCOMMERCE_USE_DEFAULT_AWS_CHAIN:-false}" == true ]]; then
  unset AWS_PROFILE
else
  export AWS_PROFILE="${AWS_PROFILE:-cloudcommerce}"
fi
account=${1:?Expected AWS account ID}
frontend=${2:?Frontend bucket}
assets=${3:?Product assets bucket}
artifact=${4:?Built frontend archive}
[[ "$account" =~ ^[0-9]{12}$ ]]
[[ $(aws sts get-caller-identity --query Account --output text) == "$account" ]]
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
tar -xzf "$artifact" -C "$stage"
test -s "$stage/index.html"
# Keep older hashed bundles through the rollback window.
upload() {
  local bucket=$1 key=$2 policy=$3 type
  case "$key" in
    *.js) type=application/javascript ;;
    *.css) type=text/css ;;
    *.webp) type=image/webp ;;
    *.html) type=text/html ;;
    *) type=$(file --brief --mime-type "$stage/$key") ;;
  esac
  aws s3api put-object --bucket "$bucket" --key "$key" --body "$stage/$key" \
    --expected-bucket-owner "$account" --content-type "$type" --cache-control "$policy" >/dev/null
}
while IFS= read -r -d '' path; do
  upload "$frontend" "${path#"$stage/"}" 'public,max-age=31536000,immutable'
done < <(find "$stage/assets" -type f -print0)
while IFS= read -r -d '' path; do
  upload "$assets" "${path#"$stage/"}" 'public,max-age=3600'
done < <(find "$stage/images" -type f -print0)
upload "$frontend" index.html 'public,max-age=0,must-revalidate'
