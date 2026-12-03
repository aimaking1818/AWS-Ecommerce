locals {
  lambda_name         = "${var.project}-order-processor-${var.environment}"
  lambda_timeout      = 60
  lambda_batch_window = 1
}

resource "aws_cloudwatch_log_group" "order_processor" {
  count             = var.enable_order_processing ? 1 : 0
  name              = "/aws/lambda/${local.lambda_name}"
  retention_in_days = var.log_retention_days
}

resource "aws_lambda_function" "orders" {
  count                          = var.enable_order_processing ? 1 : 0
  function_name                  = local.lambda_name
  runtime                        = "nodejs24.x"
  handler                        = "workers/aws-order-processor/index.handler"
  role                           = aws_iam_role.runtime["lambda"].arn
  s3_bucket                      = aws_s3_bucket.private["artifacts"].bucket
  s3_key                         = "releases/${var.release_version}/orders.zip"
  s3_object_version              = var.lambda_artifact_version_id
  source_code_hash               = var.lambda_sha256_base64
  timeout                        = local.lambda_timeout
  memory_size                    = 256
  reserved_concurrent_executions = 2

  vpc_config {
    subnet_ids         = [for key in sort(keys(local.application_subnets)) : aws_subnet.tier[key].id]
    security_group_ids = [aws_security_group.tier["lambda"].id]
  }
  environment {
    variables = {
      NODE_ENV              = "production"
      DB_HOST               = aws_db_instance.postgres[0].address
      DB_NAME               = "cloudcommerce"
      DB_POOL_MAX           = "1"
      DB_SSL_CA_FILE        = "/var/task/rds-ca.pem"
      DATABASE_SECRET_ARN   = aws_secretsmanager_secret.application["database"].arn
      ORDER_PROCESSING_MODE = "aws"
      ORDER_TOPIC_ARN       = aws_sns_topic.orders[0].arn
    }
  }
  lifecycle {
    ignore_changes = [s3_key, s3_object_version, source_code_hash]
  }

  depends_on = [terraform_data.deployment_requirements, aws_iam_role_policy.batch3_lambda]
}

resource "aws_lambda_event_source_mapping" "orders" {
  count                              = var.enable_order_processing ? 1 : 0
  event_source_arn                   = aws_sqs_queue.orders[0].arn
  function_name                      = aws_lambda_function.orders[0].arn
  enabled                            = var.enable_order_mapping
  batch_size                         = var.order_batch_size
  maximum_batching_window_in_seconds = local.lambda_batch_window
  function_response_types            = ["ReportBatchItemFailures"]
  scaling_config {
    maximum_concurrency = 2
  }
}
