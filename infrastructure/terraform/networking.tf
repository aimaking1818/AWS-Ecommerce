data "aws_availability_zones" "available" {
  state = "available"
  filter {
    name   = "zone-type"
    values = ["availability-zone"]
  }
}

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "${var.project}-vpc-${var.environment}" }
  lifecycle {
    precondition {
      condition     = length(local.azs) == 2
      error_message = "The selected AWS account and region must expose two available Availability Zones."
    }
  }
}

resource "aws_subnet" "tier" {
  for_each                = local.subnets
  vpc_id                  = aws_vpc.main.id
  availability_zone       = try(local.azs[each.value.index], null)
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, each.value.net)
  map_public_ip_on_launch = false
  tags                    = { Name = "${local.prefix}-${each.key}", Tier = each.value.tier }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "${local.prefix}-igw" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "${local.prefix}-public" }
}

resource "aws_route" "internet" {
  route_table_id         = aws_route_table.public.id
  destination_cidr_block = "0.0.0.0/0"
  gateway_id             = aws_internet_gateway.main.id
}

resource "aws_route_table" "application" {
  for_each = local.application_subnets
  vpc_id   = aws_vpc.main.id
  tags     = { Name = "${local.prefix}-${each.key}" }
}

resource "aws_route_table" "database" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "${local.prefix}-db-private" }
}

resource "aws_route_table_association" "tier" {
  for_each  = local.subnets
  subnet_id = aws_subnet.tier[each.key].id
  route_table_id = each.value.tier == "public" ? aws_route_table.public.id : (
    each.value.tier == "app" ? aws_route_table.application[each.key].id : aws_route_table.database.id
  )
}

resource "aws_eip" "nat" {
  count  = var.enable_nat_gateway ? 1 : 0
  domain = "vpc"
  tags   = { Name = "${local.prefix}-nat-eip" }
}

resource "aws_nat_gateway" "development" {
  count             = var.enable_nat_gateway ? 1 : 0
  connectivity_type = "public"
  allocation_id     = aws_eip.nat[0].id
  subnet_id         = aws_subnet.tier["public-1"].id
  tags              = { Name = "${local.prefix}-nat" }
  depends_on        = [aws_internet_gateway.main]
}

resource "aws_route" "application_nat" {
  for_each               = var.enable_nat_gateway ? local.application_subnets : {}
  route_table_id         = aws_route_table.application[each.key].id
  destination_cidr_block = "0.0.0.0/0"
  nat_gateway_id         = aws_nat_gateway.development[0].id
}

resource "aws_vpc_endpoint" "s3" {
  count             = var.enable_s3_gateway_endpoint ? 1 : 0
  vpc_id            = aws_vpc.main.id
  service_name      = "com.amazonaws.${var.aws_region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = [for table in aws_route_table.application : table.id]
  tags              = { Name = "${local.prefix}-s3-gateway" }
}
