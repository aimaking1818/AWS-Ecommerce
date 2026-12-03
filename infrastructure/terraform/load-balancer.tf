data "aws_ec2_managed_prefix_list" "cloudfront_origins" {
  count = var.enable_compute ? 1 : 0
  name  = "com.amazonaws.global.cloudfront.origin-facing"
}

resource "aws_lb" "api" {
  count                      = var.enable_compute ? 1 : 0
  name                       = "${var.project}-alb-${var.environment}"
  load_balancer_type         = "application"
  internal                   = false
  security_groups            = [aws_security_group.tier["alb"].id]
  subnets                    = [for key in ["public-1", "public-2"] : aws_subnet.tier[key].id]
  drop_invalid_header_fields = true
}

resource "aws_lb_target_group" "api" {
  count                = var.enable_compute ? 1 : 0
  name                 = "${local.prefix}-api"
  port                 = 3000
  protocol             = "HTTP"
  target_type          = "instance"
  vpc_id               = aws_vpc.main.id
  deregistration_delay = 30
  health_check {
    path                = "/health"
    interval            = var.alb_health_interval
    healthy_threshold   = 2
    unhealthy_threshold = 3
    timeout             = 5
    matcher             = "200"
  }
}

resource "aws_lb_listener" "origin" {
  count             = var.enable_compute ? 1 : 0
  load_balancer_arn = aws_lb.api[0].arn
  port              = local.origin_port
  protocol          = local.http_origin ? "HTTP" : "HTTPS"
  certificate_arn   = var.alb_certificate_arn
  ssl_policy        = local.http_origin ? null : "ELBSecurityPolicy-TLS13-1-2-2021-06"
  default_action {
    type = "fixed-response"
    fixed_response {
      content_type = "text/plain"
      message_body = "Forbidden"
      status_code  = "403"
    }
  }
}

resource "aws_lb_listener_rule" "cloudfront" {
  count        = var.enable_compute ? 1 : 0
  listener_arn = aws_lb_listener.origin[0].arn
  priority     = 10
  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api[0].arn
  }
  condition {
    http_header {
      http_header_name = "X-CloudCommerce-Origin"
      values           = [var.origin_verification]
    }
  }
}
