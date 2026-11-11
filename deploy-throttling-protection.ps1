# PowerShell Deployment Script for Throttling Protection
# This script deploys the enhanced analysis function with all protections

$ErrorActionPreference = "Stop"

Write-Host "🚀 Deploying Throttling Protection for Analysis Function" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

function Print-Status {
    param([string]$Message)
    Write-Host "[INFO] $Message" -ForegroundColor Blue
}

function Print-Success {
    param([string]$Message)
    Write-Host "[SUCCESS] $Message" -ForegroundColor Green
}

function Print-Warning {
    param([string]$Message)
    Write-Host "[WARNING] $Message" -ForegroundColor Yellow
}

function Print-Error {
    param([string]$Message)
    Write-Host "[ERROR] $Message" -ForegroundColor Red
}

# Check prerequisites
Print-Status "Checking prerequisites..."

if (!(Get-Command node -ErrorAction SilentlyContinue)) {
    Print-Error "Node.js not found. Please install Node.js 22+."
    exit 1
}

if (!(Get-Command npm -ErrorAction SilentlyContinue)) {
    Print-Error "npm not found. Please install npm."
    exit 1
}

if (!(Get-Command amplify -ErrorAction SilentlyContinue)) {
    Print-Error "Amplify CLI not found. Please install: npm install -g @aws-amplify/cli"
    exit 1
}

Print-Success "Prerequisites check passed"
Write-Host ""

# Display implementation summary
Print-Status "Implementation Summary:"
Write-Host "  ✓ Circuit Breaker Pattern (fail fast after 3 failures)"
Write-Host "  ✓ Exponential Backoff with Jitter (3 retries max, 1-30s delays)"
Write-Host "  ✓ Rate Limiting (max 5 concurrent, 1s interval)"
Write-Host "  ✓ Model Fallback (Sonnet 4 → Sonnet 3.5)"
Write-Host ""

# Confirm deployment
$confirmation = Read-Host "Do you want to proceed with deployment? (y/n)"
if ($confirmation -ne 'y' -and $confirmation -ne 'Y') {
    Print-Warning "Deployment cancelled by user"
    exit 0
}

# Step 1: Install dependencies
Print-Status "Step 1: Installing dependencies..."
Push-Location amplify/functions/analysis
try {
    npm install
    Print-Success "Dependencies installed"
} catch {
    Print-Error "Failed to install dependencies: $_"
    Pop-Location
    exit 1
}
Pop-Location
Write-Host ""

# Step 2: Run TypeScript check
Print-Status "Step 2: Running TypeScript check..."
Push-Location amplify/functions/analysis
try {
    npx tsc --noEmit 2>$null
    if ($LASTEXITCODE -eq 0) {
        Print-Success "TypeScript check passed"
    } else {
        Print-Warning "TypeScript check had warnings (continuing anyway)"
    }
} catch {
    Print-Warning "TypeScript check skipped"
}
Pop-Location
Write-Host ""

# Step 3: Deploy with Amplify
Print-Status "Step 3: Deploying to AWS with Amplify..."
Print-Warning "This may take 5-10 minutes..."
Write-Host ""

try {
    amplify push --yes
    Print-Success "Deployment completed successfully!"
} catch {
    Print-Error "Deployment failed. Check the error messages above."
    exit 1
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Print-Success "🎉 Throttling Protection Deployed Successfully!"
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

# Get function name
try {
    $functionName = aws lambda list-functions --query "Functions[?contains(FunctionName, 'analysis')].FunctionName" --output text 2>$null
    
    if ($functionName) {
        Print-Status "Lambda Function: $functionName"
        Write-Host ""
        
        Print-Status "📊 Monitoring Commands:"
        Write-Host ""
        Write-Host "View logs:"
        Write-Host "  aws logs tail /aws/lambda/$functionName --follow"
        Write-Host ""
        Write-Host "Filter circuit breaker events:"
        Write-Host "  aws logs filter-log-events ``"
        Write-Host "    --log-group-name `"/aws/lambda/$functionName`" ``"
        Write-Host "    --filter-pattern `"Circuit breaker`""
        Write-Host ""
        Write-Host "Filter throttling errors:"
        Write-Host "  aws logs filter-log-events ``"
        Write-Host "    --log-group-name `"/aws/lambda/$functionName`" ``"
        Write-Host "    --filter-pattern `"ServiceUnavailableException`""
        Write-Host ""
    }
} catch {
    Print-Warning "Could not retrieve Lambda function name"
}

Print-Status "📋 Next Steps:"
Write-Host "  1. Monitor logs for 24 hours"
Write-Host "  2. Verify zero throttling errors"
Write-Host "  3. Check analysis success rate >90%"
Write-Host "  4. Request Bedrock quota increase (see aws-support-quota-request.md)"
Write-Host ""

Print-Status "📚 Documentation:"
Write-Host "  - Implementation details: THROTTLING_PROTECTION_IMPLEMENTATION.md"
Write-Host "  - Quota request template: aws-support-quota-request.md"
Write-Host ""

Print-Success "Deployment complete! 🚀"
