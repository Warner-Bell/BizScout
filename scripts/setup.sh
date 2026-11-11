#!/bin/bash

# BizScout Setup Script
# Complete setup for fresh deployment from scratch

set -e

echo "🚀 Setting up BizScout for deployment..."

# Check prerequisites
echo "📋 Checking prerequisites..."

# Check Git
if ! command -v git &> /dev/null; then
    echo "❌ Git is required but not installed."
    echo "💡 Install from: https://git-scm.com/downloads"
    exit 1
fi

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is required but not installed."
    echo "💡 Install from: https://nodejs.org/"
    exit 1
fi

NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 20 ]; then
    echo "⚠️  Node.js version $NODE_VERSION detected. Recommended: Node.js 22+ (Node.js 20 is end-of-life)"
fi

# Check npm
if ! command -v npm &> /dev/null; then
    echo "❌ npm is required but not installed."
    echo "💡 Usually comes with Node.js installation"
    exit 1
fi

# Check AWS CLI
if ! command -v aws &> /dev/null; then
    echo "❌ AWS CLI is required but not installed."
    echo "💡 Install from: https://aws.amazon.com/cli/"
    exit 1
fi

AWS_VERSION=$(aws --version 2>&1 | cut -d'/' -f2 | cut -d' ' -f1 | cut -d'.' -f1)
if [ "$AWS_VERSION" -lt 2 ]; then
    echo "⚠️  AWS CLI version 1.x detected. Recommended: AWS CLI 2.x"
fi

echo "✅ Prerequisites check passed"

# Check AWS credentials
echo "🔐 Checking AWS credentials..."
if ! aws sts get-caller-identity &> /dev/null; then
    echo "❌ AWS credentials not configured. Run 'aws configure' first."
    exit 1
fi

echo "✅ AWS credentials configured"

# Check and install dependencies
echo "📦 Checking dependencies..."

# Only install if node_modules missing OR package-lock.json missing
if [ ! -d "node_modules" ] || [ ! -f "package-lock.json" ]; then
    echo "📦 Missing dependencies, installing..."
    echo "⏱️  npm install starting... (will show progress)"
    npm install --verbose
    echo "✅ Dependencies installed"
elif ! npm ci --dry-run >/dev/null 2>&1; then
    # Only if package-lock.json is corrupted/mismatched
    echo "⚠️  Package-lock.json mismatch detected, fixing..."
    rm -f package-lock.json
    npm install --verbose
    echo "✅ Dependencies fixed"
else
    # Check for outdated packages only if everything exists and works
    echo "📦 Checking for outdated dependencies..."
    OUTDATED=$(npm outdated --json 2>/dev/null || echo "{}")
    if [ "$OUTDATED" != "{}" ]; then
        echo "📦 Found outdated dependencies, updating..."
        npm update --verbose
        echo "✅ Dependencies updated"
    else
        echo "✅ Dependencies are up to date - skipping install"
    fi
fi

# Check Amplify CLI
echo "🔧 Checking Amplify CLI..."
if ! npm list @aws-amplify/backend-cli >/dev/null 2>&1; then
    echo "📦 Installing Amplify CLI..."
    npm install @aws-amplify/backend-cli@latest
else
    CLI_VERSION=$(npm list @aws-amplify/backend-cli --depth=0 2>/dev/null | grep @aws-amplify/backend-cli | cut -d'@' -f3)
    echo "✅ Amplify CLI installed: $CLI_VERSION"
fi

echo "✅ Dependencies installed"

# Check environment variables
echo "🔧 Checking environment configuration..."

if [ ! -f ".env" ]; then
    echo "⚠️  .env file not found. Creating from template..."
    if [ -f ".env.example" ]; then
        cp .env.example .env
        echo "📝 Please edit .env file with your configuration"
    else
        echo "❌ .env.example not found. Please create .env manually."
        exit 1
    fi
fi

# Verify required environment variables
if ! grep -q "BEDROCK_REGION" .env || ! grep -q "BEDROCK_MODEL_ID" .env; then
    echo "❌ Required environment variables missing in .env file"
    echo "   Required: BEDROCK_REGION, BEDROCK_MODEL_ID"
    exit 1
fi

echo "✅ Environment configuration verified"

echo ""
echo "🎉 Setup completed successfully!"
echo "💡 Next steps:"
echo "   1. Edit .env file with your specific configuration"
echo "   2. Run 'npm run deploy' to deploy to AWS"


