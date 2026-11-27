output "eks_cluster_name" { value = module.eks.cluster_name }
output "rds_endpoint"     { value = aws_db_instance.postgres.endpoint }
output "s3_backup_bucket" { value = aws_s3_bucket.backups.bucket }
output "ecr_repositories" { value = { for k, r in aws_ecr_repository.repos : k => r.repository_url } }
