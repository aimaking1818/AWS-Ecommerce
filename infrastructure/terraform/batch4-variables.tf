variable "enable_monitoring" {
  type    = bool
  default = false
}

variable "enable_host_agent" {
  type    = bool
  default = false
}

variable "log_retention_days" {
  type    = number
  default = 7
}

variable "monitoring_thresholds" {
  type    = map(number)
  default = {}
}

variable "infrastructure_email" {
  type      = string
  default   = null
  sensitive = true
}

variable "monthly_budget_usd" {
  type    = number
  default = null
  validation {
    condition     = var.monthly_budget_usd == null ? true : var.monthly_budget_usd > 0
    error_message = "Budget must be a positive USD amount."
  }
}

variable "budget_email" {
  type      = string
  default   = null
  sensitive = true
}
