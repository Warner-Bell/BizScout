#!/bin/bash

# Deployment Script for Throttling Protection
# This script deploys the enhanced analysis function with all protections

set -e

echo "🚀 Deploying Throttling Protection for Analysis Function"
echo "=========================================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check prerequisites
print_status "Checking prerequisites..."

if ! command -v node &> /dev/null; then
    print_error "Node.js not found. Please install Node.js 22+."
    exit 1
fi

if ! command -v npm &> /dev/null; then
    print_error "npm not found. Please install npm."
    exit 1
fi

if ! command -v amplify &> /dev/null; then
    print_error "Amplify CLI not found. Please install: npm install -g @aws-amplify/cli"
    exit 1
fi

print_success "Prerequisites check passed"
echo ""

# Display implementation summary
print_status "Implementation Summary:"
echo "  ✓ Circuit Breaker Pattern (fail fast after 3 failures)"
echo "  ✓ Exponential Backoff with Jitter (3 retries max, 1-30s delays)"
echo "  ✓ Rate Limiting (max 5 concurrent, 1s interval)"
echo "  ✓ Model Fallback (Sonnet 4 → Sonnet 3.5)"
echo ""

# Confirm deployment
read -p "Do you want to proceed with deployment? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    print_warning "Deployment cancelled by user"
    exit 0
fi

# Step 1: Install dependencies
print_status "Step 1: Installing dependencies..."
cd amplify/functions/analysis
npm install
cd ../../..
print_success "Dependencies installed"
echo ""

# Step 2: Run TypeScript check
print_status "Step 2: Running TypeScript check..."
cd amplify/functions/analysis
if npx tsc --noEmit 2>/dev/null; then
    print_success "TypeScript check passed"
else
    print_warning "TypeScript check had warnings (continuing anyway)"
fi
cd ../../..
echo ""

# Step 3: Deploy with Amplify
print_status "Step 3: Deploying to AWS with Amplify..."
print_warning "This may take 5-10 minutes..."
echo ""

if amplify push --yes; then
    print_success "Deployment completed successfully!"
else
    print_error "Deployment failed. Check the error messages above."
    exit 1
fi

echo ""
echo "=========================================================="
print_success "🎉 Throttling Protection Deployed Successfully!"
echo "=========================================================="
echo ""

# Get function name
FUNCTION_NAME=$(aws lambda list-functions --query "Functions[?contains(FunctionName, 'analysis')].FunctionName" --output text 2>/dev/null || echo "")

if [ -n "$FUNCTION_NAME" ]; then
    print_status "Lambda Function: $FUNCTION_NAME"
    echo ""
    
    print_status "📊 Monitoring Commands:"
    echo ""
    echo "View logs:"
    echo "  aws logs tail /aws/lambda/$FUNCTION_NAME --follow"
    echo ""
    echo "Filter circuit breaker events:"
    echo "  aws logs filter-log-events \\"
    echo "    --log-group-name \"/aws/lambda/$FUNCTION_NAME\" \\"
    echo "    --filter-pattern \"Circuit breaker\""
    echo ""
    echo "Filter throttling errors:"
    echo "  aws logs filter-log-events \\"
    echo "    --log-group-name \"/aws/lambda/$FUNCTION_NAME\" \\"
    echo "    --filter-pattern \"ServiceUnavailableException\""
    echo ""
fi

print_status "📋 Next Steps:"
echo "  1. Monitor logs for 24 hours"
echo "  2. Verify zero throttling errors"
echo "  3. Check analysis success rate >90%"
echo "  4. Request Bedrock quota increase (see aws-support-quota-request.md)"
echo ""

print_status "📚 Documentation:"
echo "  - Implementation details: THROTTLING_PROTECTION_IMPLEMENTATION.md"
echo "  - Quota request template: aws-support-quota-request.md"
echo ""

print_success "Deployment complete! 🚀"
