#!/bin/bash

# Firefox Native Messaging Host Installation Script
# for AI Chat Manager - Obsidian Vault Writer

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PYTHON_SCRIPT="$SCRIPT_DIR/obsidian_writer.py"
MANIFEST_FILE="$SCRIPT_DIR/manifest.json"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}Firefox AI Chat Manager - Native Host Installer${NC}"
echo "================================================"

# Check for Python 3
if ! command -v python3 &> /dev/null; then
    echo -e "${RED}Error: Python 3 is required but not installed${NC}"
    exit 1
fi

# Detect OS and set paths
if [[ "$OSTYPE" == "linux-gnu"* ]]; then
    # Linux
    NATIVE_HOST_DIR="$HOME/.mozilla/native-messaging-hosts"
    INSTALL_PATH="/usr/local/bin/obsidian_writer.py"
elif [[ "$OSTYPE" == "msys" || "$OSTYPE" == "cygwin" ]]; then
    # Windows (WSL/Cygwin)
    NATIVE_HOST_DIR="$HOME/.mozilla/native-messaging-hosts"
    INSTALL_PATH="/usr/local/bin/obsidian_writer.py"
elif [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    NATIVE_HOST_DIR="$HOME/Library/Application Support/Mozilla/NativeMessagingHosts"
    INSTALL_PATH="/usr/local/bin/obsidian_writer.py"
else
    echo -e "${RED}Unsupported OS: $OSTYPE${NC}"
    exit 1
fi

# Create native messaging hosts directory
echo "Creating native messaging directory..."
mkdir -p "$NATIVE_HOST_DIR"

# Copy Python script to system location
echo "Installing Python script..."
sudo cp "$PYTHON_SCRIPT" "$INSTALL_PATH"
sudo chmod +x "$INSTALL_PATH"

# Update manifest with correct path
echo "Configuring manifest..."
TEMP_MANIFEST=$(mktemp)
cat "$MANIFEST_FILE" | sed "s|/usr/local/bin/obsidian_writer.py|$INSTALL_PATH|g" > "$TEMP_MANIFEST"

# Copy manifest to Firefox directory
cp "$TEMP_MANIFEST" "$NATIVE_HOST_DIR/com.obsidian.ai_chat_manager.json"
rm "$TEMP_MANIFEST"

# Create log directory
LOG_DIR="$HOME/.firefox-ai-chat-manager"
mkdir -p "$LOG_DIR"

echo -e "${GREEN}✓ Installation complete!${NC}"
echo ""
echo "Native host installed at: $INSTALL_PATH"
echo "Manifest installed at: $NATIVE_HOST_DIR/com.obsidian.ai_chat_manager.json"
echo "Logs will be written to: $LOG_DIR/native-host.log"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo "1. Install the Firefox extension (npm run build)"
echo "2. Configure your Obsidian vault path in the extension settings"
echo "3. The extension will automatically sync your AI chats"

# Test the installation
echo ""
echo -e "${YELLOW}Testing native host...${NC}"
echo '{"action": "ping"}' | python3 "$INSTALL_PATH" > /dev/null 2>&1
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Native host is working correctly${NC}"
else
    echo -e "${RED}✗ Native host test failed - check logs at $LOG_DIR/native-host.log${NC}"
fi
