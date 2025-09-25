/**
 * Claude.ai DOM Parser
 * Extracts conversations from Claude's web interface
 */

import type { Conversation, Message } from '../../lib/types';

export class ClaudeParser {
  private observer: MutationObserver | null = null;
  
  /**
   * Extract current conversation from Claude's DOM
   */
  extractFromDOM(): Conversation | null {
    try {
      // Get conversation container
      const container = document.querySelector('[data-testid="conversation-container"]') ||
                       document.querySelector('div.flex.flex-col.gap-3') ||
                       document.querySelector('main');
      
      if (!container) {
        console.log('Claude container not found');
        return null;
      }
      
      // Extract messages
      const messages = this.extractMessages(container);
      
      // Extract metadata
      const meta = this.extractMetadata();
      
      return {
        meta_info: meta,
        chat_history: messages
      };
    } catch (error) {
      console.error('Failed to extract Claude conversation:', error);
      return null;
    }
  }

  /**
   * Extract messages from DOM
   */
  private extractMessages(container: Element): Message[] {
    const messages: Message[] = [];
    
    // Claude uses different selectors based on version
    const messageElements = container.querySelectorAll(
      '[data-testid^="message-"], ' +
      'div.group.relative, ' +
      'div[class*="message-content"]'
    );
    
    messageElements.forEach(element => {
      const message = this.parseMessage(element);
      if (message) {
        messages.push(message);
      }
    });
    
    return messages;
  }

  /**
   * Parse individual message element
   */
  private parseMessage(element: Element): Message | null {
    try {
      // Determine sender
      const isUser = element.classList.contains('user-message') ||
                    element.querySelector('[data-testid="user-message"]') !== null ||
                    element.textContent?.includes('You') ||
                    element.querySelector('.text-text-300') !== null;
      
      const sender = isUser ? 'user' : 'assistant';
      
      // Extract content
      const contentEl = element.querySelector('[data-testid="message-content"]') ||
                       element.querySelector('.prose') ||
                       element.querySelector('div[class*="whitespace-pre-wrap"]') ||
                       element;
      
      const content = this.extractTextContent(contentEl);
      
      if (!content) return null;
      
      // Extract timestamp if available
      const timestamp = this.extractTimestamp(element);
      
      // Check for thinking content
      const thinking = this.extractThinking(element);
      
      // Check for artifacts
      const artifacts = this.extractArtifacts(element);
      
      // Generate message ID
      const id = element.getAttribute('data-message-id') || 
                this.generateMessageId(content);
      
      return {
        id,
        sender,
        content,
        timestamp,
        thinking,
        artifacts
      };
    } catch (error) {
      console.error('Failed to parse message:', error);
      return null;
    }
  }

  /**
   * Extract text content from element
   */
  private extractTextContent(element: Element): string {
    // Clone to avoid modifying DOM
    const clone = element.cloneNode(true) as Element;
    
    // Remove code blocks temporarily to handle them separately
    const codeBlocks = clone.querySelectorAll('pre');
    codeBlocks.forEach(block => {
      const code = block.textContent || '';
      const placeholder = document.createElement('div');
      placeholder.textContent = `\`\`\`\n${code}\n\`\`\``;
      block.replaceWith(placeholder);
    });
    
    return clone.textContent?.trim() || '';
  }

  /**
   * Extract thinking/chain-of-thought content
   */
  private extractThinking(element: Element): string | undefined {
    const thinkingEl = element.querySelector('[data-testid="thinking-content"]') ||
                      element.querySelector('details summary:has-text("Thinking")');
    
    if (thinkingEl) {
      const content = thinkingEl.parentElement?.querySelector('div')?.textContent;
      return content?.trim();
    }
    
    return undefined;
  }

  /**
   * Extract artifacts (code, documents, etc.)
   */
  private extractArtifacts(element: Element): Message['artifacts'] {
    const artifacts: Message['artifacts'] = [];
    
    // Look for artifact containers
    const artifactElements = element.querySelectorAll('[data-testid="artifact"]');
    
    artifactElements.forEach(artifactEl => {
      const name = artifactEl.querySelector('[data-testid="artifact-name"]')?.textContent || 'Untitled';
      const type = artifactEl.getAttribute('data-artifact-type') || 'code';
      const content = artifactEl.querySelector('pre')?.textContent || '';
      
      artifacts.push({ name, type, content });
    });
    
    return artifacts.length > 0 ? artifacts : undefined;
  }

  /**
   * Extract timestamp from message
   */
  private extractTimestamp(element: Element): string | undefined {
    const timeEl = element.querySelector('time') ||
                  element.querySelector('[datetime]');
    
    if (timeEl) {
      return timeEl.getAttribute('datetime') || undefined;
    }
    
    return new Date().toISOString();
  }

  /**
   * Extract conversation metadata
   */
  private extractMetadata(): Conversation['meta_info'] {
    // Get conversation ID from URL
    const urlMatch = window.location.pathname.match(/\/chat\/([^\/]+)/);
    const uuid = urlMatch?.[1] || this.generateConversationId();
    
    // Get title from document or sidebar
    const titleEl = document.querySelector('[data-testid="conversation-title"]') ||
                   document.querySelector('h1') ||
                   document.querySelector('title');
    
    const title = titleEl?.textContent?.trim() || 'Claude Conversation';
    
    return {
      uuid,
      title,
      platform: 'claude',
      source: window.location.href,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  /**
   * Setup DOM observer for real-time updates
   */
  setupObserver(callback: (conversation: Conversation) => void): void {
    if (this.observer) {
      this.observer.disconnect();
    }
    
    this.observer = new MutationObserver(() => {
      const conversation = this.extractFromDOM();
      if (conversation) {
        callback(conversation);
      }
    });
    
    const target = document.querySelector('main') || document.body;
    
    this.observer.observe(target, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  /**
   * Cleanup observer
   */
  cleanup(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }

  /**
   * Generate message ID from content
   */
  private generateMessageId(content: string): string {
    return `msg_${Date.now()}_${content.substring(0, 10).replace(/\s/g, '')}`;
  }

  /**
   * Generate conversation ID
   */
  private generateConversationId(): string {
    return `claude_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  }
}
