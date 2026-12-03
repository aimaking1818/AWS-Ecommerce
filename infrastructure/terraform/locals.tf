locals {
  prefix = "${var.project}-${var.environment}"
  azs    = slice(sort(data.aws_availability_zones.available.names), 0, min(2, length(data.aws_availability_zones.available.names)))

  # Fixed keys keep addresses stable when AWS returns AZs in a different order.
  subnets = {
    public-1 = { index = 0, tier = "public", net = 1 }
    public-2 = { index = 1, tier = "public", net = 2 }
    app-1    = { index = 0, tier = "app", net = 11 }
    app-2    = { index = 1, tier = "app", net = 12 }
    db-1     = { index = 0, tier = "db", net = 21 }
    db-2     = { index = 1, tier = "db", net = 22 }
  }
  application_subnets = { for key, spec in local.subnets : key => spec if spec.tier == "app" }

  buckets = var.enable_storage_and_iam ? {
    for purpose in ["frontend", "assets", "artifacts"] :
    purpose => "${local.prefix}-${purpose}-${var.expected_account_id}-${var.bucket_suffix}"
  } : {}
}
