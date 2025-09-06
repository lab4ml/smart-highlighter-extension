class SmartHighlighter {
  constructor() {
    this.highlights = new Map();
    this.currentColor = '#ffeb3b';
    this.colors = {
      yellow: '#ffeb3b',
      green: '#4caf50',
      blue: '#2196f3',
      pink: '#e91e63',
      orange: '#ff9800'
    };
    this.init();
  }

  init() {
    this.loadHighlights();
    this.setupEventListeners();
    this.createColorPicker();
  }

  setupEventListeners() {
    document.addEventListener('mouseup', this.handleTextSelection.bind(this));
    document.addEventListener('click', this.handleClick.bind(this));
    
    // Listen for messages from popup
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      switch(request.action) {
        case 'getHighlights':
          sendResponse(this.getPageHighlights());
          break;
        case 'deleteHighlight':
          this.deleteHighlight(request.id);
          sendResponse({success: true});
          break;
        case 'changeColor':
          this.currentColor = request.color;
          sendResponse({success: true});
          break;
        case 'exportHighlights':
          sendResponse(this.exportHighlights());
          break;
      }
    });
  }

  handleTextSelection(event) {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    
    if (selectedText.length > 0) {
      this.showHighlightOptions(event, selection);
    }
  }

  showHighlightOptions(event, selection) {
    this.removeExistingTooltip();
    
    const tooltip = document.createElement('div');
    tooltip.id = 'highlighter-tooltip';
    tooltip.className = 'highlighter-tooltip';
    tooltip.innerHTML = `
      <div class="tooltip-content">
        <button class="highlight-btn" data-action="highlight">
          <span>✏️</span> Highlight
        </button>
        <button class="note-btn" data-action="note">
          <span>📝</span> Add Note
        </button>
      </div>
    `;
    
    document.body.appendChild(tooltip);
    
    // Position tooltip
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    tooltip.style.left = `${rect.left + window.scrollX}px`;
    tooltip.style.top = `${rect.top + window.scrollY - 50}px`;
    
    // Add event listeners
    tooltip.querySelector('.highlight-btn').addEventListener('click', () => {
      this.highlightSelection(selection);
      this.removeExistingTooltip();
    });
    
    tooltip.querySelector('.note-btn').addEventListener('click', () => {
      this.addNoteToHighlight(selection);
      this.removeExistingTooltip();
    });
    
    // Auto-remove after 3 seconds
    setTimeout(() => this.removeExistingTooltip(), 3000);
  }

  removeExistingTooltip() {
    const existing = document.getElementById('highlighter-tooltip');
    if (existing) existing.remove();
  }

  highlightSelection(selection) {
    const range = selection.getRangeAt(0);
    const highlightId = this.generateId();
    
    const highlight = {
      id: highlightId,
      text: selection.toString(),
      color: this.currentColor,
      url: window.location.href,
      title: document.title,
      timestamp: Date.now(),
      note: ''
    };
    
    const span = document.createElement('span');
    span.className = 'smart-highlight';
    span.style.backgroundColor = this.currentColor;
    span.dataset.highlightId = highlightId;
    span.title = 'Click to add note';
    
    try {
      range.surroundContents(span);
      this.highlights.set(highlightId, highlight);
      this.saveHighlights();
      selection.removeAllRanges();
    } catch (error) {
      console.error('Error highlighting text:', error);
    }
  }

  addNoteToHighlight(selection) {
    const note = prompt('Add a note to this highlight:');
    if (note !== null) {
      this.highlightSelection(selection);
      const highlights = Array.from(this.highlights.values());
      const lastHighlight = highlights[highlights.length - 1];
      if (lastHighlight) {
        lastHighlight.note = note;
        this.saveHighlights();
      }
    }
  }

  handleClick(event) {
    if (event.target.classList.contains('smart-highlight')) {
      const highlightId = event.target.dataset.highlightId;
      const highlight = this.highlights.get(highlightId);
      
      if (highlight) {
        this.showHighlightPopup(event, highlight);
      }
    } else {
      this.removeHighlightPopup();
    }
  }

  showHighlightPopup(event, highlight) {
    this.removeHighlightPopup();
    
    const popup = document.createElement('div');
    popup.id = 'highlight-popup';
    popup.className = 'highlight-popup';
    popup.innerHTML = `
      <div class="popup-content">
        <div class="popup-text">"${highlight.text}"</div>
        ${highlight.note ? `<div class="popup-note">📝 ${highlight.note}</div>` : ''}
        <div class="popup-actions">
          <button class="edit-note-btn" data-id="${highlight.id}">Edit Note</button>
          <button class="delete-btn" data-id="${highlight.id}">Delete</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(popup);
    
    popup.style.left = `${event.clientX + window.scrollX}px`;
    popup.style.top = `${event.clientY + window.scrollY + 10}px`;
    
    // Add event listeners
    popup.querySelector('.edit-note-btn').addEventListener('click', () => {
      this.editNote(highlight.id);
    });
    
    popup.querySelector('.delete-btn').addEventListener('click', () => {
      this.deleteHighlight(highlight.id);
      this.removeHighlightPopup();
    });
  }

  removeHighlightPopup() {
    const existing = document.getElementById('highlight-popup');
    if (existing) existing.remove();
  }

  editNote(highlightId) {
    const highlight = this.highlights.get(highlightId);
    if (highlight) {
      const newNote = prompt('Edit note:', highlight.note);
      if (newNote !== null) {
        highlight.note = newNote;
        this.saveHighlights();
        this.removeHighlightPopup();
      }
    }
  }

  deleteHighlight(highlightId) {
    const element = document.querySelector(`[data-highlight-id="${highlightId}"]`);
    if (element) {
      const parent = element.parentNode;
      while (element.firstChild) {
        parent.insertBefore(element.firstChild, element);
      }
      parent.removeChild(element);
    }
    
    this.highlights.delete(highlightId);
    this.saveHighlights();
  }

  createColorPicker() {
    const picker = document.createElement('div');
    picker.id = 'color-picker';
    picker.className = 'color-picker hidden';
    
    Object.entries(this.colors).forEach(([name, color]) => {
      const colorBtn = document.createElement('button');
      colorBtn.className = 'color-btn';
      colorBtn.style.backgroundColor = color;
      colorBtn.dataset.color = color;
      colorBtn.title = name;
      
      colorBtn.addEventListener('click', () => {
        this.currentColor = color;
        this.hideColorPicker();
      });
      
      picker.appendChild(colorBtn);
    });
    
    document.body.appendChild(picker);
  }

  showColorPicker(x, y) {
    const picker = document.getElementById('color-picker');
    picker.style.left = `${x}px`;
    picker.style.top = `${y}px`;
    picker.classList.remove('hidden');
  }

  hideColorPicker() {
    const picker = document.getElementById('color-picker');
    picker.classList.add('hidden');
  }

  getPageHighlights() {
    const pageHighlights = Array.from(this.highlights.values())
      .filter(h => h.url === window.location.href);
    return pageHighlights;
  }

  generateId() {
    return 'highlight_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  saveHighlights() {
    const highlightsArray = Array.from(this.highlights.values());
    chrome.storage.local.set({highlights: highlightsArray});
  }

  loadHighlights() {
    chrome.storage.local.get(['highlights'], (result) => {
      if (result.highlights) {
        result.highlights.forEach(highlight => {
          this.highlights.set(highlight.id, highlight);
        });
        this.restoreHighlights();
      }
    });
  }

  restoreHighlights() {
    const pageHighlights = this.getPageHighlights();
    // Implementation for restoring highlights on page load
    // This would require more complex text matching algorithms
  }

  exportHighlights() {
    const highlights = Array.from(this.highlights.values());
    return {
      exportDate: new Date().toISOString(),
      totalHighlights: highlights.length,
      highlights: highlights
    };
  }
}

// Initialize the highlighter
const highlighter = new SmartHighlighter();
