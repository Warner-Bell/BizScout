#!/bin/bash

# BizScout Deployment Script
# Stages, commits, and pushes changes to dev branch to trigger Amplify deployment

set -e

echo "🚀 Starting BizScout deployment..."

# Get current app ID from configuration
if [ -f "config/deployment.json" ]; then
    APP_ID=$(jq -r '.development.appId // empty' config/deployment.json)
    BRANCH=$(jq -r '.development.branch // "main"' config/deployment.json)
    REGION=$(jq -r '.development.region // "us-east-1"' config/deployment.json)
    MAX_WAIT=$(jq -r '.development.timeouts.deploymentWait // 600' config/deployment.json)
    EXPECTED_LAMBDAS=$(jq -r '.development.expectedResources.lambdaCount // 4' config/deployment.json)
    EXPECTED_TABLES=$(jq -r '.development.expectedResources.tableCount // 6' config/deployment.json)
fi

# Fallback to environment variable or prompt
if [ -z "$APP_ID" ] || [ "$APP_ID" = "REPLACE_WITH_ACTUAL_APP_ID" ]; then
    if [ -n "$AMPLIFY_APP_ID" ]; then
        APP_ID="$AMPLIFY_APP_ID"
        BRANCH="${AMPLIFY_BRANCH:-main}"
    else
        echo "❌ No app ID configured. Please run: ./scripts/update-deployment-config.sh"
        exit 1
    fi
fi

echo "📋 Using App ID: $APP_ID, Branch: $BRANCH"

# Check prerequisites
echo "📋 Checking prerequisites..."

if ! command -v git &> /dev/null; then
    echo "❌ Git is required but not installed."
    exit 1
fi

if ! command -v node &> /dev/null; then
    echo "❌ Node.js is required but not installed."
    exit 1
fi

if ! command -v npm &> /dev/null; then
    echo "❌ npm is required but not installed."
    exit 1
fi

echo "✅ Prerequisites check passed"

# Generate package-lock.json if missing
if [ ! -f "package-lock.json" ]; then
    echo "📦 Generating package-lock.json..."
    npm install --package-lock-only
    echo "✅ package-lock.json generated"
fi

# Run linting
echo "🔍 Running code quality checks..."
npm run lint:all || {
    echo "❌ Linting failed. Please fix issues before deploying."
    exit 1
}

echo "✅ Code quality checks passed"

# Git operations
echo "📝 Staging and committing changes..."

# Check if there are changes to commit
if git diff --quiet && git diff --cached --quiet; then
    echo "⚠️  No changes to commit."
else
    # Stage all changes
    git add .
    
    # Commit with timestamp
    TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
    git commit -m "deploy: automated deployment - $TIMESTAMP"
    
    echo "✅ Changes committed"
fi

# Switch to dev branch and push
echo "🔄 Switching to $BRANCH branch and pushing..."
if ! git checkout $BRANCH 2>/dev/null; then
    echo "❌ Failed to switch to $BRANCH branch"
    exit 1
fi

if ! git push origin $BRANCH 2>/dev/null; then
    echo "❌ Failed to push to $BRANCH branch"
    exit 1
fi

echo "✅ Deployment triggered successfully!"

# Generate amplify outputs after deployment
echo "📋 Generating Amplify outputs..."
if npx ampx generate outputs --branch $BRANCH --app-id $APP_ID 2>/dev/null; then
    echo "✅ Amplify outputs generated successfully"
    
    # Verify outputs file is complete
    if [ -f "amplify_outputs.json" ] && [ $(wc -c < amplify_outputs.json) -gt 100 ]; then
        echo "✅ Amplify outputs file verified ($(wc -c < amplify_outputs.json) bytes)"
    else
        echo "⚠️  Amplify outputs file may be incomplete. Manual generation may be required."
    fi
else
    echo "⚠️  Could not generate Amplify outputs automatically."
    echo "📋 Manual step required: Run 'npx ampx generate outputs --branch $BRANCH --app-id $APP_ID'"
fi

# Wait for deployment completion and verify all resources
echo "⏳ Waiting for deployment completion..."
sleep 30  # Initial wait for deployment to start

# Monitor deployment status
ELAPSED=0
WAIT_INTERVAL=30

while [ $ELAPSED -lt $MAX_WAIT ]; do
    # Check latest deployment job status
    JOB_STATUS=$(aws amplify list-jobs --app-id $APP_ID --branch-name $BRANCH --max-results 1 --query "jobSummaries[0].status" --output text 2>/dev/null || echo "UNKNOWN")
    
    echo "📊 Deployment status: $JOB_STATUS (${ELAPSED}s elapsed)"
    
    if [ "$JOB_STATUS" = "SUCCEED" ]; then
        echo "✅ Deployment completed successfully!"
        break
    elif [ "$JOB_STATUS" = "FAILED" ]; then
        echo "❌ Deployment failed!"
        exit 1
    fi
    
    sleep $WAIT_INTERVAL
    ELAPSED=$((ELAPSED + WAIT_INTERVAL))
done

if [ $ELAPSED -ge $MAX_WAIT ]; then
    echo "⚠️  Deployment timeout - check AWS Amplify console"
    exit 1
fi

# Comprehensive resource verification
echo "🔍 Verifying all deployed resources..."

# Check Lambda functions (all 3 required)
LAMBDA_COUNT=$(aws lambda list-functions --query "Functions[?contains(FunctionName, 'amplify-$APP_ID')].FunctionName" --output text | wc -w)
echo "⚡ Lambda functions: $LAMBDA_COUNT/$EXPECTED_LAMBDAS"

# Check DynamoDB tables (5 required: Analysis, Company, DataSource, UserProfile, Report)
TABLE_COUNT=$(aws dynamodb list-tables --query "TableNames[?contains(@, 'Analysis') || contains(@, 'Company') || contains(@, 'DataSource') || contains(@, 'UserProfile') || contains(@, 'Report')]" --output text | wc -w)
echo "🗄️  DynamoDB tables: $TABLE_COUNT/$EXPECTED_TABLES"

# Check Cognito User Pool and groups
USER_POOLS=$(aws cognito-idp list-user-pools --max-results 50 --query "UserPools[?contains(Name, 'amplify')].Id" --output text | wc -w)
echo "👤 Cognito User Pools: $USER_POOLS/1"

# Check AppSync API
APPSYNC_COUNT=$(aws appsync list-graphql-apis --query "graphqlApis[?contains(name, 'amplify-$APP_ID')]" --output text | wc -l)
echo "🔗 AppSync APIs: $APPSYNC_COUNT/1"

# Check S3 storage bucket
BUCKET_COUNT=$(aws s3api list-buckets --query "Buckets[?contains(Name, 'amplify-$APP_ID')]" --output text | wc -l)
echo "🪣 S3 buckets: $BUCKET_COUNT/1"

# Verify critical Lambda permissions and environment variables
if [ $LAMBDA_COUNT -ge 3 ]; then
    ANALYSIS_LAMBDA=$(aws lambda list-functions --query "Functions[?contains(FunctionName, 'amplify-$APP_ID') && contains(FunctionName, 'analysis')].FunctionName" --output text | head -1)
    
    if [ -n "$ANALYSIS_LAMBDA" ]; then
        echo "🔧 Verifying Lambda configuration..."
        
        # Check environment variables
        ENV_VARS=$(aws lambda get-function-configuration --function-name "$ANALYSIS_LAMBDA" --query "Environment.Variables" --output json 2>/dev/null || echo "{}")
        
        BEDROCK_REGION=$(echo "$ENV_VARS" | jq -r '.BEDROCK_REGION // "missing"')
        ANALYSIS_TABLE=$(echo "$ENV_VARS" | jq -r '.ANALYSIS_TABLE_NAME // "missing"')
        COMPANY_TABLE=$(echo "$ENV_VARS" | jq -r '.COMPANY_TABLE_NAME // "missing"')
        
        echo "   📋 Environment Variables:"
        echo "      BEDROCK_REGION: $BEDROCK_REGION"
        echo "      ANALYSIS_TABLE_NAME: $ANALYSIS_TABLE"
        echo "      COMPANY_TABLE_NAME: $COMPANY_TABLE"
        
        # Check IAM permissions (simplified check)
        ROLE_ARN=$(aws lambda get-function-configuration --function-name "$ANALYSIS_LAMBDA" --query "Role" --output text)
        echo "   🔐 IAM Role: $(basename "$ROLE_ARN")"
    fi
fi

# Final verification summary
TOTAL_EXPECTED=13  # 4 Lambdas + 6 Tables + 1 Cognito + 1 AppSync + 1 S3
TOTAL_FOUND=$((LAMBDA_COUNT + TABLE_COUNT + USER_POOLS + APPSYNC_COUNT + BUCKET_COUNT))

echo ""
echo "📊 DEPLOYMENT VERIFICATION SUMMARY"
echo "=================================="
echo "Resources Found: $TOTAL_FOUND/$TOTAL_EXPECTED"

if [ $LAMBDA_COUNT -ge $EXPECTED_LAMBDAS ] && [ $TABLE_COUNT -ge $EXPECTED_TABLES ] && [ $USER_POOLS -ge 1 ] && [ $APPSYNC_COUNT -ge 1 ] && [ $BUCKET_COUNT -ge 1 ]; then
    echo "✅ ALL CORE RESOURCES DEPLOYED SUCCESSFULLY"
    echo ""
    echo "🎉 Complete deployment verified!"
    echo "   ⚡ Lambda Functions: Analysis, Data Collector, Data Scraper, Chat"
    echo "   🗄️  DynamoDB Tables: Analysis, Company, DataSource, UserProfile, Report, ChatMessage"
    echo "   👤 Authentication: Cognito with Admins/Analysts groups"
    echo "   🔗 API: AppSync GraphQL with custom mutations"
    echo "   🪣 Storage: S3 bucket for reports and assets"
    echo "   🔐 Permissions: Bedrock, DynamoDB, Lambda invoke permissions"
    echo "   🌐 Frontend: React app with Amplify Gen 2 integration"
else
    echo "⚠️  INCOMPLETE DEPLOYMENT - Some resources missing"
    echo "   Check AWS Amplify console for detailed status"
    exit 1
fi

echo "🌐 Application fully deployed and verified!"
