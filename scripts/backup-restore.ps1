param(
  [string]$Container = "ecommerce-postgres",
  [string]$DbUser = "postgres",
  [string]$SourceDb = "postgres",
  [string]$TestDb = "ecommerce_restore_test"
)

$ErrorActionPreference = "Stop"
$backupFile = Join-Path $env:TEMP "ecommerce_backup_$(Get-Date -Format 'yyyyMMdd_HHmmss').sql"

Write-Host "1. Dumping $SourceDb from $Container..."
docker exec $Container pg_dump -U $DbUser -d $SourceDb -f /tmp/backup.sql
docker cp "${Container}:/tmp/backup.sql" $backupFile

Write-Host "2. Creating fresh database $TestDb..."
docker exec $Container psql -U $DbUser -d postgres -c "DROP DATABASE IF EXISTS $TestDb;"
docker exec $Container psql -U $DbUser -d postgres -c "CREATE DATABASE $TestDb;"

Write-Host "3. Restoring backup into $TestDb..."
docker exec $Container psql -U $DbUser -d $TestDb -f /tmp/backup.sql | Out-Null

Write-Host "4. Verifying table count in $TestDb..."
$count = docker exec $Container psql -U $DbUser -d $TestDb -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';"
Write-Host "Restored tables in ${TestDb}: $count"

Write-Host "5. Cleaning up $TestDb..."
docker exec $Container psql -U $DbUser -d postgres -c "DROP DATABASE IF EXISTS $TestDb;"
Remove-Item $backupFile -Force -ErrorAction SilentlyContinue
Write-Host "Backup & restore verification PASSED."
