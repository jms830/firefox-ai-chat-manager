/**
 * Markdown Generator for Obsidian
 * Creates markdown files with exact YAML frontmatter format
 */

import type { Conversation, Message, ObsidianFrontmatter } from './types';

export class MarkdownGenerator {
  /**
   * Generate complete markdown file with YAML frontmatter
   */
  static generateMarkdown(
    conversation: Conversation,
    config: {
      chatUrl?: string;
      customProperties?: Record<string, any>;
    } = {}
  ): string {
    const frontmatter = this.generateFrontmatter(conversation, config.chatUrl);
    const yamlStr = this.toYAML({
      ...frontmatter,
      ...config.customProperties
    });
    
    let markdown = `---\n${yamlStr}---\n\n`;
    
    // Add conversation path indicator explanation
    markdown += '👉 - Indicates the current conversation path\n\n';
    
    // Format messages
    conversation.chat_history.forEach(msg => {
      const formatted = this.formatMessage(msg);
      markdown += formatted + '\n\n';
    });
    
    return markdown.trim();
  }

  /**
   * Generate YAML frontmatter matching exact requirements
   */
  static generateFrontmatter(
    conversation: Conversation,
    chatUrl?: string
  ): ObsidianFrontmatter {
    const meta = conversation.meta_info;
    const messages = conversation.chat_history;
    
    // Format dates as YYYY-MM-DD
    const created = meta.createdAt 
      ? new Date(meta.createdAt).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0];
    
    const updated = meta.updatedAt
      ? new Date(meta.updatedAt).toISOString().split('T')[0]
      : created;
    
    return {
      title: meta.title || 'Untitled Chat',
      platform: meta.platform,
      chat_url: chatUrl || this.generateChatUrl(meta),
      created,
      last_updated: updated,
      message_count: messages.length,
      tags: [
        `platform/${meta.platform}`,
        'ai-chat',
        ...(meta.tags || [])
      ],
      type: 'ai-chat',
      area: this.detectArea(conversation),
      summary: this.generateSummary(conversation),
      status: meta.isStarred ? 'active' : 'archived',
      topics: this.extractTopics(conversation),
      complexity: this.assessComplexity(conversation),
      project: this.suggestProject(conversation)
    };
  }

  /**
   * Format individual message with timestamp and emoji indicators
   */
  static formatMessage(message: Message): string {
    const timestamp = this.formatTimestamp(message.timestamp);
    const icon = message.sender === 'user' ? '👤 User' : '🤖 Assistant';
    
    let formatted = `<i>[${timestamp}]</i> 👉 <b>${icon}</b>: \n`;
    formatted += message.content;
    
    // Include thinking content if present
    if (message.thinking) {
      formatted += '\n\n<details><summary>Thinking...</summary>\n';
      formatted += message.thinking;
      formatted += '\n</details>';
    }
    
    // Include artifacts if present
    if (message.artifacts && message.artifacts.length > 0) {
      formatted += '\n\n**Artifacts:**';
      message.artifacts.forEach(artifact => {
        formatted += `\n- ${artifact.name} (${artifact.type})`;
        if (artifact.content) {
          formatted += '\n```' + (artifact.type || '') + '\n';
          formatted += artifact.content;
          formatted += '\n```';
        }
      });
    }
    
    // Include tool usage if present
    if (message.tools && message.tools.length > 0) {
      formatted += '\n\n**Tools Used:**';
      message.tools.forEach(tool => {
        formatted += `\n- ${tool.name}`;
      });
    }
    
    // Include citations if present
    if (message.citations && message.citations.length > 0) {
      formatted += '\n\n**References:**';
      message.citations.forEach(cite => {
        formatted += `\n- [${cite.title}](${cite.url})`;
      });
    }
    
    return formatted;
  }

  /**
   * Format timestamp as M/D/YYYY, h:mm:ss AM/PM
   */
  static formatTimestamp(iso?: string): string {
    if (!iso) return new Date().toLocaleString('en-US');
    
    const date = new Date(iso);
    return date.toLocaleString('en-US', {
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  }

  /**
   * Convert object to YAML format
   */
  static toYAML(obj: any, indent = 0): string {
    const spaces = ' '.repeat(indent);
    let yaml = '';
    
    for (const [key, value] of Object.entries(obj)) {
      if (value === null || value === undefined) continue;
      
      yaml += spaces + key + ': ';
      
      if (Array.isArray(value)) {
        if (value.length === 0) {
          yaml += '[]\n';
        } else {
          yaml += '\n';
          value.forEach(item => {
            yaml += spaces + '  - ' + 
              (typeof item === 'object' ? '\n' + this.toYAML(item, indent + 4) : item) + 
              '\n';
          });
        }
      } else if (typeof value === 'object') {
        yaml += '\n' + this.toYAML(value, indent + 2);
      } else if (typeof value === 'string' && (value.includes('\n') || value.includes('"'))) {
        yaml += '"' + value.replace(/"/g, '\\"') + '"\n';
      } else if (typeof value === 'string' && value.includes('[[')) {
        yaml += '"' + value + '"\n';
      } else {
        yaml += value + '\n';
      }
    }
    
    return yaml;
  }
  /**
   * Detect conversation area based on content analysis
   */
  static detectArea(conversation: Conversation): 'tech' | 'personal' | 'work' | 'creative' {
    const content = conversation.chat_history
      .map(m => m.content.toLowerCase())
      .join(' ');
    
    // Tech indicators
    if (/\b(code|programming|software|api|database|server|bug|debug|function|algorithm)\b/.test(content)) {
      return 'tech';
    }
    
    // Work indicators
    if (/\b(meeting|project|deadline|report|presentation|colleague|team|budget)\b/.test(content)) {
      return 'work';
    }
    
    // Creative indicators
    if (/\b(story|poem|creative|art|design|music|writing|novel|character)\b/.test(content)) {
      return 'creative';
    }
    
    // Default to personal
    return 'personal';
  }

  /**
   * Generate automatic summary of conversation
   */
  static generateSummary(conversation: Conversation): string {
    const messages = conversation.chat_history;
    if (messages.length === 0) return 'Empty conversation';
    
    // Get first user message as context
    const firstUserMsg = messages.find(m => m.sender === 'user');
    if (!firstUserMsg) return 'AI-initiated conversation';
    
    // Extract key topic from first message
    const topic = firstUserMsg.content
      .substring(0, 200)
      .replace(/\n/g, ' ')
      .trim();
    
    const platform = conversation.meta_info.platform;
    const messageCount = messages.length;
    
    return `${platform.charAt(0).toUpperCase() + platform.slice(1)} conversation with ${messageCount} messages about: ${topic}...`;
  }

  /**
   * Extract main topics from conversation
   */
  static extractTopics(conversation: Conversation): string[] {
    const topics = new Set<string>();
    const content = conversation.chat_history
      .map(m => m.content)
      .join(' ');
    
    // Common topic patterns
    const patterns = [
      /\b(javascript|typescript|python|react|vue|angular|node|java|c\+\+|rust)\b/gi,
      /\b(ai|machine learning|neural network|gpt|claude|gemini)\b/gi,
      /\b(docker|kubernetes|aws|azure|cloud|devops)\b/gi,
      /\b(math|physics|science|biology|chemistry)\b/gi,
      /\b(writing|editing|grammar|essay|report)\b/gi,
      /\b(business|marketing|sales|finance|economics)\b/gi
    ];
    
    patterns.forEach(pattern => {
      const matches = content.match(pattern);
      if (matches) {
        matches.forEach(match => topics.add(match.toLowerCase()));
      }
    });
    
    // Add platform as topic
    topics.add(conversation.meta_info.platform);
    
    return Array.from(topics).slice(0, 5); // Limit to 5 topics
  }

  /**
   * Assess conversation complexity
   */
  static assessComplexity(conversation: Conversation): 'simple' | 'moderate' | 'complex' {
    const messages = conversation.chat_history;
    
    // Factors for complexity
    const messageCount = messages.length;
    const avgMessageLength = messages.reduce((sum, m) => sum + m.content.length, 0) / messages.length;
    const hasCode = messages.some(m => m.content.includes('```'));
    const hasArtifacts = messages.some(m => m.artifacts && m.artifacts.length > 0);
    const hasTools = messages.some(m => m.tools && m.tools.length > 0);
    
    // Scoring
    let score = 0;
    if (messageCount > 20) score += 2;
    else if (messageCount > 10) score += 1;
    
    if (avgMessageLength > 500) score += 2;
    else if (avgMessageLength > 200) score += 1;
    
    if (hasCode) score += 1;
    if (hasArtifacts) score += 1;
    if (hasTools) score += 1;
    
    // Determine complexity
    if (score >= 4) return 'complex';
    if (score >= 2) return 'moderate';
    return 'simple';
  }

  /**
   * Suggest project based on content
   */
  static suggestProject(conversation: Conversation): string | undefined {
    const content = conversation.chat_history
      .map(m => m.content.toLowerCase())
      .join(' ');
    
    // Project patterns
    const projectPatterns = [
      { pattern: /\b(firefox|extension|addon|webextension)\b/, project: 'Firefox Extension' },
      { pattern: /\b(obsidian|vault|markdown|notes)\b/, project: 'Obsidian' },
      { pattern: /\b(react|vue|angular|frontend)\b/, project: 'Frontend Development' },
      { pattern: /\b(node|express|backend|api)\b/, project: 'Backend Development' },
      { pattern: /\b(python|django|flask|fastapi)\b/, project: 'Python Project' },
      { pattern: /\b(docker|kubernetes|devops|ci\/cd)\b/, project: 'DevOps' },
      { pattern: /\b(computer|pc|laptop|hardware)\b/, project: 'Computer' }
    ];
    
    for (const { pattern, project } of projectPatterns) {
      if (pattern.test(content)) {
        return `[[${project}]]`;
      }
    }
    
    return undefined;
  }

  /**
   * Generate chat URL based on platform and ID
   */
  static generateChatUrl(meta: Conversation['meta_info']): string {
    const uuid = meta.uuid;
    
    switch (meta.platform) {
      case 'chatgpt':
        return `https://chatgpt.com/c/${uuid}`;
      case 'claude':
        return `https://claude.ai/chat/${uuid}`;
      case 'gemini':
        return `https://gemini.google.com/app/${uuid}`;
      default:
        return meta.source || '#';
    }
  }
}
