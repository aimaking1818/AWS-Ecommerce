resource "aws_launch_template" "backend" {
  count                  = var.enable_compute ? 1 : 0
  name_prefix            = "${local.prefix}-backend-"
  image_id               = var.backend_ami_id
  instance_type          = var.backend_instance_type
  update_default_version = true

  iam_instance_profile {
    name = aws_iam_instance_profile.application[0].name
  }
  credit_specification {
    cpu_credits = "standard"
  }
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }
  network_interfaces {
    associate_public_ip_address = false
    security_groups             = [aws_security_group.tier["app"].id]
  }
  block_device_mappings {
    device_name = "/dev/xvda"
    ebs {
      encrypted             = true
      delete_on_termination = true
      volume_type           = "gp3"
      volume_size           = 16
    }
  }
  tag_specifications {
    resource_type = "instance"
    tags          = { Name = "${local.prefix}-backend", Release = var.release_version }
  }
  user_data = base64encode(templatefile("${path.module}/templates/backend.sh.tftpl", {
    region            = var.aws_region
    bucket            = aws_s3_bucket.private["artifacts"].bucket
    release           = var.release_version
    checksum          = var.backend_sha256
    database          = aws_db_instance.postgres[0].address
    db_secret         = aws_secretsmanager_secret.application["database"].arn
    jwt_secret        = aws_secretsmanager_secret.application["jwt"].arn
    queue_url         = try(aws_sqs_queue.orders[0].url, "")
    order_mode        = local.order_mode
    checkout          = tostring(var.enable_checkout)
    host_agent_config = var.enable_host_agent ? file("${path.module}/templates/cloudwatch-agent.json") : ""
    host_log_group    = try(aws_cloudwatch_log_group.ec2[0].name, "")
    log_group         = aws_cloudwatch_log_group.backend[0].name
  }))
  depends_on = [terraform_data.deployment_requirements, aws_iam_role_policy.batch3_ec2, aws_iam_role_policy.host_agent]
}
