#!/usr/bin/env python3
"""
Firefox Native Messaging Host for Obsidian Vault Writer
Handles communication between Firefox extension and local file system
"""

import json
import struct
import sys
import os
from pathlib import Path
from datetime import datetime
import logging

# Configure logging
LOG_PATH = Path.home() / ".firefox-ai-chat-manager" / "native-host.log"
LOG_PATH.parent.mkdir(parents=True, exist_ok=True)

logging.basicConfig(
    filename=str(LOG_PATH),
    level=logging.DEBUG,
    format='%(asctime)s - %(levelname)s - %(message)s'
)

def read_message():
    """Read a message from Firefox using native messaging protocol"""
    # Read the message length (first 4 bytes)
    raw_length = sys.stdin.buffer.read(4)
    if not raw_length:
        sys.exit(0)
    
    # Unpack message length as native byte order 32-bit integer
    message_length = struct.unpack('@I', raw_length)[0]
    
    # Read the message data
    message = sys.stdin.buffer.read(message_length).decode('utf-8')
    return json.loads(message)

def write_message(message_dict):
    """Send a message back to Firefox"""
    encoded_message = json.dumps(message_dict).encode('utf-8')
    encoded_length = struct.pack('@I', len(encoded_message))
    
    sys.stdout.buffer.write(encoded_length)
    sys.stdout.buffer.write(encoded_message)
    sys.stdout.buffer.flush()

def write_to_vault(message):
    """Write markdown content to Obsidian vault"""
    try:
        vault_path = message.get('vault_path')
        relative_path = message.get('relative_path')
        content = message.get('content')
        
        if not all([vault_path, relative_path, content]):
            raise ValueError("Missing required fields: vault_path, relative_path, or content")
        
        # Construct full path
        full_path = Path(vault_path) / relative_path
        
        # Validate vault exists
        if not Path(vault_path).exists():
            raise FileNotFoundError(f"Vault not found at: {vault_path}")
        
        # Create parent directories if needed
        full_path.parent.mkdir(parents=True, exist_ok=True)
        
        # Write the markdown file
        with open(full_path, 'w', encoding='utf-8') as f:
            f.write(content)
        
        logging.info(f"Successfully wrote to: {full_path}")
        
        return {
            "success": True,
            "path": str(full_path),
            "timestamp": datetime.now().isoformat()
        }
        
    except Exception as e:
        logging.error(f"Error writing to vault: {str(e)}")
        return {
            "success": False,
            "error": str(e),
            "timestamp": datetime.now().isoformat()
        }

def get_vault_status(vault_path):
    """Check if vault path exists and is writable"""
    try:
        path = Path(vault_path)
        exists = path.exists()
        is_dir = path.is_dir() if exists else False
        is_writable = os.access(path, os.W_OK) if exists else False
        
        return {
            "success": True,
            "exists": exists,
            "is_directory": is_dir,
            "is_writable": is_writable,
            "path": str(path.resolve()) if exists else None
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

def list_vault_chats(vault_path, platform=None):
    """List existing chat files in the vault"""
    try:
        chats_path = Path(vault_path) / "Chats"
        
        if platform:
            chats_path = chats_path / platform.capitalize()
        
        if not chats_path.exists():
            return {
                "success": True,
                "files": [],
                "count": 0
            }
        
        # Find all markdown files
        files = []
        for md_file in chats_path.rglob("*.md"):
            files.append({
                "path": str(md_file.relative_to(vault_path)),
                "name": md_file.name,
                "size": md_file.stat().st_size,
                "modified": md_file.stat().st_mtime
            })
        
        return {
            "success": True,
            "files": files,
            "count": len(files)
        }
        
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

def main():
    """Main message loop"""
    logging.info("Native host started")
    
    while True:
        try:
            # Read message from Firefox
            message = read_message()
            logging.debug(f"Received message: {message}")
            
            # Route based on action
            action = message.get('action')
            
            if action == 'write':
                response = write_to_vault(message)
            elif action == 'check_vault':
                response = get_vault_status(message.get('vault_path'))
            elif action == 'list':
                response = list_vault_chats(
                    message.get('vault_path'),
                    message.get('platform')
                )
            elif action == 'ping':
                response = {"success": True, "pong": True}
            else:
                response = {"success": False, "error": f"Unknown action: {action}"}
            
            # Send response back to Firefox
            write_message(response)
            logging.debug(f"Sent response: {response}")
            
        except Exception as e:
            logging.error(f"Fatal error in main loop: {str(e)}")
            error_response = {"success": False, "error": str(e)}
            write_message(error_response)

if __name__ == "__main__":
    main()
