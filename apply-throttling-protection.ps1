# PowerShell script to apply throttling protection to handler.ts
# This script modifies the handler.ts file to integrate throttling protection

$handlerPath = "amplify/functions/analysis/handler.ts"
$backupPath = "amplify/functions/analysis/handler.ts.backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"

Write-Host "🔧 Applying Throttling Protection to Analysis Handler" -ForegroundColor Cyan
Write-Host ""

# Create backup
Write-Host "📦 Creating backup: $backupPath" -ForegroundColor Yellow
Copy-Item $handlerPath $backupPath

# Read the file
$content = Get-Content $handlerPath -Raw

# 1. Add import statement after existing imports
Write-Host "1️⃣  Adding throttling protection import..." -ForegroundColor Green
$importStatement = @"
import {
  invokeBedrockWithProtections,
  getCircuitBreakerState,
  categorizeError,
  THROTTLING_CONFIG,
} from './throttlingProtection.js';

"@

# Find the last import statement
$lastImportIndex = $content.LastIndexOf("import {")
$nextLineIndex = $content.IndexOf("`n", $lastImportIndex)
$nextLineIndex = $content.IndexOf("`n", $nextLineIndex + 1)

$content = $content.Insert($nextLineIndex + 1, $importStatement)

# 2. Replace BedrockRuntimeClient initialization
Write-Host "2️⃣  Updating Bedrock client configuration..." -ForegroundColor Green
$oldClientPattern = @"
const bedrockClient = new BedrockRuntimeClient\(\{
  region: process\.env\.BEDROCK_REGION \|\| 'us-east-1',
  retryStrategy: new ConfiguredRetryStrategy\(
    10, // maxAttempts - increased for Bedrock throttling
    \(attempt: number\) => 500 \* Math\.pow\(2, attempt\) // exponential backoff: 500ms, 1s, 2s, 4s, 8s\.\.\.
  \),
\}\);
"@

$newClient = @"
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.BEDROCK_REGION || 'us-east-1',
  maxAttempts: 1, // We handle retries manually in throttlingProtection
});
"@

$content = $content -replace $oldClientPattern, $newClient

# 3. Replace Bedrock invocation
Write-Host "3️⃣  Replacing Bedrock invocation with protected version..." -ForegroundColor Green

# This is complex, so we'll do a simpler replacement
$oldInvocation = @"
    const response = await bedrockClient.send(
      new InvokeModelCommand({
        modelId: selectedModel,
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify(requestBody),
      })
    );
    console.log('Bedrock response received, processing...');

    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    const content = responseBody.content[0].text;
"@

$newInvocation = @"
    // Use throttling protection wrapper
    console.log('Invoking Bedrock with throttling protection...');
    const content = await invokeBedrockWithProtections(
      bedrockClient,
      selectedModel,
      requestBody
    );
    console.log('Bedrock response received with protections, processing...');
"@

$content = $content.Replace($oldInvocation, $newInvocation)

# 4. Save the modified file
Write-Host "4️⃣  Saving modified handler..." -ForegroundColor Green
$content | Set-Content $handlerPath -NoNewline

Write-Host ""
Write-Host "✅ Throttling protection applied successfully!" -ForegroundColor Green
Write-Host ""
Write-Host "📋 Changes made:" -ForegroundColor Cyan
Write-Host "  ✓ Added throttling protection import"
Write-Host "  ✓ Updated Bedrock client (maxAttempts: 1)"
Write-Host "  ✓ Replaced Bedrock invocation with protected version"
Write-Host ""
Write-Host "🔍 Next steps:" -ForegroundColor Yellow
Write-Host "  1. Review the changes: git diff $handlerPath"
Write-Host "  2. Test locally if possible"
Write-Host "  3. Deploy: amplify push"
Write-Host ""
Write-Host "💾 Backup saved at: $backupPath" -ForegroundColor Cyan
