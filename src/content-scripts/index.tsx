// Content script entry point - runs on AI chat platforms
// Detects platform and initializes appropriate parser

import React from 'react';
import ReactDOM from 'react-dom/client';
import { ParserFactory, type BaseParser } from './parsers';
import { generateMarkdown } from '../lib/markdown-generator';
import { getObsidianFormatter } from '../lib/obsidian-formatter';
import type { Conversation, Message } from '../lib/types';

// Global parser instance
let parser: BaseParser | null = null;

// Initialize content script
const initContentScript = () => {
  const platform = ParserFactory.detectPlatform();
  
  if (!platform) {
    console.log('AI Chat Manager: Unknown platform');
    return;
  }
  
  console.log(`AI Chat Manager: Initialized on ${platform}`);
  
  // Initialize parser for this platform
  parser = ParserFactory.createParser(platform);
  
  // Create floating action button
  const fabContainer = document.createElement('div');
  fabContainer.id = 'ai-chat-manager-fab';
  document.body.appendChild(fabContainer);
  
  // Mount React component
  const root = ReactDOM.createRoot(fabContainer);
  root.render(<FloatingActionButton platform={platform} />);
  
  // Start observing DOM for chat updates
  if (parser) {
    parser.setupObserver(handleConversationUpdate);
  }
};

// Toast notification component
const Toast: React.FC<{ message: string; type: 'success' | 'error' }> = ({ message, type }) => (
  <div style={{
    position: 'fixed',
    top: '20px',
    right: '20px',
    padding: '12px 20px',
    borderRadius: '8px',
    background: type === 'success' ? '#10b981' : '#ef4444',
    color: 'white',
    boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
    zIndex: 10000,
    animation: 'slideIn 0.3s ease-out'
  }}>
    {message}
  </div>
);

// Floating action button component
const FloatingActionButton: React.FC<{ platform: string }> = ({ platform }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [toast, setToast] = React.useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isCapturing, setIsCapturing] = React.useState(false);
  
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };
  
  const handleCapture = async () => {
    if (isCapturing) return;
    
    setIsCapturing(true);
    try {
      const result = await captureAndWriteToVault(platform);
      if (result.success) {
        showToast('✅ Captured to Obsidian vault');
      } else {
        showToast(`❌ ${result.error || 'Failed to capture'}`, 'error');
      }
    } catch (error) {
      showToast('❌ Capture failed', 'error');
      console.error('Capture error:', error);
    } finally {
      setIsCapturing(false);
      setIsOpen(false);
    }
  };
  
  const handleSync = async () => {
    try {
      const response = await browser.runtime.sendMessage({ type: 'REQUEST_SYNC' });
      if (response?.success) {
        showToast('✅ Sync completed');
      } else {
        showToast('❌ Sync failed', 'error');
      }
    } catch (error) {
      showToast('❌ Sync failed', 'error');
    }
  };
  
  return (
    <>
      {toast && <Toast message={toast.message} type={toast.type} />}
      <div style={{
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      zIndex: 9999
    }}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        style={{
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          background: '#4F46E5',
          color: 'white',
          border: 'none',
          cursor: 'pointer',
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
        }}>
        📝
      </button>
      {isOpen && (
        <div style={{
          position: 'absolute',
          bottom: '70px',
          right: '0',
          background: 'white',
          borderRadius: '8px',
          padding: '10px',
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
        }}>
          <button onClick={handleCapture}>Capture Chat</button>
          <button onClick={handleSync}>Sync to Obsidian</button>
        </div>
      )}
    </div>
    </>
  );
};

// Observe DOM changes for auto-capture with parsers
const observeChatUpdates = (platform: string) => {
  // This is now handled by parser.setupObserver in initContentScript
  // Keeping this function for backward compatibility if needed
  console.log(`Using parser observer for ${platform}`);
};

// Throttled capture function
let captureTimeout: NodeJS.Timeout;
const throttledCapture = (platform: string) => {
  clearTimeout(captureTimeout);
  captureTimeout = setTimeout(() => {
    captureCurrentChat(platform);
  }, 1000);
};

// Handle conversation updates from parser observer
const handleConversationUpdate = (conversation: Conversation) => {
  console.log('Auto-captured conversation update:', conversation.meta_info.title);
  
  // Send to background for storage and potential auto-sync
  browser.runtime.sendMessage({
    type: 'CONVERSATION_UPDATE',
    data: {
      conversation,
      url: window.location.href,
      timestamp: new Date().toISOString()
    }
  });
};

// Capture and write conversation to Obsidian vault
const captureAndWriteToVault = async (platform: string): Promise<{ success: boolean; error?: string }> => {
  try {
    if (!parser) {
      return { success: false, error: 'Parser not initialized' };
    }
    
    // Extract conversation from DOM
    const conversation = parser.extractFromDOM();
    if (!conversation || conversation.chat_history.length === 0) {
      return { success: false, error: 'No conversation found' };
    }
    
    // Generate markdown
    const markdown = generateMarkdown(conversation, {
      includeTimestamps: true,
      includeArtifacts: true,
      includeTools: true,
      includeCitations: true
    });
    
    // Get vault path from storage
    const { vaultPath } = await browser.storage.local.get('vaultPath');
    if (!vaultPath) {
      return { success: false, error: 'Vault path not configured' };
    }
    
    // Get formatted file path
    const formatter = getObsidianFormatter();
    const filePath = formatter.getFilePath(conversation);
    
    // Send to background script for native writing
    const response = await browser.runtime.sendMessage({
      type: 'WRITE_TO_VAULT',
      data: {
        vaultPath,
        filePath,
        content: markdown,
        conversation
      }
    });
    
    if (response?.success) {
      return { success: true };
    } else {
      return { success: false, error: response?.error || 'Failed to write file' };
    }
  } catch (error) {
    console.error('Capture error:', error);
    return { success: false, error: error.message || 'Unknown error' };
  }
};

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initContentScript);
} else {
  initContentScript();
}