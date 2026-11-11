#!/bin/bash

# BizScout Complete Teardown Script
# WARNING: This will permanently delete ALL AWS resources for this project.
#
# Scope: only this app id. Resources are found by membership in the app's
# amplify-<appId>-* stacks (recorded before deletion), never by name substring, so
# other Amplify apps in the same account are not touched. Ends with a sweep and exits
# non-zero if anything is left. For a local `ampx sandbox` deployment, use
# `npx ampx sandbox delete` instead (scoped to the sandbox stack).

set -e

# Get current app ID from configuration
if [ -f "config/deployment.json" ]; then
    APP_ID=$(jq -r '.development.appId // empty' config/deployment.json)
    BRANCH=$(jq -r '.development.branch // "dev"' config/deployment.json)
    STACK_DELETION_TIMEOUT=$(jq -r '.development.timeouts.stackDeletion // 600' config/deployment.json)
    TABLES=$(jq -r '.development.tables[]' config/deployment.json)
fi

# Fallback to environment variable or prompt
if [ -z "$APP_ID" ] || [ "$APP_ID" = "REPLACE_WITH_ACTUAL_APP_ID" ]; then
    if [ -n "$AMPLIFY_APP_ID" ]; then
        APP_ID="$AMPLIFY_APP_ID"
        BRANCH="${AMPLIFY_BRANCH:-dev}"
    else
        echo "❌ No app ID configured. Cannot proceed with teardown."
        echo "💡 Run './scripts/update-deployment-config.sh' first or set AMPLIFY_APP_ID environment variable"
        exit 1
    fi
fi

echo "⚠️  WARNING: This will PERMANENTLY DELETE all AWS resources for BizScout"
echo "   App ID: $APP_ID"
echo "   Branch: $BRANCH"
echo ""
read -p "Type 'DELETE' to confirm complete teardown: " CONFIRM

if [ "$CONFIRM" != "DELETE" ]; then
    echo "❌ Teardown cancelled"
    exit 1
fi

echo "🗑️  Starting complete AWS resource teardown..."

REGION=$(jq -r '.development.region // "us-east-1"' config/deployment.json 2>/dev/null || echo us-east-1)
export AWS_REGION="${AWS_REGION:-$REGION}"
export AWS_DEFAULT_REGION="$AWS_REGION"

# 1. Record what this app's stacks contain BEFORE deleting anything. Branch deployments
#    retain tables, buckets and user pools when their stack is deleted, so they are found
#    here by stack membership (this app id only), never by name substring.
echo "1⃣  Recording resources in amplify-$APP_ID-* stacks..."
LIVE="CREATE_COMPLETE UPDATE_COMPLETE UPDATE_ROLLBACK_COMPLETE ROLLBACK_COMPLETE CREATE_FAILED DELETE_FAILED UPDATE_ROLLBACK_FAILED"
ROOTS=$(aws cloudformation list-stacks --stack-status-filter $LIVE --output json \
  | jq -r --arg p "amplify-$APP_ID-" '.StackSummaries[] | select(.ParentId == null and (.StackName | startswith($p))) | .StackName')
RES=$(mktemp)
collect() {
  aws cloudformation list-stack-resources --stack-name "$1" --output json \
    | jq -r '.StackResourceSummaries[] | select(.PhysicalResourceId != null) | "\(.ResourceType) \(.PhysicalResourceId)"' \
    | while read -r TYPE ID; do
        if [ "$TYPE" = "AWS::CloudFormation::Stack" ]; then collect "$ID"; else echo "$TYPE $ID"; fi
      done
}
for S in $ROOTS; do collect "$S" >> "$RES"; done
pick() { awk -v t="$1" '$1==t {print $2}' "$RES"; }
TABLES=$( { pick AWS::DynamoDB::Table; pick Custom::AmplifyDynamoDBTable; } | sort -u)
BUCKETS=$(pick AWS::S3::Bucket | sort -u)
USER_POOLS=$(pick AWS::Cognito::UserPool | sort -u)
ID_POOLS=$(pick AWS::Cognito::IdentityPool | sort -u)
LOG_GROUPS=$( { pick AWS::Logs::LogGroup; pick AWS::Lambda::Function | sed 's#^#/aws/lambda/#'; } | sort -u)
echo "   stacks: ${ROOTS:-none}"
echo "   tables: $(echo $TABLES)  buckets: $(echo $BUCKETS)  user pools: $(echo $USER_POOLS)"

# 2. Delete the Amplify app, then any of its stacks still present, and wait.
echo "2⃣  Deleting Amplify app and its stacks..."
aws amplify get-app --app-id "$APP_ID" >/dev/null 2>&1 && aws amplify delete-app --app-id "$APP_ID" >/dev/null && echo "   ✅ app deleted"
for S in $ROOTS; do
  aws cloudformation describe-stacks --stack-name "$S" >/dev/null 2>&1 && aws cloudformation delete-stack --stack-name "$S"
done
for S in $ROOTS; do
  aws cloudformation wait stack-delete-complete --stack-name "$S" 2>/dev/null || echo "   ⚠  $S did not finish deleting"
done

# 3. Delete the retained resources recorded in step 1 that still exist.
echo "3⃣  Deleting retained resources..."
for T in $TABLES; do
  if aws dynamodb describe-table --table-name "$T" >/dev/null 2>&1; then
    aws dynamodb update-table --table-name "$T" --no-deletion-protection-enabled >/dev/null 2>&1 || true
    aws dynamodb delete-table --table-name "$T" >/dev/null && echo "   🗑  table $T"
  fi
done
for B in $BUCKETS; do
  if aws s3api head-bucket --bucket "$B" 2>/dev/null; then
    aws s3 rm "s3://$B" --recursive >/dev/null 2>&1 || true
    while :; do
      V=$(aws s3api list-object-versions --bucket "$B" --max-items 1000 --output json \
          | jq -c '{Objects: [((.Versions // []) + (.DeleteMarkers // []))[] | {Key, VersionId}], Quiet: true}')
      [ "$(echo "$V" | jq '.Objects | length')" = 0 ] && break
      aws s3api delete-objects --bucket "$B" --delete "$V" >/dev/null
    done
    aws s3api delete-bucket --bucket "$B" && echo "   🗑  bucket $B"
  fi
done
for P in $USER_POOLS; do
  if aws cognito-idp describe-user-pool --user-pool-id "$P" >/dev/null 2>&1; then
    aws cognito-idp update-user-pool --user-pool-id "$P" --deletion-protection INACTIVE >/dev/null 2>&1 || true
    D=$(aws cognito-idp describe-user-pool --user-pool-id "$P" --query 'UserPool.Domain' --output text)
    [ "$D" != "None" ] && aws cognito-idp delete-user-pool-domain --user-pool-id "$P" --domain "$D" >/dev/null
    aws cognito-idp delete-user-pool --user-pool-id "$P" && echo "   🗑  user pool $P"
  fi
done
for P in $ID_POOLS; do
  aws cognito-identity describe-identity-pool --identity-pool-id "$P" >/dev/null 2>&1 \
    && aws cognito-identity delete-identity-pool --identity-pool-id "$P" && echo "   🗑  identity pool $P"
done
for G in $LOG_GROUPS; do
  aws logs delete-log-group --log-group-name "$G" >/dev/null 2>&1 && echo "   🗑  log group $G"
done

# 4. Sweep: everything recorded in step 1 must be gone.
echo "4⃣  Sweep..."
LEFT=0
for S in $ROOTS; do aws cloudformation describe-stacks --stack-name "$S" >/dev/null 2>&1 && { echo "   LEFT: stack $S"; LEFT=1; }; done
aws amplify get-app --app-id "$APP_ID" >/dev/null 2>&1 && { echo "   LEFT: app $APP_ID"; LEFT=1; }
for T in $TABLES; do aws dynamodb describe-table --table-name "$T" >/dev/null 2>&1 && { echo "   LEFT: table $T"; LEFT=1; }; done
for B in $BUCKETS; do aws s3api head-bucket --bucket "$B" 2>/dev/null && { echo "   LEFT: bucket $B"; LEFT=1; }; done
for P in $USER_POOLS; do aws cognito-idp describe-user-pool --user-pool-id "$P" >/dev/null 2>&1 && { echo "   LEFT: user pool $P"; LEFT=1; }; done
for G in $LOG_GROUPS; do
  aws logs describe-log-groups --log-group-name-prefix "$G" --query 'logGroups[].logGroupName' --output text | tr '\t' '\n' | grep -qx "$G" && { echo "   LEFT: log group $G"; LEFT=1; }
done
rm -f "$RES"
[ $LEFT = 0 ] && echo "   ✅ 0 left" || echo "   ⚠  resources left (see above)"

# 5. Clean local files
echo "5) Cleaning local deployment files..."
[ -f "amplify_outputs.json" ] && rm amplify_outputs.json && echo "   ✅ amplify_outputs.json removed"
[ -d ".amplify" ] && rm -rf .amplify && echo "   ✅ .amplify directory removed"

echo ""
if [ $LEFT = 0 ]; then echo "🎉 Complete teardown finished: 0 resources left"; else echo "⚠  Teardown finished with resources left (listed above)"; fi
echo "💡 To redeploy: npm run setup && npm run deploy"
exit $LEFT
