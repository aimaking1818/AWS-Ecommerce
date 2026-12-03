mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = { names = ["ap-south-1c", "ap-south-1a", "ap-south-1b"] }
  }
}

variables {
  expected_account_id = "123456789012"
}

run "network_only" {
  command = plan

  assert {
    condition     = aws_vpc.main.cidr_block == "10.0.0.0/16" && aws_vpc.main.enable_dns_hostnames && aws_vpc.main.enable_dns_support
    error_message = "Expected the DNS-enabled development VPC."
  }

  assert {
    condition = toset([for subnet in aws_subnet.tier : subnet.cidr_block]) == toset([
      "10.0.1.0/24", "10.0.2.0/24", "10.0.11.0/24", "10.0.12.0/24", "10.0.21.0/24", "10.0.22.0/24"
    ]) && alltrue([for subnet in aws_subnet.tier : !subnet.map_public_ip_on_launch]) && length(aws_route_table_association.tier) == 6
    error_message = "Expected six associated subnets with no automatically assigned public IPs."
  }

  assert {
    condition     = toset([for subnet in aws_subnet.tier : subnet.availability_zone]) == toset(["ap-south-1a", "ap-south-1b"])
    error_message = "Expected the first two of the discovered standard AZs."
  }

  assert {
    condition     = length(aws_nat_gateway.development) == 0 && length(aws_eip.nat) == 0 && length(aws_route.application_nat) == 0 && aws_vpc_endpoint.s3[0].vpc_endpoint_type == "Gateway"
    error_message = "Default networking must omit NAT and Elastic IP and include the S3 gateway endpoint."
  }

  assert {
    condition     = length(aws_vpc_security_group_ingress_rule.service) == 3 && alltrue([for rule in aws_vpc_security_group_ingress_rule.service : rule.cidr_ipv4 == null])
    error_message = "Ingress is restricted to the three specified security-group flows."
  }
}

run "optional_nat" {
  command = plan

  variables {
    enable_nat_gateway = true
  }

  assert {
    condition     = length(aws_nat_gateway.development) == 1 && length(aws_eip.nat) == 1 && toset(keys(aws_route.application_nat)) == toset(["app-1", "app-2"])
    error_message = "NAT must allocate one IPv4 address and create default routes only for the app subnets."
  }
}

run "database_storage_and_roles" {
  command = plan

  variables {
    enable_storage_and_iam     = true
    enable_application_secrets = true
    enable_rds                 = true
  }

  assert {
    condition = (
      aws_db_instance.postgres[0].engine_version == "17" &&
      !aws_db_instance.postgres[0].publicly_accessible &&
      aws_db_instance.postgres[0].storage_encrypted &&
      !aws_db_instance.postgres[0].multi_az &&
      aws_db_instance.postgres[0].manage_master_user_password &&
      aws_db_instance.postgres[0].deletion_protection &&
      !aws_db_instance.postgres[0].skip_final_snapshot
    )
    error_message = "RDS must be private, encrypted, single-AZ and use an AWS-managed master secret with deletion safeguards."
  }

  assert {
    condition = (
      toset(keys(aws_s3_bucket.private)) == toset(["frontend", "assets", "artifacts"]) &&
      alltrue([for bucket in aws_s3_bucket_public_access_block.private :
        bucket.block_public_acls && bucket.block_public_policy && bucket.ignore_public_acls && bucket.restrict_public_buckets
      ]) &&
      alltrue([for bucket in aws_s3_bucket.private : !bucket.force_destroy])
    )
    error_message = "Only the three private, deletion-safe bucket definitions are expected."
  }

  assert {
    condition = (
      toset(keys(aws_secretsmanager_secret.application)) == toset(["database", "jwt"]) &&
      toset(keys(aws_iam_role.runtime)) == toset(["ec2", "lambda"]) &&
      toset(keys(aws_iam_role_policy.application_secrets)) == toset(["ec2", "lambda"])
    )
    error_message = "The plan should contain two secret containers and narrowly scoped runtime roles."
  }
}
