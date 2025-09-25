/**
 * Obsidian Vault Formatter
 * Manages vault folder structure and file naming conventions
 */

import type { Conversation } from './types';
import { MarkdownGenerator } from './markdown-generator';
import { nativeMessaging } from './native-messaging';

export interface ObsidianConfig {
  vaultPath: string;
  folderStructure: 'platform' | 'date' | 'flat';
  includeTimestamps: boolean;
  includeArtifacts: boolean;
  includeTools: boolean;
  includeCitations: boolean;
  includeThinking: boolean;
  autoUpdate: boolean;
  customProperties?: Record<string, any>;
  customTags?: string[];
}

export class ObsidianFormatter {
  private config: ObsidianConfig;
  
  constructor(config: ObsidianConfig) {
    this.config = config;
  }

  /**
   * Generate file path for conversation
   */
  generateFilePath(conversation: Conversation): string {
    const platform = conversation.meta_info.platform;
    const date = this.formatDate(conversation.meta_info.createdAt);
    const title = this.sanitizeFileName(conversation.meta_info.title);
    
    let path = '';
    
    switch (this.config.folderStructure) {
      case 'platform':
        // Chats/Claude/2025-01-23-firefox-extension.md
        path = `Chats/${this.capitalize(platform)}/${date}-${title}.md`;
        break;
        
      case 'date':
        // Chats/2025/01/23-firefox-extension-claude.md
        const [year, month, day] = date.split('-');
        path = `Chats/${year}/${month}/${day}-${title}-${platform}.md`;
        break;
        
      case 'flat':
        // Chats/2025-01-23-firefox-extension-claude.md
        path = `Chats/${date}-${title}-${platform}.md`;
        break;
    }
    
    return path;
  }

  /**
   * Format conversation to markdown and save to vault
   */
  async saveToVault(
    conversation: Conversation,
    chatUrl?: string
  ): Promise<{ success: boolean; path?: string; error?: string }> {
    try {
      // Generate markdown content
      const markdown = MarkdownGenerator.generateMarkdown(conversation, {
        chatUrl,
        customProperties: {
          ...this.config.customProperties,
          tags: [
            ...(conversation.meta_info.tags || []),
            ...(this.config.customTags || [])
          ]
        }
      });
      
      // Write to vault using native messaging
      const result = await nativeMessaging.writeToVault(
        this.config.vaultPath,
        conversation,
        markdown
      );
      
      if (result.success) {
        console.log(`Saved conversation to: ${result.path}`);
        
        // Track saved conversations for auto-update
        if (this.config.autoUpdate) {
          this.trackConversation(conversation.meta_info.uuid, result.path);
        }
      }
      
      return result;
    } catch (error) {
      console.error('Failed to save to vault:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Update existing conversation in vault
   */
  async updateInVault(
    conversation: Conversation,
    chatUrl?: string
  ): Promise<{ success: boolean; path?: string; error?: string }> {
    // For updates, we regenerate the entire file
    // This ensures consistency and handles any structural changes
    return this.saveToVault(conversation, chatUrl);
  }

  /**
   * Check if vault is accessible and writable
   */
  async checkVaultStatus(): Promise<{
    accessible: boolean;
    writable: boolean;
    path?: string;
    error?: string;
  }> {
    try {
      const result = await nativeMessaging.checkVault(this.config.vaultPath);
      
      return {
        accessible: result.exists || false,
        writable: result.is_writable || false,
        path: result.path,
        error: result.error
      };
    } catch (error) {
      return {
        accessible: false,
        writable: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * List existing chat files in vault
   */
  async listVaultChats(platform?: 'claude' | 'chatgpt' | 'gemini') {
    return nativeMessaging.listChats(this.config.vaultPath, platform);
  }

  /**
   * Track conversations for auto-update
   */
  private trackConversation(uuid: string, path: string): void {
    // Store in extension storage for tracking
    browser.storage.local.get(['trackedConversations']).then(result => {
      const tracked = result.trackedConversations || {};
      tracked[uuid] = {
        path,
        lastUpdated: new Date().toISOString()
      };
      browser.storage.local.set({ trackedConversations: tracked });
    });
  }

  /**
   * Get tracked conversation path
   */
  async getTrackedPath(uuid: string): Promise<string | null> {
    const result = await browser.storage.local.get(['trackedConversations']);
    const tracked = result.trackedConversations || {};
    return tracked[uuid]?.path || null;
  }

  /**
   * Format date as YYYY-MM-DD
   */
  private formatDate(timestamp?: string | number): string {
    const date = timestamp ? new Date(timestamp) : new Date();
    return date.toISOString().split('T')[0];
  }

  /**
   * Sanitize filename for file system
   */
  private sanitizeFileName(title: string): string {
    return title
      .replace(/[<>:"/\\|?*]/g, '-')  // Replace invalid chars
      .replace(/\s+/g, '-')            // Replace spaces with hyphens
      .replace(/-+/g, '-')             // Collapse multiple hyphens
      .replace(/^-|-$/g, '')           // Remove leading/trailing hyphens
      .substring(0, 100)               // Limit length
      .toLowerCase() || 'untitled';
  }

  /**
   * Capitalize first letter
   */
  private capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<ObsidianConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): ObsidianConfig {
    return { ...this.config };
  }
}

// Default configuration
export const defaultObsidianConfig: ObsidianConfig = {
  vaultPath: '',
  folderStructure: 'platform',
  includeTimestamps: true,
  includeArtifacts: true,
  includeTools: false,
  includeCitations: true,
  includeThinking: false,
  autoUpdate: true
};

// Singleton instance (will be configured from settings)
let formatter: ObsidianFormatter | null = null;

export function getObsidianFormatter(): ObsidianFormatter {
  if (!formatter) {
    // Load config from storage or use defaults
    formatter = new ObsidianFormatter(defaultObsidianConfig);
  }
  return formatter;
}

export function initObsidianFormatter(config: ObsidianConfig): ObsidianFormatter {
  formatter = new ObsidianFormatter(config);
  return formatter;
}
