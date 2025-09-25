// Core type definitions for Firefox AI Chat Manager

export interface Message {
  id: string;
  sender: 'user' | 'assistant' | 'system' | 'tool';
  timestamp?: string;
  content: string;
  
  // Optional enrichments
  thinking?: string;
  artifacts?: Artifact[];
  tools?: ToolCall[];
  citations?: Citation[];
  isMarked?: boolean;
  
  // Branching
  branch?: BranchInfo;
}

export interface Artifact {
  name: string;
  type: string;
  content: string;
}

export interface ToolCall {
  name: string;
  input: any;
  output: any;
}

export interface Citation {
  title: string;
  url: string;
  span?: [number, number];
}

export interface BranchInfo {
  parentId?: string;
  childrenIds?: string[];
  isBranchPoint?: boolean;
  activePath?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  platform: 'chatgpt' | 'claude' | 'gemini';
  url: string;
  messageCount: number;
  createdAt?: string;
  updatedAt?: string;
  messages: Message[];
  metadata?: ConversationMetadata;
}

export interface ConversationMetadata {
  author?: string;
  tags?: string[];
  isStarred?: boolean;
  exportFormat?: string;
  area?: 'tech' | 'personal' | 'work' | 'creative';
  summary?: string;
  status?: 'active' | 'archived';
  topics?: string[];
  complexity?: 'simple' | 'moderate' | 'complex';
  project?: string;
}

export interface Settings {
  vaultPath: string;
  autoSync: boolean;
  syncInterval: number;
  googleDriveEnabled?: boolean;
  encryptionEnabled?: boolean;
}

export interface ObsidianFrontmatter {
  title: string;
  platform: 'chatgpt' | 'claude' | 'gemini';
  chat_url: string;
  created: string;
  last_updated: string;
  message_count: number;
  tags: string[];
  type: 'ai-chat';
  area: 'tech' | 'personal' | 'work' | 'creative';
  summary: string;
  status: 'active' | 'archived';
  topics: string[];
  complexity: 'simple' | 'moderate' | 'complex';
  project?: string;
}