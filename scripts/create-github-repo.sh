#!/bin/bash

# GitHub repository creation script with proper configuration
# Usage: ./create-github-repo.sh [repo-name] [description] [visibility]

set -e

echo "🐙 GitHub Repository Creation Script"
echo "===================================="

# Configuration - can be overridden by environment variables
GITHUB_TOKEN="${GITHUB_TOKEN:-}"
GITHUB_USER="${GITHUB_USER:-}"
DEFAULT_REPO_NAME="BizScout"
DEFAULT_DESCRIPTION="BizScout - AI-powered customer intelligence platform"
DEFAULT_VISIBILITY="private"

# Script arguments with defaults
REPO_NAME="${1:-$DEFAULT_REPO_NAME}"
REPO_DESCRIPTION="${2:-$DEFAULT_DESCRIPTION}"
REPO_VISIBILITY="${3:-$DEFAULT_VISIBILITY}"

echo "📋 Repository Configuration:"
echo "   Name: $REPO_NAME"
echo "   Description: $REPO_DESCRIPTION"
echo "   Visibility: $REPO_VISIBILITY"
echo ""

# Validation and setup
if [ -z "$GITHUB_TOKEN" ]; then
    echo "❌ GITHUB_TOKEN environment variable is required"
    echo "💡 Get a token from: https://github.com/settings/tokens"
    echo "💡 Required scopes: repo, workflow"
    echo ""
    echo "Set it with: export GITHUB_TOKEN=your_token_here"
    exit 1
fi

if [ -z "$GITHUB_USER" ]; then
    echo "🔍 Detecting GitHub username from token..."
    GITHUB_USER=$(curl -s -H "Authorization: token $GITHUB_TOKEN" \
        https://api.github.com/user | jq -r '.login // empty')
    
    if [ -z "$GITHUB_USER" ]; then
        echo "❌ Could not detect GitHub username. Please set GITHUB_USER environment variable"
        exit 1
    fi
    
    echo "✅ Detected GitHub user: $GITHUB_USER"
fi

# Validate visibility
if [[ "$REPO_VISIBILITY" != "public" && "$REPO_VISIBILITY" != "private" ]]; then
    echo "❌ Visibility must be 'public' or 'private'"
    exit 1
fi

# Check if repository already exists
echo "🔍 Checking if repository already exists..."
REPO_EXISTS=$(curl -s -H "Authorization: token $GITHUB_TOKEN" \
    "https://api.github.com/repos/$GITHUB_USER/$REPO_NAME" | jq -r '.id // empty')

if [ -n "$REPO_EXISTS" ]; then
    echo "⚠️  Repository $GITHUB_USER/$REPO_NAME already exists"
    echo "🌐 URL: https://github.com/$GITHUB_USER/$REPO_NAME"
    
    read -p "Do you want to continue anyway? (y/N): " CONTINUE
    if [[ "$CONTINUE" != "y" && "$CONTINUE" != "Y" ]]; then
        echo "❌ Operation cancelled"
        exit 1
    fi
else
    echo "✅ Repository name available"
fi

# Create repository using GitHub API
echo "🚀 Creating repository..."

REPO_DATA=$(cat << EOF
{
  "name": "$REPO_NAME",
  "description": "$REPO_DESCRIPTION",
  "private": $([ "$REPO_VISIBILITY" = "private" ] && echo "true" || echo "false"),
  "has_issues": true,
  "has_projects": true,
  "has_wiki": false,
  "auto_init": false,
  "gitignore_template": "Node",
  "license_template": "mit"
}
EOF
)

RESPONSE=$(curl -s -X POST \
    -H "Authorization: token $GITHUB_TOKEN" \
    -H "Accept: application/vnd.github.v3+json" \
    -H "Content-Type: application/json" \
    https://api.github.com/user/repos \
    -d "$REPO_DATA")

# Check if creation was successful
REPO_URL=$(echo "$RESPONSE" | jq -r '.html_url // empty')
if [ -z "$REPO_URL" ]; then
    echo "❌ Failed to create repository"
    echo "Error response:"
    echo "$RESPONSE" | jq -r '.message // "Unknown error"'
    exit 1
fi

echo "✅ Repository created successfully!"
echo "🌐 URL: $REPO_URL"

# Set up local git remote if we're in a git repository
if [ -d ".git" ]; then
    echo ""
    echo "🔗 Setting up git remote..."
    
    # Check if origin already exists
    if git remote get-url origin >/dev/null 2>&1; then
        echo "⚠️  Remote 'origin' already exists"
        CURRENT_ORIGIN=$(git remote get-url origin)
        echo "   Current: $CURRENT_ORIGIN"
        echo "   New: $REPO_URL.git"
        
        read -p "Replace existing remote? (y/N): " REPLACE
        if [[ "$REPLACE" == "y" || "$REPLACE" == "Y" ]]; then
            git remote set-url origin "$REPO_URL.git"
            echo "✅ Remote 'origin' updated"
        fi
    else
        git remote add origin "$REPO_URL.git"
        echo "✅ Remote 'origin' added"
    fi
    
    # Offer to push current branch
    CURRENT_BRANCH=$(git branch --show-current 2>/dev/null || echo "")
    if [ -n "$CURRENT_BRANCH" ]; then
        echo ""
        read -p "Push current branch '$CURRENT_BRANCH' to GitHub? (y/N): " PUSH
        if [[ "$PUSH" == "y" || "$PUSH" == "Y" ]]; then
            echo "📤 Pushing to GitHub..."
            git push -u origin "$CURRENT_BRANCH"
            echo "✅ Code pushed to GitHub"
        fi
    fi
else
    echo ""
    echo "💡 To connect this directory to the repository:"
    echo "   git init"
    echo "   git remote add origin $REPO_URL.git"
    echo "   git add ."
    echo "   git commit -m 'Initial commit'"
    echo "   git push -u origin main"
fi

echo ""
echo "🎉 GitHub repository setup completed!"
echo "📋 Next steps:"
echo "   1. Visit: $REPO_URL"
echo "   2. Configure repository settings as needed"
echo "   3. Set up branch protection rules"
echo "   4. Add collaborators if needed"