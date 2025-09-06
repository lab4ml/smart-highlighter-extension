class HighlighterBackground {
  constructor() {
    this.init();
  }

  init() {
    this.setupContextMenu();
    this.setupInstallHandler();
    this.setupMessageHandler();
  }

  setupContextMenu() {
    chrome.runtime.onInstalled.addListener(() => {
      chrome.contextMenus.create({
        id: 'highlight-text',
        title: 'Highlight "%s"',
        contexts: ['selection']
      });

      chrome.contextMenus.create({
        id: 'highlight-with-note',
        title: 'Highlight with note',
        contexts: ['selection']
      });

      chrome.contextMenus.create({
        id: 'separator',
        type: 'separator',
        contexts: ['selection']
      });

      chrome.contextMenus.create({
        id: 'view-highlights',
        title: 'View all highlights',
        contexts: ['page']
      });
    });

    chrome.contextMenus.onClicked.addListener((info, tab) => {
      switch (info.menuItemId) {
        case 'highlight-text':
          this.highlightSelection(tab.id);
          break;
        case 'highlight-with-note':
          this.highlightWithNote(tab.id);
          break;
        case 'view-highlights':
          this.openHighlightsView(tab.id);
          break;
      }
    });
  }

  setupInstallHandler() {
    chrome.runtime.onInstalled.addListener((details) => {
      if (details.reason === 'install') {
        this.showWelcomeNotification();
      } else if (details.reason === 'update') {
        this.showUpdateNotification();
      }
    });
  }

  setupMessageHandler() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      switch (request.action) {
        case 'getStats':
          this.getGlobalStats(sendResponse);
          return true;
        case 'backup':
          this.createBackup(sendResponse);
          return true;
        case 'restore':
          this.restoreBackup(request.data, sendResponse);
          return true;
      }
    });
  }

  highlightSelection(tabId) {
    chrome.tabs.sendMessage(tabId, {
      action: 'highlightSelection'
    });
  }

  highlightWithNote(tabId) {
    chrome.tabs.sendMessage(tabId, {
      action: 'highlightWithNote'
    });
  }

  openHighlightsView(tabId) {
    chrome.action.openPopup();
  }

  showWelcomeNotification() {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: 'Smart Highlighter Installed!',
      message: 'Select text on any webpage to start highlighting. Click the extension icon to manage your highlights.'
    });
  }

  showUpdateNotification() {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: 'Smart Highlighter Updated!',
      message: 'New features and improvements are now available.'
    });
  }

  async getGlobalStats(sendResponse) {
    try {
      const result = await chrome.storage.local.get(['highlights']);
      const highlights = result.highlights || [];
      
      const stats = {
        totalHighlights: highlights.length,
        totalPages: new Set(highlights.map(h => h.url)).size,
        totalNotes: highlights.filter(h => h.note).length,
        colorDistribution: this.getColorDistribution(highlights),
        recentActivity: this.getRecentActivity(highlights)
      };
      
      sendResponse(stats);
    } catch (error) {
      sendResponse({ error: error.message });
    }
  }

  getColorDistribution(highlights) {
    const distribution = {};
    highlights.forEach(h => {
      distribution[h.color] = (distribution[h.color] || 0) + 1;
    });
    return distribution;
  }

  getRecentActivity(highlights) {
    const now = Date.now();
    const oneDayAgo = now - (24 * 60 * 60 * 1000);
    const oneWeekAgo = now - (7 * 24 * 60 * 60 * 1000);
    
    return {
      today: highlights.filter(h => h.timestamp > oneDayAgo).length,
      thisWeek: highlights.filter(h => h.timestamp > oneWeekAgo).length
    };
  }

  async createBackup(sendResponse) {
    try {
      const result = await chrome.storage.local.get(['highlights']);
      const backup = {
        version: '1.0.0',
        timestamp: Date.now(),
        highlights: result.highlights || []
      };
      
      sendResponse(backup);
    } catch (error) {
      sendResponse({ error: error.message });
    }
  }

  async restoreBackup(backupData, sendResponse) {
    try {
      if (!backupData.highlights || !Array.isArray(backupData.highlights)) {
        throw new Error('Invalid backup data');
      }
      
      await chrome.storage.local.set({ highlights: backupData.highlights });
      sendResponse({ success: true });
    } catch (error) {
      sendResponse({ error: error.message });
    }
  }
}

// Initialize background script
new HighlighterBackground();
