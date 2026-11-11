#!/bin/bash

# Clean Install Script - ONLY removes files that cause deployment conflicts
# Does NOT install dependencies - that's handled by setup script

set -e

echo "🧹 Cleaning files for fresh deployment..."

# Remove dependency files that cause conflicts
if [ -d "node_modules" ]; then
    echo "🗑️  Removing node_modules... (WSL may take 30-60 seconds)"
    
    # Simple background removal with timeout
    timeout 120 rm -rf node_modules 2>/dev/null || {
        echo "⚠️  Standard removal timed out, using alternative method..."
        mv node_modules node_modules.bak 2>/dev/null || true
        rm -rf node_modules.bak &
        echo "🔄 Removal running in background..."
    }
    
    echo "✅ node_modules removed"
else
    echo "✅ node_modules already clean"
fi

if [ -f "package-lock.json" ]; then
    echo "🗑️  Removing package-lock.json..."
    rm -f package-lock.json
    echo "✅ package-lock.json removed"
else
    echo "✅ package-lock.json already clean"
fi

# Clean npm cache to prevent stale data
echo "🧽 Cleaning npm cache..."
npm cache clean --force
echo "✅ npm cache cleaned"

# Reset amplify outputs
echo "🔄 Resetting amplify_outputs.json..."
echo '{"version": "1.4"}' > amplify_outputs.json
echo "✅ amplify_outputs.json reset"

echo "🎉 Clean completed - ready for setup and deployment!"
echo "💡 Dependencies will be installed in the next step (setup)"
