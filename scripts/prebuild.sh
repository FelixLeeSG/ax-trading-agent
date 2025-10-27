#!/bin/bash

# Prebuild script for Railway
# Temporarily overrides database path for build phase

set -e

echo "🔧 Running prebuild checks..."

# Check if TURSO_CONNECTION_URL is a file path
if [[ "${TURSO_CONNECTION_URL}" == file:* ]]; then
  # Extract path from file:... format
  DB_PATH="${TURSO_CONNECTION_URL#file:}"
  DB_DIR=$(dirname "$DB_PATH")

  echo "📁 Configured database path: $DB_PATH"
  echo "📁 Configured database directory: $DB_DIR"

  # Check if directory exists
  if [ ! -d "$DB_DIR" ]; then
    echo "⚠️  Directory $DB_DIR does not exist"
    echo "ℹ️  This is expected during Railway builds (Volume not mounted yet)"
    echo "📝 Temporarily using local.db for build phase"
    echo ""
    echo "⚠️  IMPORTANT: Make sure to set TURSO_CONNECTION_URL in Railway environment variables"
    echo "   The runtime will use the correct /data/production.db path"

    # Override environment variable for this build only
    export TURSO_CONNECTION_URL="file:local.db"
    echo "✅ Build will use: $TURSO_CONNECTION_URL"
  else
    echo "✅ Directory $DB_DIR exists"

    # Create empty database file if needed
    if [ ! -f "$DB_PATH" ]; then
      echo "📝 Creating empty database file..."
      touch "$DB_PATH" 2>/dev/null || echo "⚠️  Cannot create file (will use fallback)"
    fi
  fi
else
  echo "ℹ️  Using remote database (Turso cloud): $TURSO_CONNECTION_URL"
fi

echo "✅ Prebuild checks complete!"
