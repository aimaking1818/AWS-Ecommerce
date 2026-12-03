locals {
  # AWS-managed policies, independent of region.
  caching_optimized = "658327ea-f89d-4fab-a63d-7e88639e58f6"
  caching_disabled  = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
  all_except_host   = "b689b0a8-53d0-40ab-baf2-68738e2966ac"
}

resource "aws_cloudfront_origin_access_control" "storage" {
  count                             = var.enable_cloudfront ? 1 : 0
  name                              = "${local.prefix}-s3"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_function" "spa" {
  count   = var.enable_cloudfront ? 1 : 0
  name    = "${local.prefix}-spa"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = file("${path.module}/templates/spa.js")
}

resource "aws_cloudfront_distribution" "web" {
  count               = var.enable_cloudfront ? 1 : 0
  enabled             = true
  is_ipv6_enabled     = true
  default_root_object = "index.html"
  aliases             = var.viewer_domain == null ? [] : [var.viewer_domain]
  price_class         = "PriceClass_All"
  wait_for_deployment = true

  dynamic "origin" {
    for_each = toset(["frontend", "assets"])
    content {
      domain_name              = aws_s3_bucket.private[origin.value].bucket_regional_domain_name
      origin_id                = origin.value
      origin_access_control_id = aws_cloudfront_origin_access_control.storage[0].id
    }
  }
  origin {
    domain_name = local.http_origin ? aws_lb.api[0].dns_name : var.alb_origin_domain
    origin_id   = "api"
    custom_header {
      name  = "X-CloudCommerce-Origin"
      value = var.origin_verification
    }
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = local.http_origin ? "http-only" : "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  default_cache_behavior {
    target_origin_id       = "frontend"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    cache_policy_id        = local.caching_optimized
    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.spa[0].arn
    }
  }
  ordered_cache_behavior {
    path_pattern           = "/images/*"
    target_origin_id       = "assets"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    cache_policy_id        = local.caching_optimized
  }
  dynamic "ordered_cache_behavior" {
    for_each = ["/api", "/api/*"]
    content {
      path_pattern             = ordered_cache_behavior.value
      target_origin_id         = "api"
      viewer_protocol_policy   = "https-only"
      allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
      cached_methods           = ["GET", "HEAD"]
      cache_policy_id          = local.caching_disabled
      origin_request_policy_id = local.all_except_host
    }
  }
  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }
  viewer_certificate {
    cloudfront_default_certificate = var.viewer_domain == null
    acm_certificate_arn            = var.viewer_certificate_arn
    ssl_support_method             = var.viewer_domain == null ? null : "sni-only"
    minimum_protocol_version       = var.viewer_domain == null ? "TLSv1" : "TLSv1.2_2021"
  }
  depends_on = [terraform_data.deployment_requirements, aws_lb_listener_rule.cloudfront]
}
