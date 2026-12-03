mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = { names = ["ap-south-1a", "ap-south-1b"] }
  }
}

variables {
  expected_account_id = "123456789012"
}

run "optional_controls_off" {
  command = plan
  assert {
    condition     = length(aws_cloudwatch_dashboard.infrastructure) == 0 && length(aws_budgets_budget.lab) == 0 && length(aws_iam_role.github_deploy) == 0
    error_message = "Monitoring, budgets and GitHub access must require opt-in."
  }
}

run "alerts_and_deployment_trust" {
  command = plan
  variables {
    enable_monitoring                 = true
    enable_rds                        = true
    enable_storage_and_iam            = true
    github_repository                 = "example/cloudcommerce"
    existing_github_oidc_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
    monitoring_thresholds             = { rds-connections = 30 }
  }
  assert {
    condition     = aws_cloudwatch_metric_alarm.infrastructure["rds-connections"].threshold == 30 && length(aws_sns_topic_subscription.infrastructure) == 0
    error_message = "Use configured thresholds and do not subscribe an unapproved address."
  }
  assert {
    condition     = jsondecode(aws_iam_role.github_deploy[0].assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"] == "repo:example/cloudcommerce:environment:cloudcommerce-deploy"
    error_message = "OIDC trust must be specific to the approved repository and protected environment."
  }
}

run "full_monitoring" {
  command = plan
  variables {
    enable_monitoring                 = true
    enable_host_agent                 = true
    enable_rds                        = true
    enable_storage_and_iam            = true
    enable_application_secrets        = true
    enable_nat_gateway                = true
    enable_compute                    = true
    enable_order_processing           = true
    backend_ami_id                    = "ami-0123456789abcdef0"
    release_version                   = "1111111111111111111111111111111111111111"
    backend_sha256                    = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    origin_verification               = "mock-only-origin-value-do-not-deploy"
    lambda_sha256_base64              = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
    lambda_artifact_version_id        = "mock-version"
    github_repository                 = "example/cloudcommerce"
    existing_github_oidc_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
    monthly_budget_usd                = 50
    budget_email                      = "budget@example.test"
  }
  assert {
    condition = (
      aws_cloudwatch_metric_alarm.infrastructure["alb-healthy"].treat_missing_data == "breaching" &&
      aws_cloudwatch_metric_alarm.infrastructure["sqs-dlq"].threshold == 1 &&
      length(aws_cloudwatch_log_group.ec2) == 1 &&
      length(aws_ssm_document.deployment_smoke) == 1 &&
      length(aws_budgets_budget.lab[0].notification) == 4
    )
    error_message = "Monitoring needs useful absence and DLQ alarms, host logs and approved budget notification thresholds."
  }
}
