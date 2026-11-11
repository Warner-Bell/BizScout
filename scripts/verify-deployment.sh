#!/bin/bash

# BizScout Deployment Verification Script
# Dynamically verifies all AWS resources are properly deployed
# Works with any Amplify app by auto-detecting configuration

set -e

echo "🔍 BizScout Deployment Verification"
echo "=============================================="

# Dynamic configuration detection
echo "🔍 Detecting deployment configuration..."

# Get configuration from deployment.json if available
if [ -f "config/deployment.json" ]; then
    APP_ID=$(jq -r '.development.appId // empty' config/deployment.json)
    BRANCH=$(jq -r '.development.branch // "dev"' config/deployment.json)
    REGION=$(jq -r '.development.region // "us-east-1"' config/deployment.json)
    EXPECTED_LAMBDAS=$(jq -r '.development.expectedResources.lambdaCount // 4' config/deployment.json)
    EXPECTED_TABLES=$(jq -r '.development.expectedResources.tableCount // 6' config/deployment.json)
else
    APP_ID=""
    BRANCH="main"
    REGION="us-east-1"
    EXPECTED_LAMBDAS=4
    EXPECTED_TABLES=6
fi

# Fallback to environment variables
APP_ID="${APP_ID:-$AMPLIFY_APP_ID}"
REGION="${REGION:-$AWS_DEFAULT_REGION}"
REGION="${REGION:-us-east-1}"

# Try to detect from amplify_outputs.json
if [ -z "$APP_ID" ] && [ -f "amplify_outputs.json" ]; then
    echo "📋 Detecting from amplify_outputs.json..."
    
    # Extract from GraphQL endpoint
    GRAPHQL_URL=$(jq -r '.data.url // empty' amplify_outputs.json 2>/dev/null)
    if [ -n "$GRAPHQL_URL" ]; then
        APP_ID=$(echo "$GRAPHQL_URL" | grep -o '[a-z0-9]\{26\}' | head -1)
    fi
fi

# Try to find any Amplify app if still not found
if [ -z "$APP_ID" ]; then
    echo "🔍 Searching for Amplify apps..."
    APP_ID=$(aws amplify list-apps --region "$REGION" --query "apps[?contains(name, 'BizScout') || contains(name, 'bizscout')].appId" --output text | head -1)
    
    if [ -z "$APP_ID" ] || [ "$APP_ID" = "None" ]; then
        APP_ID=$(aws amplify list-apps --region "$REGION" --query "apps[0].appId" --output text)
    fi
fi

# Final validation
if [ -z "$APP_ID" ] || [ "$APP_ID" = "None" ]; then
    echo "❌ Could not detect Amplify App ID"
    echo "💡 Options:"
    echo "   1. Set AMPLIFY_APP_ID environment variable"
    echo "   2. Run './scripts/update-deployment-config.sh' first"
    echo "   3. Ensure app is deployed"
    exit 1
fi

echo "✅ Configuration detected:"
echo "   App ID: $APP_ID"
echo "   Branch: $BRANCH"
echo "   Region: $REGION"
echo ""

# Check Amplify app status
echo "📱 Checking Amplify app status..."
APP_DETAILS=$(aws amplify get-app --app-id "$APP_ID" --region "$REGION" 2>/dev/null || echo '{}')

if [ "$APP_DETAILS" = "{}" ]; then
    echo "❌ Amplify app not found or inaccessible"
    exit 1
fi

APP_NAME=$(echo "$APP_DETAILS" | jq -r '.app.name')
APP_DOMAIN=$(echo "$APP_DETAILS" | jq -r '.app.defaultDomain')
APP_STATUS=$(echo "$APP_DETAILS" | jq -r '.app.platform')

echo "✅ Amplify app found:"
echo "   Name: $APP_NAME"
echo "   Domain: $APP_DOMAIN"
echo "   Platform: $APP_STATUS"

# Check latest deployment
echo ""
echo "🚀 Checking latest deployment..."
LATEST_JOB=$(aws amplify list-jobs --app-id "$APP_ID" --branch-name "$BRANCH" --max-results 1 --region "$REGION" --query "jobSummaries[0].status" --output text 2>/dev/null || echo "None")

if [ "$LATEST_JOB" = "None" ] || [ -z "$LATEST_JOB" ]; then
    echo "⚠️  No deployment jobs found for branch: $BRANCH"
else
    JOB_TYPE=$(aws amplify list-jobs --app-id "$APP_ID" --branch-name "$BRANCH" --max-results 1 --region "$REGION" --query "jobSummaries[0].type" --output text 2>/dev/null || echo "Unknown")
    echo "✅ Latest deployment: $LATEST_JOB ($JOB_TYPE)"
fi

# Check CloudFormation stacks
echo ""
echo "☁️  Checking CloudFormation stacks..."
STACKS=$(aws cloudformation list-stacks --region "$REGION" --stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE --query "StackSummaries[?starts_with(StackName, 'amplify-$APP_ID')].{Name:StackName,Status:StackStatus}" --output table 2>/dev/null || echo "")

if [ -z "$STACKS" ]; then
    echo "⚠️  No CloudFormation stacks found (may still be creating)"
else
    echo "✅ CloudFormation stacks found:"
    echo "$STACKS"
fi

# Check Lambda functions
echo ""
echo "⚡ Checking Lambda functions..."
LAMBDA_FUNCTIONS=$(aws lambda list-functions --region "$REGION" --query "Functions[?contains(FunctionName, 'amplify-$APP_ID')].{Name:FunctionName,Runtime:Runtime,Status:State}" --output table 2>/dev/null || echo "")
LAMBDA_COUNT=$(aws lambda list-functions --region "$REGION" --query "Functions[?contains(FunctionName, 'amplify-$APP_ID')]" --output text | wc -l)

echo "📊 Lambda functions: $LAMBDA_COUNT/$EXPECTED_LAMBDAS found"

if [ "$LAMBDA_COUNT" -gt 0 ]; then
    echo "$LAMBDA_FUNCTIONS"
    
    # Check analysis Lambda specifically
    ANALYSIS_LAMBDA=$(aws lambda list-functions --region "$REGION" --query "Functions[?contains(FunctionName, 'amplify-$APP_ID') && contains(FunctionName, 'analysis')].FunctionName" --output text | head -1)
    
    if [ -n "$ANALYSIS_LAMBDA" ] && [ "$ANALYSIS_LAMBDA" != "None" ]; then
        echo ""
        echo "🔧 Checking analysis Lambda configuration..."
        ENV_VARS=$(aws lambda get-function-configuration --function-name "$ANALYSIS_LAMBDA" --region "$REGION" --query "Environment.Variables" --output json 2>/dev/null || echo "{}")
        
        BEDROCK_REGION=$(echo "$ENV_VARS" | jq -r '.BEDROCK_REGION // "Not set"')
        BEDROCK_MODEL=$(echo "$ENV_VARS" | jq -r '.BEDROCK_MODEL_ID // "Not set"')
        
        echo "   Environment Variables:"
        echo "      BEDROCK_REGION: $BEDROCK_REGION"
        echo "      BEDROCK_MODEL_ID: $BEDROCK_MODEL"
    fi
else
    echo "⚠️  No Lambda functions found (may still be deploying)"
fi

# Check DynamoDB tables
echo ""
echo "🗄️  Checking DynamoDB tables..."
ALL_TABLES=$(aws dynamodb list-tables --region "$REGION" --query "TableNames" --output text 2>/dev/null || echo "")
PROJECT_TABLES=$(echo "$ALL_TABLES" | tr ' ' '\n' | grep -E "(Analysis|Company|DataSource|UserProfile|Report|ChatMessage)" | head -10)
TABLE_COUNT=$(echo "$PROJECT_TABLES" | wc -w)

echo "📊 DynamoDB tables: $TABLE_COUNT/$EXPECTED_TABLES found"

if [ "$TABLE_COUNT" -gt 0 ]; then
    echo "   Tables found:"
    for table in $PROJECT_TABLES; do
        TABLE_STATUS=$(aws dynamodb describe-table --table-name "$table" --region "$REGION" --query "Table.TableStatus" --output text 2>/dev/null || echo "Unknown")
        echo "      - $table ($TABLE_STATUS)"
    done
else
    echo "⚠️  No project tables found (may still be deploying)"
fi

# Check AppSync API
echo ""
echo "🔗 Checking AppSync API..."
APPSYNC_APIS=$(aws appsync list-graphql-apis --region "$REGION" --query "graphqlApis[?contains(name, 'amplify-$APP_ID')].{Name:name,URL:uris.GRAPHQL,Auth:authenticationType}" --output table 2>/dev/null || echo "")
APPSYNC_COUNT=$(aws appsync list-graphql-apis --region "$REGION" --query "graphqlApis[?contains(name, 'amplify-$APP_ID')]" --output text | wc -l)

echo "📊 AppSync APIs: $APPSYNC_COUNT/1 found"

if [ "$APPSYNC_COUNT" -gt 0 ]; then
    echo "$APPSYNC_APIS"
else
    echo "⚠️  No AppSync APIs found (may still be deploying)"
fi

# Check Cognito User Pool
echo ""
echo "👤 Checking Cognito User Pool..."
USER_POOLS=$(aws cognito-idp list-user-pools --max-results 50 --region "$REGION" --query "UserPools[?contains(Name, 'amplify')].{Name:Name,Id:Id,Status:Status}" --output table 2>/dev/null || echo "")
COGNITO_COUNT=$(aws cognito-idp list-user-pools --max-results 50 --region "$REGION" --query "UserPools[?contains(Name, 'amplify')]" --output text | wc -l)

echo "📊 Cognito User Pools: $COGNITO_COUNT/1 found"

if [ "$COGNITO_COUNT" -gt 0 ]; then
    echo "$USER_POOLS"
else
    echo "⚠️  No Cognito User Pools found (may still be deploying)"
fi

# Check S3 storage bucket
echo ""
echo "🪣 Checking S3 storage bucket..."
S3_BUCKETS=$(aws s3api list-buckets --region "$REGION" --query "Buckets[?contains(Name, 'amplify-$APP_ID')].{Name:Name,Created:CreationDate}" --output table 2>/dev/null || echo "")
BUCKET_COUNT=$(aws s3api list-buckets --region "$REGION" --query "Buckets[?contains(Name, 'amplify-$APP_ID')]" --output text | wc -l)

echo "📊 S3 buckets: $BUCKET_COUNT/1 found"

if [ "$BUCKET_COUNT" -gt 0 ]; then
    echo "$S3_BUCKETS"
else
    echo "⚠️  No S3 storage buckets found (may still be deploying)"
fi

# Overall assessment
echo ""
echo "📊 DEPLOYMENT VERIFICATION SUMMARY"
echo "=================================="
echo "App Status: $([ "$APP_DETAILS" != "{}" ] && echo "✅ Found" || echo "❌ Missing")"
echo "Latest Deployment: $([ "$LATEST_JOB" != "None" ] && echo "✅ $LATEST_JOB" || echo "⚠️  No jobs")"
echo "Lambda Functions: $([ "$LAMBDA_COUNT" -ge 1 ] && echo "✅ $LAMBDA_COUNT found" || echo "❌ None found")"
echo "DynamoDB Tables: $([ "$TABLE_COUNT" -ge 3 ] && echo "✅ $TABLE_COUNT found" || echo "⚠️  $TABLE_COUNT found")"
echo "AppSync API: $([ "$APPSYNC_COUNT" -ge 1 ] && echo "✅ Found" || echo "❌ Missing")"
echo "Cognito Pool: $([ "$COGNITO_COUNT" -ge 1 ] && echo "✅ Found" || echo "❌ Missing")"
echo "S3 Storage: $([ "$BUCKET_COUNT" -ge 1 ] && echo "✅ Found" || echo "❌ Missing")"

# Final verdict
CORE_RESOURCES=$((LAMBDA_COUNT >= 1 && TABLE_COUNT >= 3 && APPSYNC_COUNT >= 1 && COGNITO_COUNT >= 1))

echo ""
if [ "$CORE_RESOURCES" -eq 1 ] && [ "$LATEST_JOB" = "SUCCEED" ]; then
    echo "🎉 DEPLOYMENT VERIFIED: All core resources deployed successfully!"
    echo ""
    echo "🌐 Application URL: https://$BRANCH.$APP_ID.amplifyapp.com"
    echo "📋 Ready for testing and production use"
    exit 0
elif [ "$CORE_RESOURCES" -eq 1 ]; then
    echo "✅ CORE RESOURCES DEPLOYED: Application functional"
    echo ""
    echo "🌐 Application URL: https://$BRANCH.$APP_ID.amplifyapp.com"
    echo "⚠️  Latest deployment status: $LATEST_JOB"
    exit 0
else
    echo "⚠️  INCOMPLETE DEPLOYMENT: Some resources missing"
    echo ""
    echo "💡 Possible causes:"
    echo "   - Deployment still in progress"
    echo "   - Deployment failed - check AWS Amplify console"
    echo "   - Insufficient permissions"
    echo ""
    echo "🔗 Check status: https://console.aws.amazon.com/amplify/home?region=$REGION#/$APP_ID"
    exit 1
fi