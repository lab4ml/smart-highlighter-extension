class HighlighterPopup {
  constructor() {
    this.currentTab = null;
    this.highlights = [];
    this.init();
  }

  init() {
    this.setupEventListeners();
    this.loadCurrentTab();
  }

  setupEventListeners() {
    // Color option selection
    document.querySelectorAll('.color-option').forEach(btn => {
      btn.addEventListener('click', (e) => {
        this.selectColor(e.target.dataset.color);
      });
    });

    // Export button
    document.getElementById('export-btn').addEventListener('click', () => {
      this.exportHighlights();
    });

    // Clear page button
    document.getElementById('clear-btn').addEventListener('click', () => {
      this.clearPageHighlights();
    });
  }

  async loadCurrentTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      this.currentTab = tab;
      this.loadHighlights();
    } catch (error) {
      console.error('Error loading current tab:', error);
    }
  }

  selectColor(color) {
    // Update UI
    document.querySelectorAll('.color-option').forEach(btn => {
      btn.classList.remove('active');
    });
    document.querySelector(`[data-color="${color}"]`).classList.add('active');

    // Send to content script
    chrome.tabs.sendMessage(this.currentTab.id, {
      action: 'changeColor',
      color: color
    });
  }

  async loadHighlights() {
    try {
      const response = await chrome.tabs.sendMessage(this.currentTab.id, {
        action: 'getHighlights'
      });
      
      this.highlights = response || [];
      this.renderHighlights();
      this.updateStats();
    } catch (error) {
      console.error('Error loading highlights:', error);
      this.renderEmptyState();
    }
  }

  renderHighlights() {
    const container = document.getElementById('highlights-list');
    
    if (this.highlights.length === 0) {
      this.renderEmptyState();
      return;
    }

    container.innerHTML = this.highlights.map(highlight => `
      <div class="highlight-item" data-id="${highlight.id}">
        <div class="highlight-text">"${this.truncateText(highlight.text, 100)}"</div>
        ${highlight.note ? `<div class="highlight-note">📝 ${this.truncateText(highlight.note, 80)}</div>` : ''}
        <div class="highlight-meta">
          <span>${this.formatDate(highlight.timestamp)}</span>
          <div style="display: flex; align-items: center; gap: 6px;">
            <div class="highlight-color" style="background-color: ${highlight.color};"></div>
            <button class="delete-highlight" data-id="${highlight.id}">×</button>
          </div>
        </div>
      </div>
    `).join('');

    // Add delete event listeners
    container.querySelectorAll('.delete-highlight').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteHighlight(e.target.dataset.id);
      });
    });

    // Add click to scroll to highlight
    container.querySelectorAll('.highlight-item').forEach(item => {
      item.addEventListener('click', () => {
        this.scrollToHighlight(item.dataset.id);
      });
    });
  }

  renderEmptyState() {
    const container = document.getElementById('highlights-list');
    container.innerHTML = `
      <div class="empty-state">
        <p>No highlights on this page yet.</p>
        <p>Select text to start highlighting!</p>
      </div>
    `;
  }

  async deleteHighlight(highlightId) {
    try {
      await chrome.tabs.sendMessage(this.currentTab.id, {
        action: 'deleteHighlight',
        id: highlightId
      });
      
      this.highlights = this.highlights.filter(h => h.id !== highlightId);
      this.renderHighlights();
      this.updateStats();
    } catch (error) {
      console.error('Error deleting highlight:', error);
    }
  }

  scrollToHighlight(highlightId) {
    chrome.tabs.sendMessage(this.currentTab.id, {
      action: 'scrollToHighlight',
      id: highlightId
    });
    window.close();
  }

  async exportHighlights() {
    try {
      const response = await chrome.tabs.sendMessage(this.currentTab.id, {
        action: 'exportHighlights'
      });
      
      const dataStr = JSON.stringify(response, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `highlights_${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      
      URL.revokeObjectURL(url);
      
      // Show success message
      const btn = document.getElementById('export-btn');
      const originalText = btn.textContent;
      btn.textContent = '✓ Exported!';
      btn.style.background = '#4caf50';
      
      setTimeout(() => {
        btn.textContent = originalText;
        btn.style.background = '#2196f3';
      }, 2000);
      
    } catch (error) {
      console.error('Error exporting highlights:', error);
    }
  }

  async clearPageHighlights() {
    if (!confirm('Are you sure you want to clear all highlights on this page?')) {
      return;
    }

    try {
      for (const highlight of this.highlights) {
        await chrome.tabs.sendMessage(this.currentTab.id, {
          action: 'deleteHighlight',
          id: highlight.id
        });
      }
      
      this.highlights = [];
      this.renderHighlights();
      this.updateStats();
    } catch (error) {
      console.error('Error clearing highlights:', error);
    }
  }

  updateStats() {
    const count = this.highlights.length;
    const countElement = document.getElementById('highlight-count');
    countElement.textContent = `${count} highlight${count !== 1 ? 's' : ''}`;
  }

  truncateText(text, maxLength) {
    return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
  }

  formatDate(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diffHours = Math.floor((now - date) / (1000 * 60 * 60));
    
    if (diffHours < 1) return 'Just now';
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffHours < 48) return 'Yesterday';
    return date.toLocaleDateString();
  }
}

// Initialize popup
document.addEventListener('DOMContentLoaded', () => {
  new HighlighterPopup();
});
