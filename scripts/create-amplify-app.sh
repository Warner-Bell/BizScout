#!/bin/bash

# Amplify Gen 2 App Creation with GitHub CI/CD Integration
# Automates the complete setup of Amplify app connected to GitHub repository
# Usage: ./create-amplify-app.sh [app-name] [repo-url] [branch]

set -e

echo "🚀 Amplify Gen 2 App Creation with GitHub Integration"
echo "====================================================="

# Configuration - can be overridden by environment variables or arguments
GITHUB_TOKEN="${GITHUB_TOKEN:-}"
GITHUB_USER="${GITHUB_USER:-}"
DEFAULT_APP_NAME="BizScout"
DEFAULT_REPO_URL="https://github.com/Tech-Star1/BizScout"
DEFAULT_BRANCH="main"
DEFAULT_REGION="us-east-1"

# Script arguments with defaults
APP_NAME="${1:-$DEFAULT_APP_NAME}"
REPO_URL="${2:-$DEFAULT_REPO_URL}"
BRANCH="${3:-$DEFAULT_BRANCH}"
REGION="${AWS_DEFAULT_REGION:-$DEFAULT_REGION}"

echo "📋 Configuration:"
echo "   App Name: $APP_NAME"
echo "   Repository: $REPO_URL"
echo "   Branch: $BRANCH"
echo "   Region: $REGION"
echo ""

# Validation
if [ -z "$GITHUB_TOKEN" ]; then
    echo "❌ GITHUB_TOKEN environment variable is required"
    echo "💡 Get a token from: https://github.com/settings/tokens"
    echo "💡 Required scopes: repo, admin:repo_hook"
    echo ""
    echo "Set it with: export GITHUB_TOKEN=your_token_here"
    exit 1
fi

# Validate GitHub token
echo "🔍 Validating GitHub token..."
TOKEN_RESPONSE=$(curl -s -H "Authorization: token $GITHUB_TOKEN" https://api.github.com/user)
TOKEN_VALID=$(echo "$TOKEN_RESPONSE" | jq -r '.login // empty')

if [ -z "$TOKEN_VALID" ]; then
    echo "❌ Invalid GitHub token"
    echo "Error: $(echo "$TOKEN_RESPONSE" | jq -r '.message // "Unknown error"')"
    exit 1
fi

GITHUB_USER="${GITHUB_USER:-$TOKEN_VALID}"
echo "✅ GitHub token valid for user: $GITHUB_USER"

# Check if repository exists and is accessible
echo "🔍 Verifying repository access..."
REPO_NAME=$(echo "$REPO_URL" | sed 's/.*github.com\///' | sed 's/\.git$//')
REPO_CHECK=$(curl -s -H "Authorization: token $GITHUB_TOKEN" \
    "https://api.github.com/repos/$REPO_NAME" | jq -r '.id // empty')

if [ -z "$REPO_CHECK" ]; then
    echo "❌ Cannot access repository: $REPO_NAME"
    echo "💡 Make sure the repository exists and your token has access"
    exit 1
fi

echo "✅ Repository accessible: $REPO_NAME"

# Check if branch exists
echo "🔍 Checking if branch exists..."
BRANCH_CHECK=$(curl -s -H "Authorization: token $GITHUB_TOKEN" \
    "https://api.github.com/repos/$REPO_NAME/branches/$BRANCH" | jq -r '.name // empty')

if [ -z "$BRANCH_CHECK" ]; then
    echo "❌ Branch '$BRANCH' does not exist in repository"
    echo "💡 Available branches:"
    curl -s -H "Authorization: token $GITHUB_TOKEN" \
        "https://api.github.com/repos/$REPO_NAME/branches" | jq -r '.[].name' | sed 's/^/   - /'
    exit 1
fi

echo "✅ Branch '$BRANCH' exists"

# Check if Amplify app already exists
echo "🔍 Checking for existing Amplify apps..."
EXISTING_APP=$(aws amplify list-apps --region "$REGION" \
    --query "apps[?name=='$APP_NAME'].appId" --output text)

if [ -n "$EXISTING_APP" ] && [ "$EXISTING_APP" != "None" ]; then
    echo "⚠️  Amplify app '$APP_NAME' already exists (ID: $EXISTING_APP)"
    read -p "Do you want to delete and recreate it? (y/N): " RECREATE
    
    if [[ "$RECREATE" == "y" || "$RECREATE" == "Y" ]]; then
        echo "🗑️  Deleting existing app..."
        aws amplify delete-app --app-id "$EXISTING_APP" --region "$REGION"
        echo "✅ Existing app deleted"
        sleep 5  # Wait for deletion to complete
    else
        echo "❌ Operation cancelled"
        exit 1
    fi
fi

# Create Amplify app with GitHub connection
echo "🚀 Creating Amplify Gen 2 app..."

CREATE_RESPONSE=$(aws amplify create-app \
    --name "$APP_NAME" \
    --repository "$REPO_URL" \
    --oauth-token "$GITHUB_TOKEN" \
    --platform WEB_COMPUTE \
    --region "$REGION" \
    --enable-branch-auto-build \
    --enable-branch-auto-deletion \
    --iam-service-role-arn "" \
    2>&1)

if [ $? -ne 0 ]; then
    echo "❌ Failed to create Amplify app"
    echo "Error: $CREATE_RESPONSE"
    exit 1
fi

APP_ID=$(echo "$CREATE_RESPONSE" | jq -r '.app.appId')
APP_ARN=$(echo "$CREATE_RESPONSE" | jq -r '.app.appArn')
DEFAULT_DOMAIN=$(echo "$CREATE_RESPONSE" | jq -r '.app.defaultDomain')

if [ -z "$APP_ID" ] || [ "$APP_ID" = "null" ]; then
    echo "❌ Failed to get app ID from response"
    echo "Response: $CREATE_RESPONSE"
    exit 1
fi

echo "✅ Amplify app created successfully!"
echo "   App ID: $APP_ID"
echo "   ARN: $APP_ARN"
echo "   Default Domain: $DEFAULT_DOMAIN"

# Create and configure branch
echo "🌿 Creating branch connection..."

BRANCH_RESPONSE=$(aws amplify create-branch \
    --app-id "$APP_ID" \
    --branch-name "$BRANCH" \
    --enable-auto-build \
    --enable-pull-request-preview \
    --region "$REGION" \
    2>&1)

if [ $? -ne 0 ]; then
    echo "⚠️  Failed to create branch (app created but branch setup failed)"
    echo "Error: $BRANCH_RESPONSE"
    echo "💡 You can manually add the branch in the Amplify Console"
else
    echo "✅ Branch '$BRANCH' connected and configured"
fi

# Configure build settings (ensure amplify.yml is used)
echo "⚙️  Configuring build settings..."

BUILD_SPEC=$(cat << 'EOF'
version: 1
backend:
  phases:
    build:
      commands:
        - npm ci
        - npx ampx pipeline-deploy --branch $AWS_BRANCH --app-id $AWS_APP_ID
frontend:
  phases:
    preBuild:
      commands:
        - npm ci
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: dist
    files:
      - '**/*'
  cache:
    paths:
      - node_modules/**/*
EOF
)

aws amplify update-app \
    --app-id "$APP_ID" \
    --region "$REGION" \
    --build-spec "$BUILD_SPEC" \
    --enable-branch-auto-build \
    --enable-branch-auto-deletion \
    >/dev/null 2>&1

echo "✅ Build settings configured"

# Update local deployment configuration
echo "📝 Updating local deployment configuration..."

CONFIG_FILE="config/deployment.json"
if [ -f "$CONFIG_FILE" ]; then
    # Update the development environment configuration
    jq --arg appId "$APP_ID" \
       --arg domain "$DEFAULT_DOMAIN" \
       --arg region "$REGION" \
       --arg branch "$BRANCH" \
       '.development.appId = $appId | 
        .development.domain = $domain | 
        .development.region = $region | 
        .development.branch = $branch' \
       "$CONFIG_FILE" > "${CONFIG_FILE}.tmp" && mv "${CONFIG_FILE}.tmp" "$CONFIG_FILE"
    
    echo "✅ Updated $CONFIG_FILE with app details"
else
    echo "⚠️  Config file not found, creating new one..."
    mkdir -p config
    cat > "$CONFIG_FILE" << EOF
{
  "development": {
    "appId": "$APP_ID",
    "branch": "$BRANCH",
    "region": "$REGION",
    "domain": "$DEFAULT_DOMAIN",
    "expectedResources": {
      "lambdaCount": 4,
      "tableCount": 6,
      "cognitoCount": 1,
      "appsyncCount": 1,
      "s3Count": 1
    },
    "timeouts": {
      "deploymentWait": 600,
      "stackDeletion": 600
    }
  }
}
EOF
    echo "✅ Created $CONFIG_FILE"
fi

# Trigger initial deployment
echo "🚀 Triggering initial deployment..."

START_JOB_RESPONSE=$(aws amplify start-job \
    --app-id "$APP_ID" \
    --branch-name "$BRANCH" \
    --job-type RELEASE \
    --region "$REGION" \
    2>&1)

if [ $? -eq 0 ]; then
    JOB_ID=$(echo "$START_JOB_RESPONSE" | jq -r '.jobSummary.jobId')
    echo "✅ Deployment started (Job ID: $JOB_ID)"
    echo "⏳ Deployment typically takes 5-10 minutes..."
else
    echo "⚠️  Could not trigger automatic deployment"
    echo "💡 Push to the '$BRANCH' branch to trigger deployment"
fi

# Set up webhook for GitHub (optional but recommended)
echo "🔗 Setting up GitHub webhook..."

WEBHOOK_RESPONSE=$(aws amplify create-webhook \
    --app-id "$APP_ID" \
    --branch-name "$BRANCH" \
    --region "$REGION" \
    2>&1)

if [ $? -eq 0 ]; then
    WEBHOOK_URL=$(echo "$WEBHOOK_RESPONSE" | jq -r '.webhook.webhookUrl')
    echo "✅ Webhook created: $WEBHOOK_URL"
else
    echo "⚠️  Webhook creation skipped (not critical)"
fi

# Display summary
echo ""
echo "🎉 Amplify Gen 2 App Setup Complete!"
echo "===================================="
echo ""
echo "📋 App Details:"
echo "   Name: $APP_NAME"
echo "   App ID: $APP_ID"
echo "   Region: $REGION"
echo "   Branch: $BRANCH"
echo ""
echo "🌐 URLs:"
echo "   App URL: https://$BRANCH.$APP_ID.amplifyapp.com"
echo "   Console: https://console.aws.amazon.com/amplify/home?region=$REGION#/$APP_ID"
echo ""
echo "📝 Configuration:"
echo "   Local config updated: $CONFIG_FILE"
echo "   Build spec: Using amplify.yml from repository"
echo ""
echo "🔄 CI/CD Workflow:"
echo "   ✅ Automatic deployments enabled on push to '$BRANCH'"
echo "   ✅ Pull request previews enabled"
echo "   ✅ Branch auto-deletion enabled"
echo ""
echo "📋 Next Steps:"
echo "   1. Monitor deployment: aws amplify list-jobs --app-id $APP_ID --branch-name $BRANCH"
echo "   2. View logs in Amplify Console"
echo "   3. Push to '$BRANCH' branch to trigger deployments"
echo "   4. Run 'npm run verify' to check deployment status"
echo ""
echo "💡 Useful Commands:"
echo "   npm run verify          # Verify deployment status"
echo "   npm run update-config   # Refresh local configuration"
echo "   npm run deploy          # Deploy via git push"
echo ""

# Save app details to a file for reference
APP_INFO_FILE=".amplify-app-info.json"
cat > "$APP_INFO_FILE" << EOF
{
  "appId": "$APP_ID",
  "appName": "$APP_NAME",
  "region": "$REGION",
  "branch": "$BRANCH",
  "defaultDomain": "$DEFAULT_DOMAIN",
  "repository": "$REPO_URL",
  "createdAt": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
  "consoleUrl": "https://console.aws.amazon.com/amplify/home?region=$REGION#/$APP_ID",
  "appUrl": "https://$BRANCH.$APP_ID.amplifyapp.com"
}
EOF

echo "📄 App details saved to: $APP_INFO_FILE"
echo ""
echo "✅ Setup complete! Your Amplify Gen 2 app is ready for CI/CD deployments."
