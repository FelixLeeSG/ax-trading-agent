#!/bin/bash

# Build wrapper for Railway
# Handles database path fallback during build

set -e

echo "🔧 Running build checks..."

# Store original value
ORIGINAL_TURSO_URL="${TURSO_CONNECTION_URL}"

# Check if TURSO_CONNECTION_URL is a file path
if [[ "${TURSO_CONNECTION_URL}" == file:* ]]; then
  # Extract path from file:... format
  DB_PATH="${TURSO_CONNECTION_URL#file:}"
  DB_DIR=$(dirname "$DB_PATH")

  echo "📁 Configured database: $DB_PATH"

  # Check if directory exists
  if [ ! -d "$DB_DIR" ]; then
    echo "⚠️  Directory $DB_DIR not accessible"
    echo "ℹ️  Using local.db for build (Railway Volume not mounted during build)"

    # Temporarily use local.db for build
    export TURSO_CONNECTION_URL="file:local.db"
  fi
fi

echo "🔨 Building with database: ${TURSO_CONNECTION_URL}"
echo ""

# Run Next.js build
next build

BUILD_EXIT_CODE=$?

# Restore original value (for logging)
if [ -n "$ORIGINAL_TURSO_URL" ]; then
  echo ""
  echo "ℹ️  Runtime will use: $ORIGINAL_TURSO_URL"
fi

exit $BUILD_EXIT_CODE
