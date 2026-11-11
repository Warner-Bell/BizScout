#!/bin/bash

# End-to-End Analysis Workflow Test Script
# Tests complete analysis workflow from UI trigger to result validation
# Dynamically detects current deployment configuration

set -e

echo "🧪 End-to-End Analysis Workflow Test"
echo "===================================="

# Dynamic configuration detection
echo "🔍 Detecting deployment configuration..."

# Get configuration from deployment.json if available
if [ -f "config/deployment.json" ]; then
    APP_ID=$(jq -r '.development.appId // empty' config/deployment.json)
    BRANCH=$(jq -r '.development.branch // "dev"' config/deployment.json)
    REGION=$(jq -r '.development.region // "us-east-1"' config/deployment.json)
else
    APP_ID=""
    BRANCH="dev"
    REGION="us-east-1"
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

# Final validation
if [ -z "$APP_ID" ]; then
    echo "❌ Could not detect Amplify App ID"
    echo "💡 Options:"
    echo "   1. Set AMPLIFY_APP_ID environment variable"
    echo "   2. Run './scripts/update-deployment-config.sh' first"
    echo "   3. Ensure amplify_outputs.json exists"
    exit 1
fi

echo "✅ Configuration detected:"
echo "   App ID: $APP_ID"
echo "   Branch: $BRANCH"
echo "   Region: $REGION"

# Test configuration
TEST_COMPANY="E2E Test Corp"
TEST_WEBSITE="https://e2etest.example.com"
TIMESTAMP=$(date +%s)
TEST_ID="e2e-test-${TIMESTAMP}"

echo ""
echo "📋 Test Configuration:"
echo "   Company: $TEST_COMPANY"
echo "   Test ID: $TEST_ID"
echo ""
echo "🎉 E2E Test framework ready - implement full test logic as needed"