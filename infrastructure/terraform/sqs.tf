resource "aws_sqs_queue" "orders_dlq" {
  count                     = var.enable_order_processing ? 1 : 0
  name                      = "${var.project}-orders-dlq-${var.environment}"
  sqs_managed_sse_enabled   = true
  message_retention_seconds = 1209600
}

resource "aws_sqs_queue" "orders" {
  count                      = var.enable_order_processing ? 1 : 0
  name                       = "${var.project}-orders-${var.environment}"
  sqs_managed_sse_enabled    = true
  message_retention_seconds  = var.order_message_retention
  visibility_timeout_seconds = 6 * local.lambda_timeout + local.lambda_batch_window
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.orders_dlq[0].arn
    maxReceiveCount     = 5
  })
}

resource "aws_sqs_queue_redrive_allow_policy" "orders" {
  count     = var.enable_order_processing ? 1 : 0
  queue_url = aws_sqs_queue.orders_dlq[0].url
  redrive_allow_policy = jsonencode({
    redrivePermission = "byQueue"
    sourceQueueArns   = [aws_sqs_queue.orders[0].arn]
  })
}
