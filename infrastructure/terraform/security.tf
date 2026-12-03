resource "aws_security_group" "tier" {
  for_each = {
    alb    = "Reserved for the future Application Load Balancer"
    app    = "Private CloudCommerce API"
    db     = "Private PostgreSQL from application and Lambda"
    lambda = "VPC-connected order processor"
  }
  name        = "${var.project}-${each.key}-sg"
  description = each.value
  vpc_id      = aws_vpc.main.id
  tags        = { Name = "${var.project}-${each.key}-sg" }
}

locals {
  service_flows = {
    alb-to-app   = { source = "alb", destination = "app", port = 3000 }
    app-to-db    = { source = "app", destination = "db", port = 5432 }
    lambda-to-db = { source = "lambda", destination = "db", port = 5432 }
  }
}

resource "aws_vpc_security_group_ingress_rule" "service" {
  for_each                     = local.service_flows
  security_group_id            = aws_security_group.tier[each.value.destination].id
  referenced_security_group_id = aws_security_group.tier[each.value.source].id
  ip_protocol                  = "tcp"
  from_port                    = each.value.port
  to_port                      = each.value.port
  description                  = each.key
}

resource "aws_vpc_security_group_egress_rule" "service" {
  for_each                     = local.service_flows
  security_group_id            = aws_security_group.tier[each.value.source].id
  referenced_security_group_id = aws_security_group.tier[each.value.destination].id
  ip_protocol                  = "tcp"
  from_port                    = each.value.port
  to_port                      = each.value.port
  description                  = each.key
}

resource "aws_vpc_security_group_egress_rule" "https" {
  for_each          = toset(["app", "lambda"])
  security_group_id = aws_security_group.tier[each.key].id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  description       = "AWS HTTPS service traffic over configured private routes"
}
