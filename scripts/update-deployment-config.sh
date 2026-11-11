#!/bin/bash

# Update deployment configuration with current Amplify app details
# Usage: ./update-deployment-config.sh [environment]

ENVIRONMENT=${1:-development}
CONFIG_FILE="config/deployment.json"

echo "🔧 Updating deployment configuration for $ENVIRONMENT..."

# Create config directory if it doesn't exist
mkdir -p config

# Get current Amplify app details
echo "📋 Detecting Amplify app configuration..."

# Try to get app ID from amplify_outputs.json first
if [ -f "amplify_outputs.json" ]; then
    APP_ID=$(jq -r '.custom.appId // empty' amplify_outputs.json 2>/dev/null)
    if [ -z "$APP_ID" ]; then
        # Extract from GraphQL endpoint if available
        GRAPHQL_URL=$(jq -r '.data.url // empty' amplify_outputs.json 2>/dev/null)
        if [ -n "$GRAPHQL_URL" ]; then
            APP_ID=$(echo "$GRAPHQL_URL" | grep -o 'amplify-[a-z0-9]*' | sed 's/amplify-//')
        fi
    fi
fi

# If still no app ID, try AWS CLI
if [ -z "$APP_ID" ]; then
    echo "📱 Searching for Amplify apps..."
    APP_ID=$(aws amplify list-apps --query "apps[?name=='BizScout' || contains(name, 'bizscout') || contains(name, 'BizScout')].appId" --output text | head -1)
fi

if [ -z "$APP_ID" ] || [ "$APP_ID" = "None" ]; then
    echo "❌ No Amplify app found. Please deploy first or provide app ID manually."
    exit 1
fi

# Get app details
APP_DETAILS=$(aws amplify get-app --app-id "$APP_ID" 2>/dev/null)
if [ $? -ne 0 ]; then
    echo "❌ Failed to get app details for $APP_ID"
    exit 1
fi

DOMAIN=$(echo "$APP_DETAILS" | jq -r '.app.defaultDomain')
REGION=$(aws configure get region || echo "us-east-1")

echo "✅ Found Amplify app:"
echo "   App ID: $APP_ID"
echo "   Domain: $DOMAIN"
echo "   Region: $REGION"

# Update configuration file
if [ ! -f "$CONFIG_FILE" ]; then
    echo '{"development": {}, "production": {}}' > "$CONFIG_FILE"
fi

# Update the specific environment
jq --arg env "$ENVIRONMENT" --arg appId "$APP_ID" --arg domain "$DOMAIN" --arg region "$REGION" \
   '.[$env] = {
     "appId": $appId,
     "branch": "main",
     "region": $region,
     "domain": $domain,
     "expectedResources": {
       "lambdaCount": 4,
       "tableCount": 6,
       "cognitoCount": 1,
       "appsyncCount": 1,
       "s3Count": 1
     },
     "timeouts": {
       "deploymentWait": (if $env == "production" then 900 else 600 end),
       "stackDeletion": (if $env == "production" then 900 else 600 end)
     }
   }' "$CONFIG_FILE" > "${CONFIG_FILE}.tmp" && mv "${CONFIG_FILE}.tmp" "$CONFIG_FILE"

echo "✅ Configuration updated in $CONFIG_FILE"
echo "📋 Current $ENVIRONMENT configuration:"
jq ".${ENVIRONMENT}" "$CONFIG_FILE"
