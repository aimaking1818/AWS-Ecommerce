resource "aws_sns_topic" "orders" {
  count = var.enable_order_processing ? 1 : 0
  name  = "${var.project}-order-notifications-${var.environment}"
}

resource "aws_sns_topic_subscription" "administrator" {
  count     = var.enable_order_processing && var.admin_notification_email != null ? 1 : 0
  topic_arn = aws_sns_topic.orders[0].arn
  protocol  = "email"
  endpoint  = var.admin_notification_email
}
