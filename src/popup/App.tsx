import React, { useState, useEffect } from 'react';
import { Conversation, Settings } from '@/lib/types';

const App: React.FC = () => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'search' | 'settings'>('search');
  const [settings, setSettings] = useState<Settings>({
    vaultPath: '',
    autoSync: true,
    syncInterval: 5
  });

  useEffect(() => {
    // Load saved settings
    browser.storage.local.get('settings').then((data) => {
      if (data.settings) {
        setSettings(data.settings);
      }
    });
    
    // Load conversations from IndexedDB
    loadConversations();
  }, []);

  const loadConversations = async () => {
    // TODO: Load from IndexedDB
    console.log('Loading conversations...');
  };

  const handleSearch = async () => {
    const response = await browser.runtime.sendMessage({
      type: 'SEARCH_QUERY',
      query: searchQuery
    });
    setConversations(response);
  };

  const handleSaveSettings = async () => {
    await browser.storage.local.set({ settings });
    console.log('Settings saved:', settings);
  };

  return (
    <div className="w-96 h-96 bg-gray-50">
      {/* Header */}
      <div className="bg-indigo-600 text-white p-4">
        <h1 className="text-lg font-semibold">AI Chat Manager</h1>
        <div className="flex gap-2 mt-2">
          <button
            className={`px-3 py-1 rounded ${activeTab === 'search' ? 'bg-indigo-800' : 'bg-indigo-500'}`}
            onClick={() => setActiveTab('search')}
          >
            Search
          </button>
          <button
            className={`px-3 py-1 rounded ${activeTab === 'settings' ? 'bg-indigo-800' : 'bg-indigo-500'}`}
            onClick={() => setActiveTab('settings')}
          >
            Settings
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {activeTab === 'search' ? (
          <div>
            <div className="flex gap-2 mb-4">
              <input
                type="text"
                placeholder="Search conversations..."
                className="flex-1 px-3 py-2 border rounded"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
              <button
                onClick={handleSearch}
                className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
              >
                Search
              </button>
            </div>
            
            {/* Results */}
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {conversations.length === 0 ? (
                <p className="text-gray-500">No conversations found</p>
              ) : (
                conversations.map((conv) => (
                  <div key={conv.id} className="p-2 bg-white rounded border hover:bg-gray-50">
                    <h3 className="font-medium">{conv.title}</h3>
                    <p className="text-sm text-gray-600">{conv.platform} - {conv.messageCount} messages</p>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Obsidian Vault Path</label>
              <input
                type="text"
                className="w-full px-3 py-2 border rounded"
                value={settings.vaultPath}
                onChange={(e) => setSettings({ ...settings, vaultPath: e.target.value })}
                placeholder="/path/to/ObsidianVault"
              />
            </div>
            
            <div>
              <label className="flex items-center">
                <input
                  type="checkbox"
                  className="mr-2"
                  checked={settings.autoSync}
                  onChange={(e) => setSettings({ ...settings, autoSync: e.target.checked })}
                />
                Auto-sync to Obsidian
              </label>
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-1">Sync Interval (minutes)</label>
              <input
                type="number"
                className="w-full px-3 py-2 border rounded"
                value={settings.syncInterval}
                onChange={(e) => setSettings({ ...settings, syncInterval: parseInt(e.target.value) })}
                min="1"
                max="60"
              />
            </div>
            
            <button
              onClick={handleSaveSettings}
              className="w-full px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
            >
              Save Settings
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;