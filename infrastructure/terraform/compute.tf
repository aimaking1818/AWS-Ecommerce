locals {
  http_origin = var.alb_certificate_arn == null
  origin_port = local.http_origin ? 80 : 443
  order_mode  = var.enable_order_processing ? "aws" : "disabled"
}

resource "terraform_data" "deployment_requirements" {
  input = "Batch 3 prerequisites"

  lifecycle {
    precondition {
      condition = !var.enable_compute || (
        var.enable_rds && var.enable_storage_and_iam && var.enable_application_secrets &&
        var.enable_nat_gateway && var.enable_s3_gateway_endpoint &&
        can(regex("^ami-[0-9a-f]+$", var.backend_ami_id)) &&
        can(regex("^[0-9a-f]{40}$", var.release_version)) &&
        can(regex("^[0-9a-f]{64}$", var.backend_sha256)) &&
        can(regex("^[A-Za-z0-9_-]{32,128}$", nonsensitive(var.origin_verification)))
      )
      error_message = "Compute requires Batch 2, NAT and S3 connectivity, an approved AL2023 AMI, immutable release, and origin verification value."
    }
    precondition {
      condition = !var.enable_order_processing || (
        var.enable_compute && var.lambda_artifact_version_id != null && can(regex("^[A-Za-z0-9+/]{43}=$", var.lambda_sha256_base64))
      )
      error_message = "Order processing requires compute and the base64 SHA-256 of the approved Lambda zip."
    }
    precondition {
      condition     = !var.enable_order_mapping || var.enable_order_processing
      error_message = "Enable the order-processing stage before enabling its event mapping."
    }
    precondition {
      condition     = !var.enable_checkout || (var.enable_order_processing && var.enable_order_mapping)
      error_message = "Enable checkout only after the order event source mapping has been verified."
    }
    precondition {
      condition     = !var.enable_cloudfront || (var.enable_compute && (local.http_origin ? var.allow_http_origin_lab : var.alb_origin_domain != null))
      error_message = "CloudFront needs compute and a certified ALB origin hostname, or explicit synthetic-lab HTTP approval."
    }
    precondition {
      condition     = (var.viewer_domain == null) == (var.viewer_certificate_arn == null)
      error_message = "Supply both viewer domain and us-east-1 certificate, or use the default CloudFront hostname."
    }
    precondition {
      condition     = var.asg_min <= var.asg_desired && var.asg_desired <= var.asg_max
      error_message = "ASG capacity must satisfy minimum <= desired <= maximum."
    }
  }
}

resource "aws_cloudwatch_log_group" "backend" {
  count             = var.enable_compute ? 1 : 0
  name              = "/cloudcommerce/${var.environment}/backend"
  retention_in_days = var.log_retention_days
}
