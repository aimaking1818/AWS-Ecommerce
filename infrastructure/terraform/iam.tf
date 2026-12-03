resource "aws_iam_role" "runtime" {
  for_each = var.enable_storage_and_iam ? {
    ec2    = "ec2.amazonaws.com"
    lambda = "lambda.amazonaws.com"
  } : {}

  name = "${local.prefix}-${each.key}"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = each.value }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_instance_profile" "application" {
  count = var.enable_storage_and_iam ? 1 : 0
  name  = "${local.prefix}-ec2"
  role  = aws_iam_role.runtime["ec2"].name
}

resource "aws_iam_role_policy_attachment" "ssm" {
  count      = var.enable_storage_and_iam ? 1 : 0
  role       = aws_iam_role.runtime["ec2"].name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_role_policy" "artifacts" {
  count = var.enable_storage_and_iam ? 1 : 0
  name  = "read-deployment-releases"
  role  = aws_iam_role.runtime["ec2"].name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["s3:GetObject", "s3:GetObjectVersion"]
      Resource = "${aws_s3_bucket.private["artifacts"].arn}/releases/*"
    }]
  })
}

resource "aws_iam_role_policy" "application_secrets" {
  for_each = var.enable_storage_and_iam && var.enable_application_secrets ? {
    ec2    = ["database", "jwt"]
    lambda = ["database"]
  } : {}

  name = "read-application-secrets"
  role = aws_iam_role.runtime[each.key].name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "secretsmanager:GetSecretValue"
      Resource = [for purpose in each.value : aws_secretsmanager_secret.application[purpose].arn]
    }]
  })
}

resource "aws_iam_role_policy" "batch3_ec2" {
  count = var.enable_compute ? 1 : 0
  name  = "backend-runtime"
  role  = aws_iam_role.runtime["ec2"].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat([{
      Effect   = "Allow"
      Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource = ["${aws_cloudwatch_log_group.backend[0].arn}:log-stream:*"]
      }, {
      Effect   = "Allow"
      Action   = ["logs:DescribeLogStreams"]
      Resource = [aws_cloudwatch_log_group.backend[0].arn, "${aws_cloudwatch_log_group.backend[0].arn}:*"]
      }], var.enable_order_processing ? [{
      Effect   = "Allow"
      Action   = ["sqs:SendMessage"]
      Resource = [aws_sqs_queue.orders[0].arn]
    }] : [])
  })
}

resource "aws_iam_role_policy" "batch3_lambda" {
  count = var.enable_order_processing ? 1 : 0
  name  = "order-processor-runtime"
  role  = aws_iam_role.runtime["lambda"].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.order_processor[0].arn}:log-stream:*"
      },
      {
        Effect   = "Allow"
        Action   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"]
        Resource = aws_sqs_queue.orders[0].arn
      },
      {
        Effect   = "Allow"
        Action   = "sns:Publish"
        Resource = aws_sns_topic.orders[0].arn
      },
      {
        Effect = "Allow"
        Action = [
          "ec2:CreateNetworkInterface", "ec2:DescribeNetworkInterfaces", "ec2:DescribeSubnets",
          "ec2:DeleteNetworkInterface", "ec2:AssignPrivateIpAddresses", "ec2:UnassignPrivateIpAddresses"
        ]
        Resource = "*"
      },
      {
        Effect = "Deny"
        Action = [
          "ec2:CreateNetworkInterface", "ec2:DescribeNetworkInterfaces", "ec2:DescribeSubnets",
          "ec2:DeleteNetworkInterface", "ec2:AssignPrivateIpAddresses", "ec2:UnassignPrivateIpAddresses"
        ]
        Resource  = "*"
        Condition = { ArnEquals = { "lambda:SourceFunctionArn" = "arn:aws:lambda:${var.aws_region}:${var.expected_account_id}:function:${local.lambda_name}" } }
      }
    ]
  })
}
