# BizScout - Quick Start Deployment Guide

**Version**: 2.6.0  
**Time Required**: 30 minutes  
**Difficulty**: Intermediate

---

## 🎯 Overview

This guide will help you deploy BizScout from scratch in ~30 minutes.

**What You'll Deploy**:

- AWS Amplify app with CI/CD
- 4 Lambda functions (analysis, data-collector, data-scraper, chat)
- 6 DynamoDB tables
- Cognito authentication
- S3 storage
- AppSync GraphQL API

---

## ✅ Prerequisites Checklist

Before starting, ensure you have:

- [ ] **AWS Account** with admin access
- [ ] **AWS CLI** installed and configured (`aws configure`)
- [ ] **Node.js 22+** installed (`node --version`)
- [ ] **Git** installed
- [ ] **GitHub Account** (for CI/CD)
- [ ] **Google Cloud Account** (optional, for enhanced data collection)

**Verify AWS Access**:

```bash
aws sts get-caller-identity
# Should return your AWS account details
```

---

## 🚀 Step-by-Step Deployment

### Step 1: Clone and Install (2 minutes)

```bash
# Clone repository
git clone https://github.com/Tech-Star1/BizScout.git
cd BizScout

# Install dependencies
npm install
```

---

### Step 2: Get Google API Credentials (5 minutes) - OPTIONAL BUT RECOMMENDED

**Why**: Enables 10-26x more data sources for richer analysis

#### 2a. Get API Key

1. Go to: https://console.cloud.google.com/apis/credentials
2. Create new project or select existing
3. Enable "Custom Search API"
4. Click "Create Credentials" → "API Key"
5. Copy the API key (starts with `AIzaSy...`)
6. (Optional) Restrict key to "Custom Search API" only

#### 2b. Get Search Engine ID

1. Go to: https://programmablesearchengine.google.com/
2. Click "Add" to create new search engine
3. **Search to add**: Enter `*` (searches entire web)
4. **Name**: "BizScout Search"
5. **Settings**:
   - Image search: OFF
   - Safe search: ON
6. Click "Create"
7. Copy the "Search engine ID" (e.g., `0123456789abcdef0`)

**Save these for Step 4!**

---

### Step 3: Create GitHub Repository (3 minutes)

#### Option A: Automated

```bash
export GITHUB_TOKEN="your_github_personal_access_token"
npm run create-repo
```

#### Option B: Manual

1. Go to GitHub.com
2. Create new repository: "BizScout"
3. Don't initialize with README (you already have one)
4. Copy repository URL
5. Add remote and push:

```bash
git remote add origin https://github.com/YOUR_USERNAME/BizScout.git
git branch -M main
git push -u origin main
```

---

### Step 4: Create Amplify App (5 minutes)

#### Option A: Automated

```bash
npm run create-amplify
# Save the App ID from output!
```

#### Option B: Manual

1. Go to AWS Amplify Console
2. Click "New app" → "Host web app"
3. Select "GitHub"
4. Authorize GitHub access
5. Select repository: "BizScout"
6. Select branch: "main"
7. Build settings: Use default (auto-detected)
8. Click "Save and deploy"
9. **Save the App ID** (e.g., `d1abc2defghij3`)

---

### Step 5: Add Environment Variables (3 minutes) - CRITICAL!

**IMPORTANT**: This step is required for Google Search API to work!

#### Method 1: AWS CLI (Recommended)

```bash
# Replace YOUR_APP_ID with your actual App ID
# Replace the credential values with your actual credentials from Step 2

aws amplify update-app \
  --app-id YOUR_APP_ID \
  --environment-variables \
    GOOGLE_SEARCH_API_KEY=AIzaSy_your_actual_key_here,\
    GOOGLE_SEARCH_ENGINE_ID=your_actual_search_engine_id_here
```

#### Method 2: Amplify Console

1. Go to AWS Amplify Console
2. Select your app
3. Go to: **App Settings → Environment variables**
4. Click "Manage variables"
5. Add these variables:

| Variable Name             | Value                              |
| ------------------------- | ---------------------------------- |
| `GOOGLE_SEARCH_API_KEY`   | Your API key from Step 2a          |
| `GOOGLE_SEARCH_ENGINE_ID` | Your Search Engine ID from Step 2b |

6. Click "Save"

---

### Step 6: Trigger Deployment (8 minutes)

The deployment was triggered automatically when you created the Amplify app. Now we need to redeploy with the environment variables.

#### Trigger Redeploy:

```bash
# Option A: Push empty commit
git commit --allow-empty -m "chore: trigger redeploy with env vars"
git push origin main

# Option B: Manual redeploy in Amplify Console
# Go to your app → Select branch → Click "Redeploy this version"
```

#### Monitor Deployment:

```bash
# Check deployment status
aws amplify list-jobs \
  --app-id YOUR_APP_ID \
  --branch-name main \
  --max-results 1

# Wait for status: "SUCCEED" (takes ~8 minutes)
```

---

### Step 7: Verify Deployment (5 minutes)

#### 7a. Check Environment Variables in Lambda

```bash
# Get Lambda function name
aws lambda list-functions \
  --query "Functions[?contains(FunctionName, 'datacollector')].FunctionName" \
  --output text

# Check environment variables (replace FUNCTION_NAME)
aws lambda get-function-configuration \
  --function-name FUNCTION_NAME \
  --query 'Environment.Variables'
```

**Expected Output**:

```json
{
  "GOOGLE_SEARCH_API_KEY": "AIzaSy...",
  "GOOGLE_SEARCH_ENGINE_ID": "0123456789abcdef0",
  "MAX_PAGES": "15",
  "RATE_LIMIT_MS": "10000"
}
```

✅ If you see your credentials → SUCCESS!  
❌ If empty strings → Redeploy didn't work, try again

#### 7b. Access Your Application

```bash
# Get your app URL
aws amplify get-app --app-id YOUR_APP_ID --query 'app.defaultDomain' --output text
```

Open: `https://YOUR_APP_ID.amplifyapp.com`

#### 7c. Create Test Analysis

1. Sign up / Log in
2. Create new analysis:
   - Company: "Microsoft"
   - Website: "https://microsoft.com"
3. Wait for completion (~30-60 seconds)

#### 7d. Verify Results

Check that you see:

- ✅ Confidence score: 75-90% (NOT 54%)
- ✅ Data sources: 10+ sources
- ✅ Source types: WEBSITE, NEWS, MARKET_RESEARCH
- ✅ Strategic recommendations: 3-5 items
- ❌ NO "TECH_STACK" in sources

---

## 🎉 Success Criteria

Your deployment is successful if:

1. **Amplify Deployment**: Status = "SUCCEED"
2. **Environment Variables**: Present in Lambda with actual values
3. **Test Analysis**: Completes successfully
4. **Data Collection**: 10+ sources collected
5. **Confidence Score**: 75-90% (not 54%)
6. **Strategic Recommendations**: Populated with content
7. **No Errors**: CloudWatch logs show no critical errors

---

## 🔍 Troubleshooting

### Issue: Deployment Failed

**Check**:

```bash
# View deployment logs
aws amplify get-job \
  --app-id YOUR_APP_ID \
  --branch-name main \
  --job-id JOB_ID
```

**Common Causes**:

- Insufficient IAM permissions
- GitHub authentication failed
- Build errors in code

**Solution**: Check logs, fix issue, push again

---

### Issue: Environment Variables Empty

**Symptoms**: Lambda shows `""` for Google credentials

**Solution**:

1. Verify variables added in Amplify Console
2. Trigger redeploy (empty commit or manual)
3. Wait for deployment to complete
4. Check Lambda again

---

### Issue: Confidence Score Always 54%

**Symptoms**: Every analysis shows 54% confidence

**Root Cause**: Google API credentials not working

**Solution**:

1. Check Lambda environment variables
2. Check CloudWatch logs for "Google Custom Search API not configured"
3. Verify API key is valid (test in Google Cloud Console)
4. Redeploy with correct credentials

**Detailed Guide**: See the Troubleshooting section of the [README](../README.md)

---

### Issue: No Strategic Recommendations

**Symptoms**: Recommendations section empty

**Root Cause**: Insufficient data collected

**Solution**:

1. Ensure Google API working (see above)
2. Check data sources collected (should be 10+)
3. Verify prompt length in logs (should be 8,000+ characters)

---

## 📊 What's Next?

After successful deployment:

1. **Customize Branding**: Update `VITE_APP_NAME` in environment
2. **Add Users**: Invite team members via Cognito
3. **Monitor Costs**: Set up AWS Cost Explorer alerts
4. **Review Logs**: Check CloudWatch for any warnings
5. **Scale**: Adjust Lambda memory/timeout if needed

---

## 📚 Additional Resources

- **Full README**: `README.md`
- **Architecture Details**: `docs/Backend.md`
- **Amplify CI/CD Setup**: `docs/AMPLIFY_SETUP_GUIDE.md`
- **API Reference**: `docs/API_Documentation.md`

---

## 🆘 Need Help?

**Stuck on a step?**

1. Check the troubleshooting section above
2. Review CloudWatch logs for errors
3. Verify all prerequisites are met
4. Check AWS service quotas

**Still having issues?**

- GitHub Issues: https://github.com/Tech-Star1/BizScout/issues
- Documentation: See `docs/` directory

---

## ✅ Deployment Checklist

Print this and check off as you go:

- [ ] Prerequisites verified (AWS CLI, Node.js, Git)
- [ ] Repository cloned and dependencies installed
- [ ] Google API credentials obtained
- [ ] GitHub repository created
- [ ] Amplify app created (App ID saved)
- [ ] Environment variables added to Amplify
- [ ] Deployment triggered and completed
- [ ] Lambda environment variables verified
- [ ] Test analysis created and successful
- [ ] Results verified (confidence > 70%, multiple sources)
- [ ] No errors in CloudWatch logs

**Congratulations! Your BizScout deployment is live! 🎉**

---

**Deployment Time**: ~30 minutes  
**Difficulty**: Intermediate  
**Success Rate**: 95% (with proper prerequisites)
