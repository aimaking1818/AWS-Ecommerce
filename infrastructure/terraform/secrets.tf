resource "aws_secretsmanager_secret" "application" {
  for_each = var.enable_application_secrets ? toset(["database", "jwt"]) : toset([])
  name     = "${var.project}/${var.environment}/${each.key}"
  description = each.key == "database" ? (
    "Restricted PostgreSQL runtime credentials, initialized outside Terraform"
  ) : "JWT signing secret, initialized outside Terraform"
  recovery_window_in_days = 7
  tags                    = { Name = "${local.prefix}-${each.key}" }
}
