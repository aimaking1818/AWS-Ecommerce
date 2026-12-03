resource "aws_autoscaling_group" "backend" {
  count                     = var.enable_compute ? 1 : 0
  name                      = "${local.prefix}-backend"
  min_size                  = var.asg_min
  desired_capacity          = var.asg_desired
  max_size                  = var.asg_max
  vpc_zone_identifier       = [for key in sort(keys(local.application_subnets)) : aws_subnet.tier[key].id]
  target_group_arns         = [aws_lb_target_group.api[0].arn]
  health_check_type         = "ELB"
  health_check_grace_period = 420
  default_instance_warmup   = 180
  launch_template {
    id      = aws_launch_template.backend[0].id
    version = aws_launch_template.backend[0].latest_version
  }
  lifecycle {
    ignore_changes = [desired_capacity, launch_template[0].version]
  }
  depends_on = [aws_lb_listener.origin, aws_route.application_nat]
}

resource "aws_autoscaling_policy" "cpu" {
  count                  = var.enable_compute ? 1 : 0
  name                   = "${local.prefix}-cpu"
  autoscaling_group_name = aws_autoscaling_group.backend[0].name
  policy_type            = "TargetTrackingScaling"
  target_tracking_configuration {
    target_value = var.asg_cpu_target
    predefined_metric_specification {
      predefined_metric_type = "ASGAverageCPUUtilization"
    }
  }
}
