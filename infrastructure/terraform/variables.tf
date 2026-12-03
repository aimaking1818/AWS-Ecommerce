variable "expected_account_id" {
  type        = string
  description = "Explicit AWS account ID verified with STS before planning."
  validation {
    condition     = can(regex("^[0-9]{12}$", var.expected_account_id))
    error_message = "Supply the 12-digit intended AWS account ID."
  }
}

variable "aws_region" {
  type    = string
  default = "ap-south-1"
  validation {
    condition     = var.aws_region == "ap-south-1"
    error_message = "This CloudCommerce deployment targets Mumbai (ap-south-1)."
  }
}

variable "aws_profile" {
  type    = string
  default = "cloudcommerce"
}

variable "project" {
  type    = string
  default = "cloudcommerce"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,15}[a-z0-9]$", var.project))
    error_message = "Use a lowercase AWS-friendly project name of 3–17 characters."
  }
}

variable "environment" {
  type    = string
  default = "dev"
  validation {
    condition     = can(regex("^[a-z][a-z0-9]{0,7}$", var.environment))
    error_message = "Use an environment name of 1–8 lowercase letters or digits, starting with a letter."
  }
}

variable "vpc_cidr" {
  type    = string
  default = "10.0.0.0/16"
  validation {
    condition     = can(cidrsubnet(var.vpc_cidr, 8, 22)) && endswith(var.vpc_cidr, "/16") && can(cidrnetmask(var.vpc_cidr))
    error_message = "Provide an IPv4 /16 to derive the six /24 subnets."
  }
}

variable "enable_nat_gateway" {
  type    = bool
  default = false
}

variable "enable_s3_gateway_endpoint" {
  type    = bool
  default = true
}

variable "enable_storage_and_iam" {
  type    = bool
  default = false
}

variable "enable_application_secrets" {
  type    = bool
  default = false
}

variable "enable_rds" {
  type    = bool
  default = false
}

variable "bucket_suffix" {
  type        = string
  default     = "demo"
  description = "Stable lowercase suffix added to the account-qualified S3 bucket names."
  validation {
    condition     = can(regex("^[a-z0-9]{3,8}$", var.bucket_suffix))
    error_message = "Use 3–8 lowercase alphanumeric characters."
  }
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "db_allocated_storage" {
  type    = number
  default = 20
  validation {
    condition     = var.db_allocated_storage >= 20 && floor(var.db_allocated_storage) == var.db_allocated_storage
    error_message = "Use at least 20 GiB of gp3 storage."
  }
}

variable "db_backup_retention_days" {
  type    = number
  default = 3
  validation {
    condition     = var.db_backup_retention_days >= 1 && var.db_backup_retention_days <= 35 && floor(var.db_backup_retention_days) == var.db_backup_retention_days
    error_message = "RDS backup retention must be an integer from 1 to 35 days."
  }
}

variable "db_deletion_protection" {
  type    = bool
  default = true
}

variable "final_snapshot_suffix" {
  type    = string
  default = "initial"
  validation {
    condition     = can(regex("^[a-z0-9]{1,20}$", var.final_snapshot_suffix))
    error_message = "Use a lowercase alphanumeric snapshot suffix of 1–20 characters."
  }
}

variable "enable_compute" {
  type    = bool
  default = false
}

variable "enable_order_processing" {
  type    = bool
  default = false
}

variable "enable_order_mapping" {
  type    = bool
  default = false
}

variable "enable_checkout" {
  type    = bool
  default = false
}

variable "enable_cloudfront" {
  type    = bool
  default = false
}

variable "allow_http_origin_lab" {
  type    = bool
  default = false
}

variable "backend_ami_id" {
  type    = string
  default = null
}

variable "backend_instance_type" {
  type    = string
  default = "t3.micro"
}

variable "release_version" {
  type    = string
  default = null
}

variable "backend_sha256" {
  type    = string
  default = null
}

variable "lambda_sha256_base64" {
  type    = string
  default = null
}

variable "lambda_artifact_version_id" {
  type    = string
  default = null
}

variable "origin_verification" {
  type      = string
  default   = null
  sensitive = true
}

variable "alb_certificate_arn" {
  type    = string
  default = null
  validation {
    condition     = var.alb_certificate_arn == null || can(regex("^arn:aws:acm:ap-south-1:", var.alb_certificate_arn))
    error_message = "Use an ACM certificate in ap-south-1."
  }
}

variable "alb_origin_domain" {
  type    = string
  default = null
}

variable "viewer_domain" {
  type    = string
  default = null
}

variable "viewer_certificate_arn" {
  type    = string
  default = null
  validation {
    condition     = var.viewer_certificate_arn == null || can(regex("^arn:aws:acm:us-east-1:", var.viewer_certificate_arn))
    error_message = "Use an ACM certificate in us-east-1."
  }
}

variable "admin_notification_email" {
  type      = string
  default   = null
  sensitive = true
}

variable "asg_min" {
  type    = number
  default = 1
}

variable "asg_desired" {
  type    = number
  default = 1
}

variable "asg_max" {
  type    = number
  default = 2
}

variable "asg_cpu_target" {
  type    = number
  default = 60
}

variable "alb_health_interval" {
  type    = number
  default = 30
  validation {
    condition     = var.alb_health_interval >= 6 && var.alb_health_interval <= 300
    error_message = "ALB health interval must be 6–300 seconds."
  }
}

variable "order_message_retention" {
  type    = number
  default = 345600
  validation {
    condition     = var.order_message_retention >= 60 && var.order_message_retention < 1209600
    error_message = "Source retention must be shorter than 14 days."
  }
}

variable "order_batch_size" {
  type    = number
  default = 2
  validation {
    condition     = var.order_batch_size >= 1 && var.order_batch_size <= 2
    error_message = "Batch size must be 1 or 2."
  }
}
