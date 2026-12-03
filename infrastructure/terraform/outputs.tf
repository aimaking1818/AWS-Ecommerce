output "expected_account_id" {
  value = var.expected_account_id
}

output "aws_region" {
  value = var.aws_region
}

output "vpc_id" {
  value = aws_vpc.main.id
}

output "availability_zones" {
  value = local.azs
}

output "public_subnet_ids" {
  value = { for key, subnet in aws_subnet.tier : key => subnet.id if local.subnets[key].tier == "public" }
}

output "private_application_subnet_ids" {
  value = { for key, subnet in aws_subnet.tier : key => subnet.id if local.subnets[key].tier == "app" }
}

output "private_database_subnet_ids" {
  value = { for key, subnet in aws_subnet.tier : key => subnet.id if local.subnets[key].tier == "db" }
}

output "internet_gateway_id" {
  value = aws_internet_gateway.main.id
}

output "nat_gateway_id" {
  value = one(aws_nat_gateway.development[*].id)
}

output "s3_gateway_endpoint_id" {
  value = one(aws_vpc_endpoint.s3[*].id)
}

output "security_group_ids" {
  value = { for key, group in aws_security_group.tier : key => group.id }
}

output "rds_endpoint" {
  description = "Database hostname for the pg client."
  value       = one(aws_db_instance.postgres[*].address)
}

output "rds_port" {
  value = one(aws_db_instance.postgres[*].port)
}

output "bucket_names" {
  value = { for purpose, bucket in aws_s3_bucket.private : purpose => bucket.bucket }
}

output "iam_role_arns" {
  value = { for purpose, role in aws_iam_role.runtime : purpose => role.arn }
}

output "ec2_instance_profile_name" {
  value = one(aws_iam_instance_profile.application[*].name)
}

output "application_secret_arns" {
  value = { for purpose, secret in aws_secretsmanager_secret.application : purpose => secret.arn }
}

output "rds_master_secret_arn" {
  description = "Metadata for the controlled bootstrap role. Runtime roles cannot read it."
  value       = try(aws_db_instance.postgres[0].master_user_secret[0].secret_arn, null)
}

output "backend_release" {
  value = var.enable_compute ? var.release_version : null
}

output "api_alb_dns_name" {
  value = try(aws_lb.api[0].dns_name, null)
}

output "api_target_group_arn" {
  value = try(aws_lb_target_group.api[0].arn, null)
}

output "backend_asg_name" {
  value = try(aws_autoscaling_group.backend[0].name, null)
}

output "order_queue_url" {
  value = try(aws_sqs_queue.orders[0].url, null)
}

output "order_dlq_url" {
  value = try(aws_sqs_queue.orders_dlq[0].url, null)
}

output "order_function_name" {
  value = try(aws_lambda_function.orders[0].function_name, null)
}

output "order_topic_arn" {
  value = try(aws_sns_topic.orders[0].arn, null)
}

output "cloudfront_distribution_id" {
  value = try(aws_cloudfront_distribution.web[0].id, null)
}

output "cloudfront_domain_name" {
  value = try(aws_cloudfront_distribution.web[0].domain_name, null)
}

output "infrastructure_dashboard_name" {
  value = try(aws_cloudwatch_dashboard.infrastructure[0].dashboard_name, null)
}

output "infrastructure_alert_topic_arn" {
  value = try(aws_sns_topic.infrastructure[0].arn, null)
}
