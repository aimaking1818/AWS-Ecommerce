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
