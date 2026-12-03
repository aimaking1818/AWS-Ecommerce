locals {
  asg_metrics    = var.enable_compute ? { AutoScalingGroupName = aws_autoscaling_group.backend[0].name } : {}
  alb_metrics    = var.enable_compute ? { LoadBalancer = aws_lb.api[0].arn_suffix } : {}
  target_metrics = var.enable_compute ? merge(local.alb_metrics, { TargetGroup = aws_lb_target_group.api[0].arn_suffix }) : {}
  rds_metrics    = var.enable_rds ? { DBInstanceIdentifier = aws_db_instance.postgres[0].identifier } : {}
  sqs_metrics    = var.enable_order_processing ? { QueueName = aws_sqs_queue.orders[0].name } : {}
  dlq_metrics    = var.enable_order_processing ? { QueueName = aws_sqs_queue.orders_dlq[0].name } : {}
  lambda_metrics = var.enable_order_processing ? { FunctionName = local.lambda_name } : {}

  monitored_metrics = merge(
    var.enable_compute ? {
      ec2-cpu       = { ns = "AWS/EC2", metric = "CPUUtilization", dim = local.asg_metrics, stat = "Average", limit = 80, below = false }
      ec2-instance  = { ns = "AWS/EC2", metric = "StatusCheckFailed_Instance", dim = local.asg_metrics, stat = "Maximum", limit = 1, below = false }
      ec2-system    = { ns = "AWS/EC2", metric = "StatusCheckFailed_System", dim = local.asg_metrics, stat = "Maximum", limit = 1, below = false }
      alb-healthy   = { ns = "AWS/ApplicationELB", metric = "HealthyHostCount", dim = local.target_metrics, stat = "Maximum", limit = 1, below = true }
      alb-unhealthy = { ns = "AWS/ApplicationELB", metric = "UnHealthyHostCount", dim = local.target_metrics, stat = "Maximum", limit = 1, below = false }
      alb-requests  = { ns = "AWS/ApplicationELB", metric = "RequestCount", dim = local.alb_metrics, stat = "Sum", limit = null, below = false }
      alb-latency   = { ns = "AWS/ApplicationELB", metric = "TargetResponseTime", dim = local.alb_metrics, stat = "Average", limit = 2, below = false }
      alb-errors    = { ns = "AWS/ApplicationELB", metric = "HTTPCode_ELB_5XX_Count", dim = local.alb_metrics, stat = "Sum", limit = 5, below = false }
      target-errors = { ns = "AWS/ApplicationELB", metric = "HTTPCode_Target_5XX_Count", dim = local.alb_metrics, stat = "Sum", limit = 5, below = false }
    } : {},
    var.enable_compute && var.enable_host_agent ? {
      ec2-memory = { ns = "CloudCommerce/Host", metric = "mem_used_percent", dim = local.asg_metrics, stat = "Maximum", limit = 85, below = false }
      ec2-disk   = { ns = "CloudCommerce/Host", metric = "disk_used_percent", dim = local.asg_metrics, stat = "Maximum", limit = 85, below = false }
    } : {},
    var.enable_rds ? {
      rds-cpu         = { ns = "AWS/RDS", metric = "CPUUtilization", dim = local.rds_metrics, stat = "Average", limit = 80, below = false }
      rds-connections = { ns = "AWS/RDS", metric = "DatabaseConnections", dim = local.rds_metrics, stat = "Maximum", limit = 40, below = false }
      rds-storage     = { ns = "AWS/RDS", metric = "FreeStorageSpace", dim = local.rds_metrics, stat = "Minimum", limit = 5368709120, below = true }
      rds-memory      = { ns = "AWS/RDS", metric = "FreeableMemory", dim = local.rds_metrics, stat = "Minimum", limit = 134217728, below = true }
    } : {},
    var.enable_order_processing ? {
      sqs-backlog        = { ns = "AWS/SQS", metric = "ApproximateNumberOfMessagesVisible", dim = local.sqs_metrics, stat = "Maximum", limit = 20, below = false }
      sqs-in-flight      = { ns = "AWS/SQS", metric = "ApproximateNumberOfMessagesNotVisible", dim = local.sqs_metrics, stat = "Maximum", limit = null, below = false }
      sqs-age            = { ns = "AWS/SQS", metric = "ApproximateAgeOfOldestMessage", dim = local.sqs_metrics, stat = "Maximum", limit = 120, below = false }
      sqs-dlq            = { ns = "AWS/SQS", metric = "ApproximateNumberOfMessagesVisible", dim = local.dlq_metrics, stat = "Maximum", limit = 1, below = false }
      lambda-invocations = { ns = "AWS/Lambda", metric = "Invocations", dim = local.lambda_metrics, stat = "Sum", limit = null, below = false }
      lambda-errors      = { ns = "AWS/Lambda", metric = "Errors", dim = local.lambda_metrics, stat = "Sum", limit = 3, below = false }
      lambda-duration    = { ns = "AWS/Lambda", metric = "Duration", dim = local.lambda_metrics, stat = "Maximum", limit = 45000, below = false }
      lambda-throttles   = { ns = "AWS/Lambda", metric = "Throttles", dim = local.lambda_metrics, stat = "Sum", limit = 1, below = false }
      lambda-concurrency = { ns = "AWS/Lambda", metric = "ConcurrentExecutions", dim = local.lambda_metrics, stat = "Maximum", limit = null, below = false }
    } : {}
  )
}

resource "aws_sns_topic" "infrastructure" {
  count = var.enable_monitoring ? 1 : 0
  name  = "${var.project}-infrastructure-alerts-${var.environment}"
}

resource "aws_sns_topic_subscription" "infrastructure" {
  count     = var.enable_monitoring && var.infrastructure_email != null ? 1 : 0
  topic_arn = aws_sns_topic.infrastructure[0].arn
  protocol  = "email"
  endpoint  = var.infrastructure_email
}

resource "aws_sns_topic_policy" "infrastructure" {
  count = var.enable_monitoring ? 1 : 0
  arn   = aws_sns_topic.infrastructure[0].arn
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "cloudwatch.amazonaws.com" }
      Action    = "sns:Publish"
      Resource  = aws_sns_topic.infrastructure[0].arn
      Condition = {
        StringEquals = { "aws:SourceAccount" = var.expected_account_id }
        ArnLike      = { "aws:SourceArn" = "arn:aws:cloudwatch:${var.aws_region}:${var.expected_account_id}:alarm:${local.prefix}-*" }
      }
      }, {
      Effect    = "Allow"
      Principal = { AWS = "arn:aws:iam::${var.expected_account_id}:root" }
      Action    = "sns:*"
      Resource  = aws_sns_topic.infrastructure[0].arn
    }]
  })
}

resource "aws_cloudwatch_metric_alarm" "infrastructure" {
  for_each            = var.enable_monitoring ? { for k, v in local.monitored_metrics : k => v if v.limit != null } : {}
  alarm_name          = "${local.prefix}-${each.key}"
  alarm_description   = "${each.value.ns} ${each.value.metric}. Investigate using docs/monitoring.md and docs/troubleshooting.md."
  namespace           = each.value.ns
  metric_name         = each.value.metric
  dimensions          = each.value.dim
  statistic           = each.value.stat
  period              = 300
  evaluation_periods  = contains(["sqs-dlq", "ec2-instance", "ec2-system"], each.key) ? 1 : 3
  datapoints_to_alarm = contains(["sqs-dlq", "ec2-instance", "ec2-system"], each.key) ? 1 : 2
  threshold           = lookup(var.monitoring_thresholds, each.key, each.value.limit)
  comparison_operator = each.value.below ? "LessThanThreshold" : "GreaterThanOrEqualToThreshold"
  treat_missing_data  = each.key == "alb-healthy" ? "breaching" : "notBreaching"
  alarm_actions       = [aws_sns_topic.infrastructure[0].arn]
}

resource "aws_cloudwatch_dashboard" "infrastructure" {
  count          = var.enable_monitoring ? 1 : 0
  dashboard_name = "${var.project}-infrastructure-dashboard"
  dashboard_body = jsonencode({
    widgets = concat([for i, k in sort(keys(local.monitored_metrics)) : {
      type   = "metric"
      x      = (i % 3) * 8
      y      = floor(i / 3) * 5
      width  = 8
      height = 5
      properties = {
        title  = k
        region = var.aws_region
        period = 300
        stat   = local.monitored_metrics[k].stat
        metrics = [concat([local.monitored_metrics[k].ns, local.monitored_metrics[k].metric], flatten([
          for name, value in local.monitored_metrics[k].dim : [name, value]
        ]))]
      }
      }], length(aws_cloudwatch_metric_alarm.infrastructure) > 0 ? [{
      type       = "alarm"
      x          = 0
      y          = ceil(length(local.monitored_metrics) / 3) * 5
      width      = 24
      height     = 5
      properties = { title = "Infrastructure alarms", alarms = [for alarm in aws_cloudwatch_metric_alarm.infrastructure : alarm.arn] }
    }] : [])
  })
}

resource "aws_budgets_budget" "lab" {
  count        = var.monthly_budget_usd == null || var.budget_email == null ? 0 : 1
  name         = "${local.prefix}-monthly-aws"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.budget_email]
  }
  dynamic "notification" {
    for_each = toset([50, 80, 100])
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      notification_type          = "ACTUAL"
      subscriber_email_addresses = [var.budget_email]
    }
  }
}

resource "aws_cloudwatch_log_group" "ec2" {
  count             = var.enable_compute && var.enable_host_agent ? 1 : 0
  name              = "/cloudcommerce/${var.environment}/ec2"
  retention_in_days = var.log_retention_days
}

resource "aws_iam_role_policy" "host_agent" {
  count = var.enable_compute && var.enable_host_agent ? 1 : 0
  role  = aws_iam_role.runtime["ec2"].id
  name  = "publish-host-telemetry"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"],
      Resource = "${aws_cloudwatch_log_group.ec2[0].arn}:log-stream:*" },
      { Effect = "Allow", Action = ["logs:DescribeLogStreams"], Resource = [
        aws_cloudwatch_log_group.ec2[0].arn, "${aws_cloudwatch_log_group.ec2[0].arn}:*"
      ] },
      { Effect = "Allow", Action = "ec2:DescribeTags", Resource = "*" },
      { Effect = "Allow", Action = "cloudwatch:PutMetricData", Resource = "*",
      Condition = { StringEquals = { "cloudwatch:namespace" = "CloudCommerce/Host" } } }
    ]
  })
}
