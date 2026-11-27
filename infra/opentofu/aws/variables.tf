variable "aws_region" {
  type    = string
  default = "eu-central-1" # Closest AWS hub with full EKS+RDS to Ethiopia
}

variable "project_name" {
  type    = string
  default = "medistock"
}

variable "db_master_password" {
  type      = string
  sensitive = true
}

variable "services" {
  type = list(string)
  default = [
    "web",
    "identity-service",
    "tenant-service",
    "catalog-service",
    "inventory-service",
    "procurement-service",
    "sales-service",
    "notification-service",
    "reporting-service"
  ]
}
