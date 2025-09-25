// Firefox extension background service worker
// Handles message passing, native messaging, and extension lifecycle

import { nativeMessaging } from '../lib/native-messaging';
import { initObsidianFormatter, getObsidianFormatter } from '../lib/obsidian-formatter';
import type { Conversation } from '../lib/types';

console.log('AI Chat Manager - Background service worker started');

// Initialize native messaging connection
nativeMessaging.connect().then(connected => {
  console.log('Native messaging connected:', connected);
});

// Message handler for content scripts and popup
browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request.type);
  
  switch (request.type) {
    case 'CHAT_CAPTURED':
    case 'CONVERSATION_UPDATE':
      // Store captured chat data and optionally sync
      handleChatCapture(request.data, sender.tab).then(sendResponse);
      return true; // Will respond asynchronously
      
    case 'WRITE_TO_VAULT':
      // Write conversation to Obsidian vault via native messaging
      writeToVault(request.data).then(sendResponse);
      return true;
      
    case 'REQUEST_SYNC':
      // Manual Obsidian sync trigger
      syncToObsidian(request.data).then(sendResponse);
      return true;
      
    case 'SEARCH_QUERY':
      // Handle search request from popup
      performSearch(request.query).then(sendResponse);
      return true;
      
    case 'UPDATE_SETTINGS':
      // Update extension settings
      updateSettings(request.settings).then(sendResponse);
      return true;
      
    default:
      console.log('Unknown message type:', request.type);
  }
});

// Write conversation to Obsidian vault via native messaging
async function writeToVault(data: {
  vaultPath: string;
  filePath: string;
  content: string;
  conversation: Conversation;
}) {
  try {
    const { vaultPath, filePath, content } = data;
    
    // Ensure native messaging is connected
    const connected = await nativeMessaging.connect();
    if (!connected) {
      throw new Error('Native messaging not available');
    }
    
    // Write to vault via native host
    const result = await nativeMessaging.writeToVault(
      vaultPath,
      filePath,
      content
    );
    
    if (result.success) {
      // Store success in local storage for sync tracking
      await browser.storage.local.set({
        lastSync: new Date().toISOString(),
        lastSyncedChat: data.conversation.meta_info.title
      });
      
      return { success: true, path: result.path };
    } else {
      throw new Error(result.error || 'Write failed');
    }
  } catch (error) {
    console.error('Vault write error:', error);
    return { success: false, error: error.message };
  }
}

// Handle chat capture from content scripts
async function handleChatCapture(chatData: any, tab: any) {
  try {
    // Store in IndexedDB (to be implemented)
    console.log('Capturing chat from:', tab.url);
    console.log('Chat data:', chatData);
    
    // Auto-sync to Obsidian if enabled
    const settings = await browser.storage.local.get('settings');
    if (settings.autoSync) {
      await syncToObsidian(chatData);
    }
  } catch (error) {
    console.error('Error capturing chat:', error);
  }
}

// Sync to Obsidian via native messaging
async function syncToObsidian(chatData: any) {
  try {
    // Connect to native messaging host
    const port = browser.runtime.connectNative('obsidian_writer');
    
    port.onMessage.addListener((response) => {
      console.log('Native messaging response:', response);
    });
    
    port.onDisconnect.addListener(() => {
      if (browser.runtime.lastError) {
        console.error('Native messaging error:', browser.runtime.lastError.message);
      }
    });
    
    // Send chat data to native host
    port.postMessage({
      action: 'write',
      vault_path: await getVaultPath(),
      data: chatData
    });
    
  } catch (error) {
    console.error('Error syncing to Obsidian:', error);
  }
}

// Get configured Obsidian vault path
async function getVaultPath(): Promise<string> {
  const settings = await browser.storage.local.get('vaultPath');
  return settings.vaultPath || '';
}

// Perform search (placeholder - will use Web Worker)
async function performSearch(query: string) {
  console.log('Searching for:', query);
  // TODO: Implement actual search with Web Worker
  return [];
}

// Extension install/update handler
browser.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('Extension installed');
    // Open settings page on first install
    browser.runtime.openOptionsPage();
  } else if (details.reason === 'update') {
    console.log('Extension updated to version:', browser.runtime.getManifest().version);
  }
});

export {};