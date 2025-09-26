import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import webExtension from '@samrum/vite-plugin-web-extension';
import { resolve } from 'path';

const manifest = {
  manifest_version: 2,
  name: "AI Chat Manager for Obsidian",
  version: "1.0.0",
  description: "Manage AI chats with automatic Obsidian vault synchronization",
  
  browser_specific_settings: {
    gecko: {
      id: "ai-chat-manager@obsidian",
      strict_min_version: "109.0"
    }
  },
  
  permissions: [
    "storage",
    "activeTab",
    "nativeMessaging"
  ],
  
  optional_permissions: [
    "https://claude.ai/*",
    "https://chatgpt.com/*",
    "https://chat.openai.com/*",
    "https://gemini.google.com/*"
  ],
  
  background: {
    scripts: ["src/background/service-worker.ts"],
    persistent: false
  },
  
  browser_action: {
    default_popup: "src/popup/index.html",
    default_title: "AI Chat Manager"
  },
  
  content_scripts: [
    {
      matches: [
        "https://claude.ai/*",
        "https://chatgpt.com/*",
        "https://chat.openai.com/*",
        "https://gemini.google.com/*"
      ],
      js: ["src/content-scripts/index.tsx"],
      run_at: "document_end"
    }
  ],
  
  commands: {
    _execute_browser_action: {
      suggested_key: {
        default: "Ctrl+Shift+E",
        mac: "MacCtrl+Shift+E"
      }
    }
  }
};

export default defineConfig({
  plugins: [
    react(),
    webExtension({
      manifest
    })
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src')
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: process.env.NODE_ENV === 'development',
    rollupOptions: {
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name].[ext]'
      }
    }
  }
});
