mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = { names = ["ap-south-1a", "ap-south-1b"] }
  }
}

variables {
  expected_account_id        = "123456789012"
  enable_storage_and_iam     = true
  enable_rds                 = true
  enable_application_secrets = true
  enable_nat_gateway         = true
  enable_compute             = true
  backend_ami_id             = "ami-0123456789abcdef0"
  release_version            = "1111111111111111111111111111111111111111"
  backend_sha256             = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  origin_verification        = "mock-only-origin-value-do-not-deploy"
}

run "compute_only" {
  command = plan
  assert {
    condition = (
      aws_launch_template.backend[0].metadata_options[0].http_tokens == "required" &&
      !aws_launch_template.backend[0].network_interfaces[0].associate_public_ip_address &&
      aws_autoscaling_group.backend[0].min_size == 1 &&
      aws_autoscaling_group.backend[0].desired_capacity == 1 &&
      aws_autoscaling_group.backend[0].max_size == 2 &&
      aws_lb_target_group.api[0].health_check[0].path == "/health"
    )
    error_message = "Compute should launch in private subnets with IMDSv2, development capacity and liveness checks."
  }
}

run "order_processing_staged" {
  command = plan
  variables {
    enable_order_processing    = true
    lambda_sha256_base64       = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
    lambda_artifact_version_id = "mock-artifact-version"
  }
  assert {
    condition = (
      aws_sqs_queue.orders[0].visibility_timeout_seconds >= 6 * aws_lambda_function.orders[0].timeout + 1 &&
      aws_sqs_queue.orders[0].sqs_managed_sse_enabled &&
      !aws_lambda_event_source_mapping.orders[0].enabled &&
      contains(aws_lambda_event_source_mapping.orders[0].function_response_types, "ReportBatchItemFailures")
    )
    error_message = "SQS must be encrypted, visibility must account for Lambda timeout, and the mapping must start disabled."
  }
}

run "https_distribution" {
  command = plan

  override_resource {
    target          = aws_cloudfront_origin_access_control.storage[0]
    override_during = plan
    values          = { id = "MOCKOAC" }
  }

  override_resource {
    target          = aws_s3_bucket.private
    override_during = plan
    values          = { bucket_regional_domain_name = "mock.s3.ap-south-1.amazonaws.com" }
  }
  variables {
    enable_cloudfront   = true
    alb_origin_domain   = "origin.example.test"
    alb_certificate_arn = "arn:aws:acm:ap-south-1:123456789012:certificate/00000000-0000-0000-0000-000000000001"
  }
  assert {
    condition = (
      aws_lb_listener.origin[0].protocol == "HTTPS" &&
      alltrue([for origin in aws_cloudfront_distribution.web[0].origin : origin.origin_id == "api"
        ? origin.custom_origin_config[0].origin_protocol_policy == "https-only"
      : origin.origin_access_control_id != ""]) &&
      alltrue([for behavior in aws_cloudfront_distribution.web[0].ordered_cache_behavior :
      behavior.target_origin_id != "api" || behavior.cache_policy_id == local.caching_disabled])
    )
    error_message = "Expected HTTPS origin traffic, S3 origin access control and uncached dynamic APIs."
  }
}

run "http_origin_requires_approval" {
  command = plan
  variables {
    enable_cloudfront = true
  }
  expect_failures = [terraform_data.deployment_requirements]
}
