[CmdletBinding()]
param()

# The unified Approvals inbox (GET /api/v1/approvals/inbox) on a private LocalDB instance: a fresh deployment through the latest
# migration, the role fixture database/tests/approval-inbox-seed.sql (twelve people on real roles, every record waiting at one
# decision), then backend-node/tests/approval-inbox-integration.ts through the real routes. The instance and database names
# follow the procurement test's pattern because the test borrows its guarded SQL bridge. Nothing outside the generated
# instance is touched, and both are removed at the end.

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$localDbCommand = (Get-Command SqlLocalDB.exe -ErrorAction Stop).Source
$sqlCommand = (Get-Command sqlcmd.exe -ErrorAction Stop).Source
$testSuffix = [Guid]::NewGuid().ToString('N')
$instanceName = 'IoTProcCI_' + $testSuffix.Substring(0, 16)
$serverName = '(localdb)\' + $instanceName
$database = 'IoTTeamCenter_ProcCI_' + $testSuffix
$instanceCreated = $false

function Invoke-TestSql {
    param([string[]]$SqlArguments)
    & $sqlCommand -S $serverName -E -C -I -b -f 65001 -l 30 @SqlArguments
    if ($LASTEXITCODE -ne 0) { throw "Isolated SQL step failed with exit code $LASTEXITCODE." }
}

Push-Location -LiteralPath $repoRoot
try {
    & $localDbCommand create $instanceName -s
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the private LocalDB instance.' }
    $instanceCreated = $true

    Write-Output 'Deploying a fresh database through the latest migration.'
    Invoke-TestSql -SqlArguments @('-i', 'database/scripts/020_deploy_fresh_database.sql', '-v', "DatabaseName=$database") | Out-Null
    Write-Output 'Seeding the approvals role fixture.'
    Invoke-TestSql -SqlArguments @('-d', $database, '-i', 'database/tests/approval-inbox-seed.sql')

    Write-Output 'Checking the Approvals inbox through the real routes.'
    $env:PROCUREMENT_TEST_SERVER = $serverName
    $env:PROCUREMENT_TEST_DATABASE = $database
    & bun backend-node/tests/approval-inbox-integration.ts
    if ($LASTEXITCODE -ne 0) { throw 'Approvals inbox API / SQL integration failed.' }
    Write-Output 'PASS: Approvals inbox on a private LocalDB role fixture.'
}
finally {
    Remove-Item Env:PROCUREMENT_TEST_SERVER -ErrorAction SilentlyContinue
    Remove-Item Env:PROCUREMENT_TEST_DATABASE -ErrorAction SilentlyContinue
    if ($instanceCreated) {
        if ($database -notmatch '^IoTTeamCenter_ProcCI_[a-f0-9]{32}$' -or $instanceName -notmatch '^IoTProcCI_[a-f0-9]{16}$') {
            throw 'Refusing cleanup outside this generated test scope.'
        }
        Invoke-TestSql -SqlArguments @('-d', 'master', '-Q', "IF DB_ID(N'$database') IS NOT NULL BEGIN ALTER DATABASE [$database] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$database]; END;")
        & $localDbCommand stop $instanceName
        if ($LASTEXITCODE -ne 0) { throw "Could not stop owned test instance $instanceName." }
        & $localDbCommand delete $instanceName
        if ($LASTEXITCODE -ne 0) { throw "Could not remove owned test instance $instanceName." }
    }
    Pop-Location
}
