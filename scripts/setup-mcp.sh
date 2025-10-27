#!/bin/bash

# Setup Puppeteer MCP for VS Code Copilot

SETTINGS_FILE="$HOME/Library/Application Support/Code/User/settings.json"

echo "Setting up Puppeteer MCP for VS Code Copilot..."

# Check if settings file exists
if [ ! -f "$SETTINGS_FILE" ]; then
    echo "Creating settings.json..."
    mkdir -p "$HOME/Library/Application Support/Code/User"
    echo '{}' > "$SETTINGS_FILE"
fi

# Backup the original settings
cp "$SETTINGS_FILE" "$SETTINGS_FILE.backup.$(date +%s)"
echo "Backup created"

# Create a Node.js script to handle JSONC (JSON with comments)
cat > /tmp/setup-mcp.js << 'EOF'
const fs = require('fs');
const settingsPath = process.argv[2];

// Read the file and remove comments (JSONC to JSON)
let content = fs.readFileSync(settingsPath, 'utf8');

// Remove single-line comments
content = content.replace(/\/\/.*$/gm, '');
// Remove multi-line comments
content = content.replace(/\/\*[\s\S]*?\*\//g, '');
// Remove trailing commas
content = content.replace(/,(\s*[}\]])/g, '$1');

let settings;
try {
    settings = JSON.parse(content);
} catch (e) {
    console.error('❌ Failed to parse settings.json:', e.message);
    process.exit(1);
}

// Add MCP configuration
if (!settings['github.copilot.chat.mcp.servers']) {
    settings['github.copilot.chat.mcp.servers'] = {};
}

settings['github.copilot.chat.mcp.servers']['puppeteer'] = {
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-puppeteer']
};

// Write back with proper formatting
fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
console.log('✅ Puppeteer MCP configuration added successfully!');
console.log('\nAdded configuration:');
console.log(JSON.stringify({
    'github.copilot.chat.mcp.servers': {
        puppeteer: settings['github.copilot.chat.mcp.servers']['puppeteer']
    }
}, null, 2));
EOF

# Run the script
node /tmp/setup-mcp.js "$SETTINGS_FILE"

# Cleanup
rm /tmp/setup-mcp.js

echo ""
echo "🔄 Please reload VS Code window to apply changes:"
echo "  1. Press Cmd + Shift + P"
echo "  2. Type 'Developer: Reload Window'"
echo "  3. Press Enter"
echo ""
echo "After reloading, I'll be able to use browser tools to debug your app!"
