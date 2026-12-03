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
