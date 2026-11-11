# 🚀 BizScout - Scripts Directory

This directory contains all deployment, testing, and management scripts for the BizScout. Each script is designed to handle a specific aspect of the application lifecycle with proper error handling and user guidance.

## 📋 Script Overview

| Script                        | Purpose                                           | npm Command              | Status              |
| ----------------------------- | ------------------------------------------------- | ------------------------ | ------------------- |
| `setup.sh`                    | Initial project setup and dependency installation | `npm run setup`          | ✅ Production Ready |
| `clean-install.sh`            | Clean installation for fresh deployments          | `npm run clean-install`  | ✅ Production Ready |
| `deploy.sh`                   | Deploy application to AWS Amplify                 | `npm run deploy`         | ✅ Production Ready |
| `teardown.sh`                 | Complete AWS resource cleanup                     | `npm run teardown`       | ✅ Production Ready |
| `update-deployment-config.sh` | Update deployment configuration                   | `npm run update-config`  | ✅ Production Ready |
| `create-github-repo.sh`       | Create and configure GitHub repository            | `npm run create-repo`    | ✅ Production Ready |
| `create-amplify-app.sh`       | Create Amplify app with GitHub CI/CD              | `npm run create-amplify` | ✅ Production Ready |
| `test-e2e.sh`                 | End-to-end workflow testing                       | `npm run test:e2e`       | ✅ Production Ready |
| `verify-deployment.sh`        | Verify deployment status and resources            | `npm run verify`         | ✅ Production Ready |

---

## 🔧 Script Details

### 1. `setup.sh` - Project Setup

**Purpose:** Complete initial setup for fresh deployment from scratch.

**Usage:**

```bash
npm run setup
# or
./scripts/setup.sh
```

**What it does:**

- ✅ Validates prerequisites (Git, Node.js, npm, AWS CLI)
- ✅ Checks AWS credentials configuration
- ✅ Installs/updates project dependencies intelligently
- ✅ Verifies environment configuration (.env file)
- ✅ Installs Amplify CLI if needed

**Success Indicators:**

- All prerequisite checks pass with ✅
- Dependencies installed/updated successfully
- Environment configuration verified
- Completion message with next steps

**Troubleshooting:**

- **❌ Prerequisites missing:** Install required tools (links provided in output)
- **❌ AWS credentials not configured:** Run `aws configure`
- **❌ .env file issues:** Check .env.example for required variables

---

### 2. `clean-install.sh` - Clean Installation

**Purpose:** Remove conflicting files for fresh deployment (does NOT install dependencies).

**Usage:**

```bash
npm run clean-install
# or
./scripts/clean-install.sh
```

**What it does:**

- 🗑️ Removes `node_modules` directory safely
- 🗑️ Removes `package-lock.json`
- 🧽 Cleans npm cache
- 🔄 Resets `amplify_outputs.json`

**Success Indicators:**

- All cleanup operations complete with ✅
- "Clean completed - ready for setup and deployment!" message

**When to use:**

- Before fresh deployment
- When dependency conflicts occur
- When switching between environments

---

### 3. `deploy.sh` - Application Deployment

**Purpose:** Deploy application to AWS Amplify with comprehensive verification.

**Usage:**

```bash
npm run deploy
# or
./scripts/deploy.sh
```

**What it does:**

- 📋 Detects app configuration from `config/deployment.json`
- 🔍 Runs code quality checks (linting)
- 📝 Commits and pushes changes to deployment branch
- ⏳ Monitors deployment progress
- 🔍 Verifies all AWS resources are deployed correctly
- 📊 Provides comprehensive deployment summary

**Success Indicators:**

- Code quality checks pass ✅
- Git operations successful ✅
- Deployment completes with "SUCCEED" status
- All expected resources verified (Lambdas, DynamoDB, etc.)
- "🎉 Complete deployment verified!" message

**Configuration:**
The script uses `config/deployment.json` or environment variables:

```json
{
  "development": {
    "appId": "your-app-id",
    "branch": "dev",
    "region": "us-east-1",
    "expectedResources": {
      "lambdaCount": 3,
      "tableCount": 5
    }
  }
}
```

**Troubleshooting:**

- **❌ Linting failed:** Fix code quality issues before deploying
- **❌ Git operations failed:** Check branch permissions and remote setup
- **❌ Deployment timeout:** Check AWS Amplify console for detailed status
- **⚠️ Incomplete resources:** Deployment may still be in progress

---

### 4. `teardown.sh` - Complete Resource Cleanup

**Purpose:** Permanently delete ALL AWS resources for the project.

**⚠️ WARNING:** This script permanently deletes all AWS resources. Use with extreme caution.

**Usage:**

```bash
npm run teardown
# or
./scripts/teardown.sh
```

**Safety Features:**

- Requires typing "DELETE" to confirm
- Shows exactly what will be deleted
- Comprehensive cleanup of all resource types

**What it deletes** (scoped to this app id by stack membership, never by name match):

- 🗑 Amplify app and all branches
- 🗑 Every `amplify-<appId>-*` CloudFormation stack (Lambda functions, AppSync API, roles)
- 🗑 DynamoDB tables, S3 buckets (all versions), Cognito user and identity pools, and log groups
  that those stacks retain after deletion
- 🗑 Local deployment files

It records what the stacks contain before deleting anything, then sweeps and exits non-zero
if anything recorded is still present. Not yet run end to end against a live deployment.

**Success Indicators:**

- All prerequisite checks pass with ✅
- Dependencies installed/updated successfully
- Environment configuration verified
- Completion message with next steps

**Troubleshooting:**

- **❌ Prerequisites missing:** Install required tools (links provided in output)
- **❌ AWS credentials not configured:** Run `aws configure`
- **❌ .env file issues:** Check .env.example for required variables

---

### 2. `clean-install.sh` - Clean Installation

**Purpose:** Remove conflicting files for fresh deployment (does NOT install dependencies).

**Usage:**

```bash
npm run clean-install
# or
./scripts/clean-install.sh
```

**What it does:**

- 🗑️ Removes `node_modules` directory safely
- 🗑️ Removes `package-lock.json`
- 🧽 Cleans npm cache
- 🔄 Resets `amplify_outputs.json`

**Success Indicators:**

- All cleanup operations complete with ✅
- "Clean completed - ready for setup and deployment!" message

**When to use:**

- Before fresh deployment
- When dependency conflicts occur
- When switching between environments

---

### 3. `deploy.sh` - Application Deployment

**Purpose:** Deploy application to AWS Amplify with comprehensive verification.

**Usage:**

```bash
npm run deploy
# or
./scripts/deploy.sh
```

**What it does:**

- 📋 Detects app configuration from `config/deployment.json`
- 🔍 Runs code quality checks (linting)
- 📝 Commits and pushes changes to deployment branch
- ⏳ Monitors deployment progress
- 🔍 Verifies all AWS resources are deployed correctly
- 📊 Provides comprehensive deployment summary

**Success Indicators:**

- Code quality checks pass ✅
- Git operations successful ✅
- Deployment completes with "SUCCEED" status
- All expected resources verified (Lambdas, DynamoDB, etc.)
- "🎉 Complete deployment verified!" message

**Configuration:**
The script uses `config/deployment.json` or environment variables:

```json
{
  "development": {
    "appId": "your-app-id",
    "branch": "dev",
    "region": "us-east-1",
    "expectedResources": {
      "lambdaCount": 3,
      "tableCount": 5
    }
  }
}
```

**Troubleshooting:**

- **❌ Linting failed:** Fix code quality issues before deploying
- **❌ Git operations failed:** Check branch permissions and remote setup
- **❌ Deployment timeout:** Check AWS Amplify console for detailed status
- **⚠️ Incomplete resources:** Deployment may still be in progress

---

### 4. `teardown.sh` - Complete Resource Cleanup

**Purpose:** Permanently delete ALL AWS resources for the project.

**⚠️ WARNING:** This script permanently deletes all AWS resources. Use with extreme caution.

**Usage:**

```bash
npm run teardown
# or
./scripts/teardown.sh
```

**Safety Features:**

- Requires typing "DELETE" to confirm
- Shows exactly what will be deleted
- Comprehensive cleanup of all resource types

**What it deletes:**

- 🗑️ Amplify app and all branches
- 🗑️ CloudFormation stacks
- 🗑️ Lambda functions
- 🗑️ DynamoDB tables
- 🗑️ S3 buckets (emptied first)
- 🗑️ Cognito User Pools
- 🗑️ AppSync APIs
- 🗑️ Local deployment files

**Success Indicators:**

- All resource types show ✅ deleted or ⚠️ not found
- "🎉 Complete teardown finished: 0 resources left" message (exit 0)
- Summary of all deleted resources

---

### 5. `update-deployment-config.sh` - Configuration Management

**Purpose:** Update deployment configuration with current Amplify app details.

**Usage:**

```bash
npm run update-config
# or
./scripts/update-deployment-config.sh [environment]
```

**What it does:**

- 🔍 Auto-detects current Amplify app ID
- 📋 Retrieves app details from AWS
- 📝 Updates `config/deployment.json`
- ✅ Validates configuration

**Success Indicators:**

- App ID detected successfully ✅
- Configuration file updated ✅
- Current configuration displayed

**When to use:**

- After initial deployment
- When switching between environments
- Before running other scripts that need app configuration

---

### 6. `create-github-repo.sh` - GitHub Repository Setup

**Purpose:** Create and configure GitHub repository with proper settings.

**Prerequisites:**

```bash
export GITHUB_TOKEN="your_github_token_here"
export GITHUB_USER="your_username"  # Optional - auto-detected
```

**Usage:**

```bash
npm run create-repo
# or
./scripts/create-github-repo.sh [repo-name] [description] [visibility]
```

**Examples:**

```bash
# Use defaults
npm run create-repo

# Custom repository
./scripts/create-github-repo.sh "my-bizscout-app" "Custom BizScout deployment" "private"
```

**What it does:**

- 🔍 Validates GitHub token and permissions
- 🐙 Creates repository with proper settings
- 🔗 Sets up local git remote
- 📤 Optionally pushes current code

**Success Indicators:**

- Repository created successfully ✅
- Git remote configured ✅
- Repository URL provided

**Troubleshooting:**

- **❌ Token invalid:** Get new token from GitHub Settings → Developer settings → Personal access tokens
- **❌ Repository exists:** Script will ask if you want to continue
- **Required scopes:** `repo`, `workflow`

---

### 7. `create-amplify-app.sh` - Amplify App Creation with GitHub CI/CD

**Purpose:** Automated creation of Amplify Gen 2 app with GitHub integration for CI/CD.

**Prerequisites:**

```bash
export GITHUB_TOKEN="your_github_token_here"
export GITHUB_USER="your_username"  # Optional - auto-detected
```

**Usage:**

```bash
npm run create-amplify
# or
./scripts/create-amplify-app.sh [app-name] [repo-url] [branch]
```

**Examples:**

```bash
# Use defaults (BizScout, current repo, dev branch)
npm run create-amplify

# Custom configuration
./scripts/create-amplify-app.sh "my-app" "https://github.com/user/repo" "main"
```

**What it does:**

- 🔍 Validates GitHub token and repository access
- 🚀 Creates Amplify app with GitHub OAuth connection
- 🌿 Configures branch with auto-build enabled
- ⚙️ Sets up build configuration (uses amplify.yml)
- 🔗 Creates webhook for automatic deployments
- 📝 Updates local deployment configuration
- 🚀 Triggers initial deployment
- 📄 Saves app details to `.amplify-app-info.json`

**Success Indicators:**

- Amplify app created with app ID ✅
- Branch connected and configured ✅
- Build settings applied ✅
- Initial deployment triggered ✅
- Local config updated ✅
- App URL provided

**CI/CD Features Enabled:**

- ✅ Automatic deployments on push to branch
- ✅ Pull request preview environments
- ✅ Branch auto-deletion when deleted from GitHub
- ✅ GitHub webhook integration

**Troubleshooting:**

- **❌ Token invalid:** Get new token from GitHub Settings → Developer settings → Personal access tokens
- **❌ Repository not accessible:** Ensure token has `repo` and `admin:repo_hook` scopes
- **❌ Branch doesn't exist:** Create the branch in GitHub first
- **⚠️ App already exists:** Script will prompt to delete and recreate

**When to use:**

- First-time setup of Amplify Gen 2 with GitHub CI/CD
- Recreating app after teardown
- Setting up multiple environments (dev, staging, prod)
- Automating infrastructure setup for new projects

**After running this script:**

- Every push to the configured branch triggers automatic deployment
- Pull requests create preview environments
- Monitor deployments in AWS Amplify Console
- Use `npm run verify` to check deployment status

---

### 8. `test-e2e.sh` - End-to-End Testing

**Purpose:** Test complete analysis workflow from UI trigger to result validation.

**Usage:**

```bash
npm run test:e2e
# or
./scripts/test-e2e.sh
```

**What it tests:**

- 🔍 Auto-detects deployment configuration
- 🏢 Creates test company record
- 📊 Creates analysis record
- ⚡ Triggers Lambda analysis processing
- ⏳ Monitors analysis status
- ✅ Validates result structure
- 🧹 Cleans up test data

**Success Indicators:**

- Configuration detected ✅
- Test records created ✅
- Analysis processing triggered ✅
- Analysis completes with "COMPLETED" status
- All content structures valid ✅
- "🎉 SUCCESS: End-to-end workflow functioning correctly"

**Exit Codes:**

- `0` - Complete success
- `1` - Partial success (analysis completed but content issues)
- `2` - Analysis failed
- `3` - Workflow timeout

**When to use:**

- After deployment to verify functionality
- Before production release
- When troubleshooting analysis issues

---

### 9. `verify-deployment.sh` - Deployment Verification

**Purpose:** Comprehensive verification of all deployed AWS resources.

**Usage:**

```bash
npm run verify
# or
./scripts/verify-deployment.sh
```

**What it verifies:**

- 📱 Amplify app status and configuration
- 🚀 Latest deployment job status
- ☁️ CloudFormation stack status
- ⚡ Lambda functions (count and configuration)
- 🗄️ DynamoDB tables (count and status)
- 🔗 AppSync API configuration
- 👤 Cognito User Pool setup
- 🪣 S3 storage buckets

**Success Indicators:**

- All resource types show ✅ Found
- Resource counts match expectations
- "🎉 DEPLOYMENT VERIFIED: All core resources deployed successfully!"
- Application URL provided

**Resource Expectations:**

- **Lambda Functions:** 3+ (analysis, data collector, scraper)
- **DynamoDB Tables:** 5+ (Analysis, Company, DataSource, UserProfile, Report)
- **AppSync API:** 1 GraphQL API
- **Cognito:** 1 User Pool
- **S3:** 1+ storage buckets

**Troubleshooting:**

- **⚠️ Resources missing:** Deployment may still be in progress
- **❌ No resources found:** Check app ID and region configuration
- **Partial deployment:** Check AWS Amplify console for detailed status

---

## 🔄 Common Workflows

### Fresh Deployment

```bash
npm run clean-install    # Clean previous installation
npm run setup           # Install dependencies and configure
npm run deploy          # Deploy to AWS
npm run verify          # Verify deployment
npm run test:e2e        # Test functionality
```

### Update Existing Deployment

```bash
npm run deploy          # Deploy changes
npm run verify          # Verify deployment
```

### Create GitHub Repository

```bash
export GITHUB_TOKEN="your_token"
npm run create-repo     # Create and configure repository
```

### Complete Cleanup

```bash
npm run teardown        # Delete all AWS resources
```

---

## 🛠️ Configuration Files

### `config/deployment.json`

Auto-generated by `update-deployment-config.sh`:

```json
{
  "development": {
    "appId": "d1abc2defghij3",
    "branch": "dev",
    "region": "us-east-1",
    "domain": "d1abc2defghij3.amplifyapp.com",
    "expectedResources": {
      "lambdaCount": 3,
      "tableCount": 5,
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
```

### Environment Variables

Scripts respect these environment variables:

- `AMPLIFY_APP_ID` - Amplify application ID
- `AMPLIFY_BRANCH` - Deployment branch (default: dev)
- `AWS_DEFAULT_REGION` - AWS region (default: us-east-1)
- `GITHUB_TOKEN` - GitHub personal access token
- `GITHUB_USER` - GitHub username (auto-detected if not set)

---

## 🚨 Troubleshooting Guide

### Common Issues

#### "Command not found" errors

- **Windows:** Scripts require Git Bash, WSL, or similar Unix-like environment
- **Solution:** Install Git for Windows or use WSL

#### AWS CLI not configured

```bash
aws configure
# Enter your AWS Access Key ID, Secret Access Key, and region
```

#### Permission denied

```bash
# Make scripts executable (Unix/Linux/macOS)
chmod +x scripts/*.sh
```

#### Deployment timeouts

- Check AWS Amplify console for detailed logs
- Verify AWS service limits and quotas
- Ensure proper IAM permissions

#### GitHub token issues

- Token needs `repo` and `workflow` scopes
- Generate new token at: GitHub Settings → Developer settings → Personal access tokens

### Getting Help

1. **Check script output** - All scripts provide detailed status messages
2. **Review AWS console** - Check Amplify, CloudFormation, and service-specific consoles
3. **Verify configuration** - Run `npm run update-config` to refresh settings
4. **Check logs** - Lambda and Amplify logs provide detailed error information

---

## 📚 Additional Resources

- [AWS Amplify Documentation](https://docs.amplify.aws/)
- [AWS CLI Configuration](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-quickstart.html)
- [GitHub Personal Access Tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/creating-a-personal-access-token)
- [Node.js Installation](https://nodejs.org/)

---

**Last Updated:** August 2026  
**Version:** 2.6.0  
**Compatibility:** Windows (Git Bash/WSL), macOS, Linux
