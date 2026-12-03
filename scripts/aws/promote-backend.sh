#!/usr/bin/env bash
set -euo pipefail
account=${1:?Expected AWS account}
group=${2:?Approved ASG name}
target=${3:?Approved ALB target group ARN}
release=${4:?Release SHA}
digest=${5:?Image SHA-256}
smoke_document=${6:?Approved SSM smoke document name}
[[ "$account" =~ ^[0-9]{12}$ && "$release" =~ ^[0-9a-f]{40}$ && "$digest" =~ ^[0-9a-f]{64}$ ]]
export AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1
[[ "$(aws sts get-caller-identity --query Account --output text)" == "$account" ]]
[[ "$target" == "arn:aws:elasticloadbalancing:ap-south-1:$account:targetgroup/"* ]]
read -r template previous < <(aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names "$group" \
  --query 'AutoScalingGroups[0].LaunchTemplate.[LaunchTemplateId,Version]' --output text)
[[ "$template" =~ ^lt-[0-9a-f]+$ && "$previous" =~ ^[0-9]+$ ]]
# Start from Terraform's latest infrastructure version, preserving every setting except release inputs.
current_userdata=$(aws ec2 describe-launch-template-versions --launch-template-id "$template" \
  --versions '$Default' --query 'LaunchTemplateVersions[0].LaunchTemplateData.UserData' --output text)
template_data=$(python3 - "$release" "$digest" "$current_userdata" <<'PY'
import base64
import json
import re
import sys

release, digest, encoded = sys.argv[1:]
data = base64.b64decode(encoded, validate=True).decode()
data, count = re.subn(r"(?<=/releases/)[0-9a-f]{40}(?=/backend.tar.gz)", release, data)
if count != 1:
    raise SystemExit("Unexpected release path in launch template")
data, count = re.subn(r"(?<=cloudcommerce-backend:)[0-9a-f]{40}", release, data)
if count != 1:
    raise SystemExit("Unexpected image reference in launch template")
data, count = re.subn(r"(?<=echo ')[0-9a-f]{64}(?=  backend.tar.gz')", digest, data)
if count != 1:
    raise SystemExit("Unexpected checksum in launch template")
print(json.dumps({"UserData": base64.b64encode(data.encode()).decode()}))
PY
)
version=$(aws ec2 create-launch-template-version --launch-template-id "$template" --source-version '$Default' \
  --version-description "Application $release" --launch-template-data "$template_data" \
  --query 'LaunchTemplateVersion.VersionNumber' --output text)
printf 'Previous launch template version: %s. Proposed release version: %s.\n' "$previous" "$version"
refresh=$(aws autoscaling start-instance-refresh --auto-scaling-group-name "$group" \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":200,"InstanceWarmup":180,"SkipMatching":true,"AutoRollback":true}' \
  --desired-configuration "LaunchTemplate={LaunchTemplateId=$template,Version=$version}" \
  --query InstanceRefreshId --output text)

for attempt in {1..75}; do
  status=$(aws autoscaling describe-instance-refreshes --auto-scaling-group-name "$group" \
    --instance-refresh-ids "$refresh" --query 'InstanceRefreshes[0].Status' --output text)
  case "$status" in
    Successful) break ;;
    Failed|Cancelled|RollbackFailed|RollbackSuccessful) echo "Refresh $refresh ended: $status" >&2; exit 1 ;;
  esac
  sleep 20
done
[[ "$status" == Successful ]]

read -ra instances <<< "$(aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names "$group" \
  --query 'AutoScalingGroups[0].Instances[?LifecycleState==`InService`].InstanceId' --output text)"
(( ${#instances[@]} > 0 ))
for instance in "${instances[@]}"; do
  [[ "$instance" =~ ^i-[0-9a-f]+$ ]]
  aws elbv2 wait target-in-service --target-group-arn "$target" --targets "Id=$instance"
done
command_id=$(aws ssm send-command --instance-ids "${instances[@]}" --document-name "$smoke_document" \
  --query Command.CommandId --output text)
for instance in "${instances[@]}"; do
  aws ssm wait command-executed --command-id "$command_id" --instance-id "$instance"
done
echo "Verified $release on ${#instances[@]} backend instance(s)."
