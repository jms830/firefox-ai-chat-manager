/**
 * Native Messaging Interface for Obsidian Vault Writer
 * Handles communication between Firefox extension and Python native host
 */

import type { Conversation, ObsidianFrontmatter } from './types';

export interface NativeMessage {
  action: 'write' | 'check_vault' | 'list' | 'ping';
  vault_path?: string;
  relative_path?: string;
  content?: string;
  platform?: 'claude' | 'chatgpt' | 'gemini';
}

export interface NativeResponse {
  success: boolean;
  error?: string;
  path?: string;
  timestamp?: string;
  exists?: boolean;
  is_directory?: boolean;
  is_writable?: boolean;
  files?: VaultFile[];
  count?: number;
  pong?: boolean;
}

export interface VaultFile {
  path: string;
  name: string;
  size: number;
  modified: number;
}

export class NativeMessaging {
  private port: browser.runtime.Port | null = null;
  private readonly hostName = 'com.obsidian.ai_chat_manager';
  private messageQueue: Map<string, (response: NativeResponse) => void> = new Map();
  private messageId = 0;

  /**
   * Connect to native messaging host
   */
  async connect(): Promise<boolean> {
    try {
      this.port = browser.runtime.connectNative(this.hostName);
      
      this.port.onMessage.addListener((response: NativeResponse) => {
        // Handle responses (implement if using message IDs)
        console.log('Native response:', response);
      });

      this.port.onDisconnect.addListener(() => {
        console.error('Native host disconnected');
        this.port = null;
      });

      // Test connection
      const result = await this.ping();
      return result.success;
    } catch (error) {
      console.error('Failed to connect to native host:', error);
      return false;
    }
  }

  /**
   * Send message to native host
   */
  private async sendMessage(message: NativeMessage): Promise<NativeResponse> {
    if (!this.port) {
      await this.connect();
    }

    return new Promise((resolve, reject) => {
      if (!this.port) {
        reject(new Error('Native host not connected'));
        return;
      }

      // Send message
      this.port.postMessage(message);

      // Set up one-time listener for response
      const listener = (response: NativeResponse) => {
        this.port?.onMessage.removeListener(listener);
        if (response.success) {
          resolve(response);
        } else {
          reject(new Error(response.error || 'Unknown error'));
        }
      };

      this.port.onMessage.addListener(listener);

      // Timeout after 5 seconds
      setTimeout(() => {
        this.port?.onMessage.removeListener(listener);
        reject(new Error('Native host timeout'));
      }, 5000);
    });
  }

  /**
   * Test connection to native host
   */
  async ping(): Promise<NativeResponse> {
    return this.sendMessage({ action: 'ping' });
  }

  /**
   * Write conversation to Obsidian vault
   */
  async writeToVault(
    vaultPath: string,
    conversation: Conversation,
    markdownContent: string
  ): Promise<NativeResponse> {
    const platform = conversation.meta_info.platform;
    const date = new Date(conversation.meta_info.createdAt || Date.now())
      .toISOString()
      .split('T')[0];
    const title = conversation.meta_info.title
      .replace(/[<>:"/\\|?*]/g, '-') // Sanitize filename
      .substring(0, 100); // Limit length

    const relativePath = `Chats/${platform.charAt(0).toUpperCase() + platform.slice(1)}/${date}-${title}.md`;

    return this.sendMessage({
      action: 'write',
      vault_path: vaultPath,
      relative_path: relativePath,
      content: markdownContent
    });
  }

  /**
   * Check if vault path exists and is writable
   */
  async checkVault(vaultPath: string): Promise<NativeResponse> {
    return this.sendMessage({
      action: 'check_vault',
      vault_path: vaultPath
    });
  }

  /**
   * List existing chat files in vault
   */
  async listChats(
    vaultPath: string,
    platform?: 'claude' | 'chatgpt' | 'gemini'
  ): Promise<NativeResponse> {
    return this.sendMessage({
      action: 'list',
      vault_path: vaultPath,
      platform
    });
  }

  /**
   * Disconnect from native host
   */
  disconnect(): void {
    if (this.port) {
      this.port.disconnect();
      this.port = null;
    }
  }
}

// Singleton instance
export const nativeMessaging = new NativeMessaging();
