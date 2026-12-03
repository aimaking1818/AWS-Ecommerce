variable "github_repository" {
  description = "Approved owner/repository. Null leaves deployment IAM disabled."
  type        = string
  default     = null
  validation {
    condition     = var.github_repository == null || can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repository))
    error_message = "Supply an exact GitHub owner/repository."
  }
}

variable "existing_github_oidc_provider_arn" {
  type    = string
  default = null
}

resource "aws_iam_openid_connect_provider" "github" {
  count          = var.github_repository != null && var.existing_github_oidc_provider_arn == null ? 1 : 0
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_iam_role" "github_deploy" {
  count = var.github_repository == null ? 0 : 1
  name  = "${local.prefix}-github-deploy"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = coalesce(var.existing_github_oidc_provider_arn, try(aws_iam_openid_connect_provider.github[0].arn, null)) }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = { StringEquals = {
        "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
        "token.actions.githubusercontent.com:sub" = "repo:${var.github_repository}:environment:cloudcommerce-deploy"
      } }
    }]
  })
  lifecycle {
    precondition {
      condition     = var.enable_storage_and_iam
      error_message = "GitHub deployment requires the Batch 2 buckets."
    }
  }
}

resource "aws_ssm_document" "deployment_smoke" {
  count           = var.github_repository != null && var.enable_compute ? 1 : 0
  name            = "${local.prefix}-deployment-smoke"
  document_type   = "Command"
  document_format = "JSON"
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "Read-only CloudCommerce post-deployment probes"
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "verifyApi"
      inputs = {
        timeoutSeconds = "30"
        runCommand = [
          "set -eu",
          "curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3000/health",
          "curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3000/ready",
          "curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3000/api/products"
        ]
      }
    }]
  })
}

resource "aws_iam_role_policy" "github_deploy" {
  count = var.github_repository != null && var.enable_storage_and_iam ? 1 : 0
  role  = aws_iam_role.github_deploy[0].id
  name  = "cloudcommerce-application-release"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat([
      { Effect = "Allow", Action = ["s3:PutObject", "s3:GetObject", "s3:GetObjectVersion"], Resource = [
        "${aws_s3_bucket.private["artifacts"].arn}/releases/*",
        "${aws_s3_bucket.private["frontend"].arn}/index.html",
        "${aws_s3_bucket.private["frontend"].arn}/assets/*",
        "${aws_s3_bucket.private["assets"].arn}/images/*"
      ] }
      ], var.enable_cloudfront ? [{
        Effect   = "Allow", Action = ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation", "cloudfront:GetDistribution"],
        Resource = [aws_cloudfront_distribution.web[0].arn]
        }] : [], var.enable_order_processing ? [{
        Effect   = "Allow", Action = ["lambda:GetFunctionConfiguration", "lambda:UpdateFunctionCode"],
        Resource = [aws_lambda_function.orders[0].arn]
        }] : [], [for statement in [
        { Effect = "Allow", Action = ["ec2:CreateLaunchTemplateVersion"], Resource = [try(aws_launch_template.backend[0].arn, "")] },
        { Effect = "Allow", Action = ["autoscaling:StartInstanceRefresh", "autoscaling:CancelInstanceRefresh"], Resource = [try(aws_autoscaling_group.backend[0].arn, "")] },
        { Effect = "Allow", Action = ["ec2:DescribeLaunchTemplateVersions", "autoscaling:DescribeAutoScalingGroups", "autoscaling:DescribeInstanceRefreshes", "elasticloadbalancing:DescribeTargetHealth", "ssm:GetCommandInvocation"], Resource = ["*"] },
        { Effect = "Allow", Action = ["ssm:SendCommand"], Resource = [try(aws_ssm_document.deployment_smoke[0].arn, "")] },
        { Effect = "Allow", Action = ["ssm:SendCommand"], Resource = ["arn:aws:ec2:${var.aws_region}:${var.expected_account_id}:instance/*"],
        Condition = { StringEquals = { "ssm:resourceTag/Name" = "${local.prefix}-backend" } } }
    ] : statement if var.enable_compute])
  })
}

output "github_deploy_role_arn" {
  value = try(aws_iam_role.github_deploy[0].arn, null)
}

output "deployment_smoke_document_name" {
  value = try(aws_ssm_document.deployment_smoke[0].name, null)
}
