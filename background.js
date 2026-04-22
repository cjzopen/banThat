// Initialize on install
chrome.runtime.onInstalled.addListener(function() {
  // Create context menu
  chrome.contextMenus.create({
    id: 'blockElement',
    title: '封鎖這個資源',
    contexts: ['image', 'link', 'video', 'audio']
  });

  // Load blocked URLs and update rules
  chrome.storage.sync.get(['blockedUrls'], function(result) {
    const blockedUrls = result.blockedUrls || [];
    updateRules(blockedUrls);
  });
});

// Handle action click (open main page)
chrome.action.onClicked.addListener(function(tab) {
  chrome.tabs.create({ url: chrome.runtime.getURL('main.html') });
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener(function(info, tab) {
  if (info.menuItemId === 'blockElement') {
    let urlToBlock = '';
    let type = '';
    if (info.srcUrl) {
      urlToBlock = info.srcUrl;
      type = 'image'; // Assuming srcUrl is for images
    } else if (info.linkUrl) {
      urlToBlock = info.linkUrl;
      type = 'link';
    }
    if (urlToBlock) {
      // Send message to content script to show confirmation
      chrome.tabs.sendMessage(tab.id, {
        action: 'showConfirmBlock',
        url: urlToBlock,
        type: type
      });
    }
  }
});

// Handle messages from content script
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === 'addBlockedUrl') {
    chrome.storage.sync.get(['blockedUrls'], function(result) {
      let blockedUrls = result.blockedUrls || [];
      // Migration: convert old string[] to new format if needed
      blockedUrls = blockedUrls.map(item => 
        typeof item === 'string' ? {url: item, mode: 'exact'} : item
      );
      // Right-click menu always uses 'exact' mode
      const exists = blockedUrls.some(item => item.url === request.url && item.mode === 'exact');
      if (!exists) {
        blockedUrls.push({url: request.url, mode: 'exact'});
        chrome.storage.sync.set({blockedUrls: blockedUrls}, function() {
          updateRules(blockedUrls);
        });
      }
    });
  }
});

// Update declarative net request rules
function updateRules(blockedUrls) {
  let items = blockedUrls || [];
  // Migration: convert old string[] to new format if needed
  items = items.map(item => 
    typeof item === 'string' ? {url: item, mode: 'exact'} : item
  );
  
  const rules = items.map((item, index) => {
    let urlFilter = item.url;
    // For prefix mode, add * wildcard to match any suffix
    if (item.mode === 'prefix') {
      urlFilter = item.url + '*';
    }
    return {
      id: index + 1,
      priority: 1,
      action: { type: 'block' },
      condition: {
        urlFilter: urlFilter,
        resourceTypes: ['script', 'image', 'stylesheet', 'font', 'media']
      }
    };
  });
  
  chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: Array.from({length: 1000}, (_, i) => i + 1),
    addRules: rules
  });
}