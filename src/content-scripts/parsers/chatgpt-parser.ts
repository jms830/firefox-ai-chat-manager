/**
 * ChatGPT DOM Parser
 * Extracts conversations from ChatGPT/OpenAI's web interface
 */

import type { Conversation, Message } from '../../lib/types';

export class ChatGPTParser {
  private observer: MutationObserver | null = null;
  
  /**
   * Extract current conversation from ChatGPT's DOM
   */
  extractFromDOM(): Conversation | null {
    try {
      // Get main conversation container
      const container = document.querySelector('main') ||
                       document.querySelector('[role="main"]') ||
                       document.querySelector('div[class*="thread"]');
      
      if (!container) {
        console.log('ChatGPT container not found');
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
      console.error('Failed to extract ChatGPT conversation:', error);
      return null;
    }
  }

  /**
   * Extract messages from DOM
   */
  private extractMessages(container: Element): Message[] {
    const messages: Message[] = [];
    
    // ChatGPT message structure
    const messageGroups = container.querySelectorAll(
      'div[data-message-author-role], ' +
      'div.group, ' +
      'div[class*="ConversationItem"], ' +
      'article'
    );
    
    messageGroups.forEach(element => {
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
      // Determine sender from data attribute or class
      const role = element.getAttribute('data-message-author-role') ||
                  element.querySelector('[data-message-author-role]')?.getAttribute('data-message-author-role');
      
      const isUser = role === 'user' ||
                    element.classList.contains('user-message') ||
                    element.querySelector('.text-token-text-primary') !== null ||
                    element.textContent?.includes('You');
      
      const sender = isUser ? 'user' : 'assistant';
      
      // Extract message content
      const contentEl = element.querySelector('.markdown') ||
                       element.querySelector('[data-message-content]') ||
                       element.querySelector('div.whitespace-pre-wrap') ||
                       element.querySelector('.text-base');
      
      const content = this.extractTextContent(contentEl || element);
      
      if (!content) return null;
      
      // Extract timestamp
      const timestamp = this.extractTimestamp(element);
      
      // Check for code interpreter/tools
      const tools = this.extractTools(element);
      
      // Check for web browsing citations
      const citations = this.extractCitations(element);
      
      // Check for DALL-E images or other artifacts
      const artifacts = this.extractArtifacts(element);
      
      // Generate message ID
      const id = element.getAttribute('data-message-id') ||
                this.generateMessageId(content);
      
      return {
        id,
        sender,
        content,
        timestamp,
        tools,
        citations,
        artifacts
      };
    } catch (error) {
      console.error('Failed to parse ChatGPT message:', error);
      return null;
    }
  }

  /**
   * Extract text content handling markdown and code blocks
   */
  private extractTextContent(element: Element): string {
    const clone = element.cloneNode(true) as Element;
    
    // Handle code blocks with proper formatting
    const codeBlocks = clone.querySelectorAll('pre');
    codeBlocks.forEach(block => {
      const codeEl = block.querySelector('code');
      const language = codeEl?.className.match(/language-(\w+)/)?.[1] || '';
      const code = codeEl?.textContent || block.textContent || '';
      
      const placeholder = document.createElement('div');
      placeholder.textContent = `\`\`\`${language}\n${code}\n\`\`\``;
      block.replaceWith(placeholder);
    });
    
    // Handle inline code
    const inlineCode = clone.querySelectorAll('code:not(pre code)');
    inlineCode.forEach(code => {
      const placeholder = document.createElement('span');
      placeholder.textContent = `\`${code.textContent}\``;
      code.replaceWith(placeholder);
    });
    
    return clone.textContent?.trim() || '';
  }

  /**
   * Extract tool usage (Code Interpreter, Plugins, etc.)
   */
  private extractTools(element: Element): Message['tools'] {
    const tools: Message['tools'] = [];
    
    // Look for tool usage indicators
    const toolElements = element.querySelectorAll(
      '[data-tool-call], ' +
      'div[class*="tool-"], ' +
      'div[class*="code-interpreter"]'
    );
    
    toolElements.forEach(toolEl => {
      const toolName = toolEl.getAttribute('data-tool-name') ||
                      toolEl.querySelector('.font-semibold')?.textContent ||
                      'Code Interpreter';
      
      const input = toolEl.querySelector('[data-tool-input]')?.textContent || '';
      const output = toolEl.querySelector('[data-tool-output]')?.textContent || '';
      
      tools.push({
        name: toolName,
        input: input ? JSON.parse(input) : {},
        output: output ? JSON.parse(output) : {}
      });
    });
    
    return tools.length > 0 ? tools : undefined;
  }

  /**
   * Extract web browsing citations
   */
  private extractCitations(element: Element): Message['citations'] {
    const citations: Message['citations'] = [];
    
    // Look for citation links
    const citationElements = element.querySelectorAll(
      'a[href^="http"][target="_blank"], ' +
      'sup a, ' +
      'span[class*="citation"]'
    );
    
    citationElements.forEach(citeEl => {
      const url = citeEl.getAttribute('href') || '';
      const title = citeEl.textContent || url;
      
      if (url && !citations.some(c => c.url === url)) {
        citations.push({ title, url });
      }
    });
    
    return citations.length > 0 ? citations : undefined;
  }

  /**
   * Extract artifacts (images, files, etc.)
   */
  private extractArtifacts(element: Element): Message['artifacts'] {
    const artifacts: Message['artifacts'] = [];
    
    // Look for DALL-E images
    const images = element.querySelectorAll('img[src*="dalle"], img[alt*="Generated"]');
    images.forEach(img => {
      artifacts.push({
        name: img.getAttribute('alt') || 'Generated Image',
        type: 'image',
        content: img.getAttribute('src') || ''
      });
    });
    
    // Look for downloadable files
    const files = element.querySelectorAll('a[download]');
    files.forEach(file => {
      artifacts.push({
        name: file.getAttribute('download') || 'File',
        type: 'file',
        content: file.getAttribute('href') || ''
      });
    });
    
    return artifacts.length > 0 ? artifacts : undefined;
  }

  /**
   * Extract timestamp
   */
  private extractTimestamp(element: Element): string | undefined {
    const timeEl = element.querySelector('time') ||
                  element.querySelector('[datetime]');
    
    if (timeEl) {
      return timeEl.getAttribute('datetime') || undefined;
    }
    
    // ChatGPT doesn't always show timestamps, use current time
    return new Date().toISOString();
  }

  /**
   * Extract conversation metadata
   */
  private extractMetadata(): Conversation['meta_info'] {
    // Extract conversation ID from URL
    const urlMatch = window.location.pathname.match(/\/c\/([^\/]+)/);
    const uuid = urlMatch?.[1] || this.generateConversationId();
    
    // Get title from sidebar or document
    const titleEl = document.querySelector('nav a.bg-token-surface-primary') ||
                   document.querySelector('[data-state="open-sidebar"] .truncate') ||
                   document.querySelector('title');
    
    let title = 'ChatGPT Conversation';
    if (titleEl) {
      title = titleEl.textContent?.replace(' - ChatGPT', '').trim() || title;
    }
    
    return {
      uuid,
      title,
      platform: 'chatgpt',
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
    
    // Debounce callback to avoid excessive updates
    let timeout: NodeJS.Timeout;
    const debouncedCallback = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        const conversation = this.extractFromDOM();
        if (conversation) {
          callback(conversation);
        }
      }, 500);
    };
    
    this.observer = new MutationObserver(debouncedCallback);
    
    const target = document.querySelector('main') || document.body;
    
    this.observer.observe(target, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: false // Avoid excessive triggers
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
   * Generate message ID
   */
  private generateMessageId(content: string): string {
    return `msg_${Date.now()}_${content.substring(0, 10).replace(/\s/g, '')}`;
  }

  /**
   * Generate conversation ID
   */
  private generateConversationId(): string {
    return `chatgpt_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  }
}
