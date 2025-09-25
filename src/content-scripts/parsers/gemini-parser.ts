/**
 * Gemini DOM Parser
 * Extracts conversations from Google Gemini's web interface
 */

import type { Conversation, Message } from '../../lib/types';

export class GeminiParser {
  private observer: MutationObserver | null = null;
  
  /**
   * Extract current conversation from Gemini's DOM
   */
  extractFromDOM(): Conversation | null {
    try {
      // Get conversation container
      const container = document.querySelector('[data-conversation-id]') ||
                       document.querySelector('c-wiz[jsrenderer*="conversation"]') ||
                       document.querySelector('[role="main"]') ||
                       document.querySelector('.conversation-container');
      
      if (!container) {
        console.log('Gemini container not found');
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
      console.error('Failed to extract Gemini conversation:', error);
      return null;
    }
  }

  /**
   * Extract messages from DOM
   */
  private extractMessages(container: Element): Message[] {
    const messages: Message[] = [];
    
    // Gemini message structure - uses model-response pairs
    const messageElements = container.querySelectorAll(
      '[data-message-type], ' +
      'message-content, ' +
      '.message-wrapper, ' +
      '[class*="response-container"], ' +
      '[class*="query-container"]'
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
      const messageType = element.getAttribute('data-message-type');
      const isUser = messageType === 'user' ||
                    element.classList.contains('query-container') ||
                    element.querySelector('.query-text') !== null ||
                    element.querySelector('[aria-label*="You"]') !== null;
      
      const sender = isUser ? 'user' : 'assistant';
      
      // Extract content based on message type
      const contentEl = isUser
        ? element.querySelector('.query-text, [class*="user-message"]')
        : element.querySelector('.response-text, .markdown-content, [class*="model-response"]');
      
      const content = this.extractTextContent(contentEl || element);
      
      if (!content) return null;
      
      // Extract timestamp
      const timestamp = this.extractTimestamp(element);
      
      // Check for code execution results
      const tools = this.extractCodeExecution(element);
      
      // Check for web search results
      const citations = this.extractWebResults(element);
      
      // Check for generated content (images, etc.)
      const artifacts = this.extractGeneratedContent(element);
      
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
      console.error('Failed to parse Gemini message:', error);
      return null;
    }
  }

  /**
   * Extract text content preserving formatting
   */
  private extractTextContent(element: Element): string {
    const clone = element.cloneNode(true) as Element;
    
    // Handle code blocks
    const codeBlocks = clone.querySelectorAll('pre, .code-block');
    codeBlocks.forEach(block => {
      const language = block.getAttribute('data-language') || '';
      const code = block.querySelector('code')?.textContent || block.textContent || '';
      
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
    
    // Handle lists
    const lists = clone.querySelectorAll('ul, ol');
    lists.forEach(list => {
      const items = list.querySelectorAll('li');
      const isOrdered = list.tagName === 'OL';
      let listText = '\n';
      
      items.forEach((item, index) => {
        const prefix = isOrdered ? `${index + 1}. ` : '- ';
        listText += prefix + item.textContent?.trim() + '\n';
      });
      
      const placeholder = document.createElement('div');
      placeholder.textContent = listText;
      list.replaceWith(placeholder);
    });
    
    return clone.textContent?.trim() || '';
  }

  /**
   * Extract code execution results
   */
  private extractCodeExecution(element: Element): Message['tools'] {
    const tools: Message['tools'] = [];
    
    // Look for code execution containers
    const codeExecutions = element.querySelectorAll(
      '[data-code-execution], ' +
      '.code-execution-result, ' +
      '[class*="python-output"]'
    );
    
    codeExecutions.forEach(execution => {
      const code = execution.querySelector('.input-code')?.textContent || '';
      const output = execution.querySelector('.output-result')?.textContent || '';
      
      if (code || output) {
        tools.push({
          name: 'Python Execution',
          input: { code },
          output: { result: output }
        });
      }
    });
    
    return tools.length > 0 ? tools : undefined;
  }

  /**
   * Extract web search results and citations
   */
  private extractWebResults(element: Element): Message['citations'] {
    const citations: Message['citations'] = [];
    
    // Look for web search results
    const searchResults = element.querySelectorAll(
      '[data-search-result], ' +
      '.search-result-card, ' +
      'a[href^="http"][class*="source"]'
    );
    
    searchResults.forEach(result => {
      const url = result.getAttribute('href') || 
                 result.querySelector('a')?.getAttribute('href') || '';
      const title = result.querySelector('.source-title')?.textContent ||
                   result.textContent?.substring(0, 100) || '';
      
      if (url && !citations.some(c => c.url === url)) {
        citations.push({ title, url });
      }
    });
    
    // Also check for inline citations
    const inlineCitations = element.querySelectorAll('sup a[href]');
    inlineCitations.forEach(cite => {
      const url = cite.getAttribute('href') || '';
      const title = cite.getAttribute('title') || cite.textContent || '';
      
      if (url && !citations.some(c => c.url === url)) {
        citations.push({ title, url });
      }
    });
    
    return citations.length > 0 ? citations : undefined;
  }

  /**
   * Extract generated content (images, charts, etc.)
   */
  private extractGeneratedContent(element: Element): Message['artifacts'] {
    const artifacts: Message['artifacts'] = [];
    
    // Look for generated images
    const images = element.querySelectorAll(
      'img[src*="gemini-generated"], ' +
      'img[alt*="Generated"], ' +
      '.generated-image'
    );
    
    images.forEach(img => {
      artifacts.push({
        name: img.getAttribute('alt') || 'Generated Image',
        type: 'image',
        content: img.getAttribute('src') || ''
      });
    });
    
    // Look for charts/graphs
    const charts = element.querySelectorAll('.chart-container, canvas[data-chart]');
    charts.forEach(chart => {
      artifacts.push({
        name: 'Generated Chart',
        type: 'chart',
        content: chart.getAttribute('data-chart-data') || ''
      });
    });
    
    return artifacts.length > 0 ? artifacts : undefined;
  }

  /**
   * Extract timestamp
   */
  private extractTimestamp(element: Element): string | undefined {
    const timeEl = element.querySelector('time, [datetime], .timestamp');
    
    if (timeEl) {
      return timeEl.getAttribute('datetime') || 
             timeEl.getAttribute('data-timestamp') ||
             undefined;
    }
    
    return new Date().toISOString();
  }

  /**
   * Extract conversation metadata
   */
  private extractMetadata(): Conversation['meta_info'] {
    // Try to get conversation ID from URL or DOM
    const urlMatch = window.location.pathname.match(/\/app\/([^\/]+)/);
    const conversationEl = document.querySelector('[data-conversation-id]');
    const uuid = urlMatch?.[1] || 
                conversationEl?.getAttribute('data-conversation-id') ||
                this.generateConversationId();
    
    // Get title - Gemini shows it in the sidebar or header
    const titleEl = document.querySelector('[data-conversation-title]') ||
                   document.querySelector('.conversation-title') ||
                   document.querySelector('h1') ||
                   document.querySelector('title');
    
    let title = 'Gemini Conversation';
    if (titleEl) {
      title = titleEl.textContent?.replace(' - Gemini', '').trim() || title;
    }
    
    return {
      uuid,
      title,
      platform: 'gemini',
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
    
    // Debounce to avoid excessive updates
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
    
    // Observe the main container
    const target = document.querySelector('[role="main"]') || 
                  document.querySelector('.conversation-container') ||
                  document.body;
    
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
   * Generate message ID
   */
  private generateMessageId(content: string): string {
    return `msg_${Date.now()}_${content.substring(0, 10).replace(/\s/g, '')}`;
  }

  /**
   * Generate conversation ID
   */
  private generateConversationId(): string {
    return `gemini_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  }
}
