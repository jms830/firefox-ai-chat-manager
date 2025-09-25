/**
 * Parser Factory
 * Unified interface for platform-specific parsers
 */

import { ClaudeParser } from './claude-parser';
import { ChatGPTParser } from './chatgpt-parser';
import { GeminiParser } from './gemini-parser';
import type { Conversation } from '../../lib/types';

export interface BaseParser {
  extractFromDOM(): Conversation | null;
  setupObserver(callback: (conversation: Conversation) => void): void;
  cleanup(): void;
}

export type Platform = 'claude' | 'chatgpt' | 'gemini';

export class ParserFactory {
  /**
   * Create parser based on current platform
   */
  static createParser(platform: Platform): BaseParser {
    switch (platform) {
      case 'claude':
        return new ClaudeParser();
      case 'chatgpt':
        return new ChatGPTParser();
      case 'gemini':
        return new GeminiParser();
      default:
        throw new Error(`Unsupported platform: ${platform}`);
    }
  }

  /**
   * Detect current platform from URL
   */
  static detectPlatform(): Platform | null {
    const hostname = window.location.hostname;
    
    if (hostname.includes('claude.ai')) {
      return 'claude';
    }
    
    if (hostname.includes('chatgpt.com') || hostname.includes('chat.openai.com')) {
      return 'chatgpt';
    }
    
    if (hostname.includes('gemini.google.com')) {
      return 'gemini';
    }
    
    return null;
  }

  /**
   * Get parser for current platform
   */
  static getCurrentParser(): BaseParser | null {
    const platform = this.detectPlatform();
    return platform ? this.createParser(platform) : null;
  }
}

// Export all parsers
export { ClaudeParser } from './claude-parser';
export { ChatGPTParser } from './chatgpt-parser';
export { GeminiParser } from './gemini-parser';
