resource "aws_db_subnet_group" "private" {
  count      = var.enable_rds ? 1 : 0
  name       = "${local.prefix}-db-private"
  subnet_ids = [aws_subnet.tier["db-1"].id, aws_subnet.tier["db-2"].id]
  tags       = { Name = "${local.prefix}-db-private" }
}

resource "aws_db_parameter_group" "postgres" {
  count  = var.enable_rds ? 1 : 0
  name   = "${local.prefix}-postgres17"
  family = "postgres17"
  parameter {
    name         = "rds.force_ssl"
    value        = "1"
    apply_method = "pending-reboot"
  }
}

resource "aws_db_instance" "postgres" {
  count                       = var.enable_rds ? 1 : 0
  identifier                  = "${var.project}-db-${var.environment}"
  engine                      = "postgres"
  engine_version              = "17"
  instance_class              = var.db_instance_class
  db_name                     = "cloudcommerce"
  username                    = "cc_master"
  manage_master_user_password = true
  port                        = 5432
  storage_type                = "gp3"
  allocated_storage           = var.db_allocated_storage
  storage_encrypted           = true

  db_subnet_group_name   = aws_db_subnet_group.private[0].name
  parameter_group_name   = aws_db_parameter_group.postgres[0].name
  vpc_security_group_ids = [aws_security_group.tier["db"].id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period     = var.db_backup_retention_days
  backup_window               = "18:00-18:30"
  maintenance_window          = "sun:20:00-sun:20:30"
  auto_minor_version_upgrade  = true
  allow_major_version_upgrade = false
  apply_immediately           = false
  copy_tags_to_snapshot       = true
  deletion_protection         = var.db_deletion_protection
  delete_automated_backups    = false
  skip_final_snapshot         = false
  final_snapshot_identifier   = "${local.prefix}-db-final-${var.final_snapshot_suffix}"
  tags                        = { Name = "${var.project}-db-${var.environment}" }
}
