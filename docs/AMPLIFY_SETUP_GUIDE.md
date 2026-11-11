# 🚀 Amplify Gen 2 Setup Guide - GitHub CI/CD Integration

This guide explains how to set up AWS Amplify Gen 2 with GitHub for automated CI/CD deployments.

## 📋 Prerequisites

Before running the automated setup script, ensure you have:

1. ✅ **GitHub Personal Access Token**
   - Go to: https://github.com/settings/tokens
   - Click "Generate new token (classic)"
   - Required scopes:
     - ✅ `repo` (Full control of private repositories)
     - ✅ `admin:repo_hook` (Full control of repository hooks)
   - Copy the token (you won't see it again!)

2. ✅ **AWS CLI Configured**

   ```bash
   aws configure
   # Enter your AWS Access Key ID, Secret Access Key, and region
   ```

3. ✅ **GitHub Repository**
   - Repository must exist and be accessible
   - Branch you want to deploy must exist (e.g., `dev`, `main`)

4. ✅ **Code Pushed to GitHub**
   ```bash
   git push origin dev
   ```

---

## 🎯 Two Setup Options

### **Option 1: Manual Setup (AWS Console) - Recommended for First Time**

**Best for:** Visual confirmation, learning the process, one-time setup

**Steps:**

1. Go to [AWS Amplify Console](https://console.aws.amazon.com/amplify/home?region=us-east-1)
2. Click "Create new app"
3. Choose "GitHub" as source
4. Authorize AWS Amplify to access your GitHub
5. Select repository: `Tech-Star1/BizScout`
6. Select branch: `main`
7. Amplify auto-detects your `amplify.yml` configuration
8. Review and click "Save and deploy"
9. Wait 5-10 minutes for initial deployment
10. Run `npm run update-config` to save app ID locally

**Pros:**

- ✅ Visual confirmation of each step
- ✅ Easy OAuth authorization
- ✅ See real-time deployment progress
- ✅ No token management needed

**Cons:**

- ⚠️ Manual process (not scriptable)
- ⚠️ Need to repeat for each environment

---

### **Option 2: Automated Setup (Script) - Best for Automation**

**Best for:** Multiple environments, automation, repeatable deployments

**Steps:**

1. **Set GitHub Token:**

   ```bash
   export GITHUB_TOKEN="ghp_your_token_here"
   ```

2. **Run the automated setup:**

   ```bash
   npm run create-amplify
   ```

   Or with custom parameters:

   ```bash
   ./scripts/create-amplify-app.sh "MyApp" "https://github.com/user/repo" "main"
   ```

3. **Monitor the deployment:**
   ```bash
   npm run verify
   ```

**What the script does:**

- ✅ Validates GitHub token and repository access
- ✅ Creates Amplify app with GitHub OAuth connection
- ✅ Configures branch with auto-build
- ✅ Sets up webhooks for automatic deployments
- ✅ Updates local configuration files
- ✅ Triggers initial deployment
- ✅ Provides app URL and console links

**Pros:**

- ✅ Fully automated (scriptable)
- ✅ Repeatable for multiple environments
- ✅ Updates local config automatically
- ✅ Can be integrated into CI/CD pipelines

**Cons:**

- ⚠️ Requires GitHub token management
- ⚠️ Less visual feedback during setup

---

## 🔄 Complete CI/CD Workflow After Setup

Once your Amplify app is connected to GitHub:

```
┌─────────────────────────────────────────────────────────────┐
│  Developer Workflow                                         │
└─────────────────────────────────────────────────────────────┘
                           ↓
    1. Make code changes locally
                           ↓
    2. git add . && git commit -m "feature: new feature"
                           ↓
    3. git push origin dev
                           ↓
┌─────────────────────────────────────────────────────────────┐
│  Automatic CI/CD Pipeline (Triggered by Push)               │
└─────────────────────────────────────────────────────────────┘
                           ↓
    GitHub webhook notifies AWS Amplify
                           ↓
    Amplify starts build job
                           ↓
    ┌──────────────────────────────────────┐
    │  Backend Phase (amplify.yml)         │
    │  - npm ci                            │
    │  - npx ampx pipeline-deploy          │
    │    • Provisions Lambda functions     │
    │    • Creates DynamoDB tables         │
    │    • Sets up Cognito                 │
    │    • Configures AppSync API          │
    └──────────────────────────────────────┘
                           ↓
    ┌──────────────────────────────────────┐
    │  Frontend Phase (amplify.yml)        │
    │  - npm ci                            │
    │  - npm run build                     │
    │  - Deploy to CDN                     │
    └──────────────────────────────────────┘
                           ↓
    ✅ Deployment Complete!
                           ↓
    Live at: https://dev.<app-id>.amplifyapp.com
```

---

## 📝 Post-Setup Configuration

### **Update Local Configuration**

After manual or automated setup, update your local config:

```bash
npm run update-config
```

This creates/updates `config/deployment.json` with your app details.

### **Verify Deployment**

Check that all resources are deployed correctly:

```bash
npm run verify
```

Expected output:

```
✅ Amplify app found
✅ Lambda Functions: 4/4 found
✅ DynamoDB Tables: 6/6 found
✅ AppSync API: Found
✅ Cognito Pool: Found
✅ S3 Storage: Found
```

---

## 🔧 Managing Your Amplify App

### **Monitor Deployments**

```bash
# View deployment status
aws amplify list-jobs --app-id <APP_ID> --branch-name dev

# View specific job details
aws amplify get-job --app-id <APP_ID> --branch-name dev --job-id <JOB_ID>
```

### **Trigger Manual Deployment**

```bash
# Via git push (recommended)
git push origin dev

# Via AWS CLI
aws amplify start-job --app-id <APP_ID> --branch-name dev --job-type RELEASE
```

### **View Logs**

- **Amplify Console:** https://console.aws.amazon.com/amplify/home
- **CloudWatch Logs:** Lambda function logs
- **Build Logs:** Available in Amplify Console for each deployment

---

## 🎯 Environment-Specific Setup

### **Development Environment**

```bash
export GITHUB_TOKEN="your_token"
./scripts/create-amplify-app.sh "BizScout-Dev" "https://github.com/Tech-Star1/BizScout" "dev"
```

### **Staging Environment**

```bash
export GITHUB_TOKEN="your_token"
./scripts/create-amplify-app.sh "BizScout-Staging" "https://github.com/Tech-Star1/BizScout" "staging"
```

### **Production Environment**

```bash
export GITHUB_TOKEN="your_token"
./scripts/create-amplify-app.sh "BizScout-Prod" "https://github.com/Tech-Star1/BizScout" "main"
```

---

## 🐛 Troubleshooting

### **Issue: GitHub Token Invalid**

```bash
# Test your token
curl -H "Authorization: token $GITHUB_TOKEN" https://api.github.com/user

# If invalid, generate new token with correct scopes:
# - repo
# - admin:repo_hook
```

### **Issue: Repository Not Accessible**

```bash
# Verify repository exists and token has access
curl -H "Authorization: token $GITHUB_TOKEN" \
  https://api.github.com/repos/Tech-Star1/BizScout
```

### **Issue: Branch Doesn't Exist**

```bash
# List available branches
git branch -r

# Create and push branch if needed
git checkout -b dev
git push origin dev
```

### **Issue: Deployment Fails**

1. Check Amplify Console for detailed logs
2. Verify `amplify.yml` is in repository root
3. Check Lambda function logs in CloudWatch
4. Ensure AWS credentials have proper permissions

---

## 📚 Additional Resources

- [AWS Amplify Gen 2 Documentation](https://docs.amplify.aws/)
- [Amplify Gen 2 CI/CD Guide](https://docs.amplify.aws/gen2/deploy-and-host/fullstack-branching/branch-deployments/)
- [GitHub Personal Access Tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/creating-a-personal-access-token)
- [AWS Amplify Console](https://console.aws.amazon.com/amplify/home)

---

## ✅ Quick Reference

```bash
# Setup Commands
npm run create-amplify      # Create Amplify app with GitHub CI/CD
npm run update-config       # Update local configuration
npm run verify              # Verify deployment

# Deployment Commands
git push origin dev         # Trigger automatic deployment
npm run deploy              # Alternative deployment method

# Monitoring Commands
npm run verify              # Check deployment status
aws amplify list-jobs       # View deployment history

# Cleanup Commands
npm run teardown            # Delete all AWS resources
```

---

**Last Updated:** 2026-11-08  
**Version:** 2.6.0  
**Compatibility:** Amplify Gen 2, GitHub Actions, AWS CLI v2
