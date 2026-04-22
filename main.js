document.addEventListener('DOMContentLoaded', function() {
  const matchModeSelect = document.getElementById('matchMode');
  const urlInput = document.getElementById('urlInput');
  const addUrlButton = document.getElementById('addUrl');
  const blockedList = document.getElementById('blockedList');

  // Load blocked URLs
  chrome.storage.sync.get(['blockedUrls'], function(result) {
    let blockedUrls = result.blockedUrls || [];
    // Migration: convert old string[] to new {url, mode}[] format
    blockedUrls = blockedUrls.map(item => 
      typeof item === 'string' ? {url: item, mode: 'exact'} : item
    );
    updateList(blockedUrls);
  });

  // Add URL
  addUrlButton.addEventListener('click', function() {
    const url = urlInput.value.trim();
    const mode = matchModeSelect.value;
    if (url) {
      chrome.storage.sync.get(['blockedUrls'], function(result) {
        let blockedUrls = result.blockedUrls || [];
        // Migration: convert old string[] to new format if needed
        blockedUrls = blockedUrls.map(item => 
          typeof item === 'string' ? {url: item, mode: 'exact'} : item
        );
        // Check if this combination already exists
        const exists = blockedUrls.some(item => item.url === url && item.mode === mode);
        if (!exists) {
          blockedUrls.push({url: url, mode: mode});
          chrome.storage.sync.set({blockedUrls: blockedUrls}, function() {
            updateRules(blockedUrls);
            updateList(blockedUrls);
            urlInput.value = '';
          });
        }
      });
    }
  });

  // Update list display
  function updateList(blockedUrls) {
    blockedList.innerHTML = '';
    blockedUrls.forEach(function(item, index) {
      const entry = typeof item === 'string' ? {url: item, mode: 'exact'} : item;
      const itemDiv = document.createElement('div');
      itemDiv.className = 'blocked-item';
      
      const urlTextDiv = document.createElement('div');
      urlTextDiv.className = 'url-text';
      
      const modeLabel = document.createElement('span');
      modeLabel.textContent = entry.mode === 'exact' ? '[精確] ' : '[開頭是] ';
      modeLabel.style.fontWeight = 'bold';
      modeLabel.style.marginRight = '8px';
      
      const urlSpan = document.createElement('span');
      urlSpan.textContent = entry.url;
      
      urlTextDiv.appendChild(modeLabel);
      urlTextDiv.appendChild(urlSpan);
      
      const removeButton = document.createElement('button');
      removeButton.textContent = '移除';
      removeButton.className = 'remove-btn';
      removeButton.addEventListener('click', function() {
        blockedUrls.splice(index, 1);
        chrome.storage.sync.set({blockedUrls: blockedUrls}, function() {
          updateRules(blockedUrls);
          updateList(blockedUrls);
        });
      });
      
      itemDiv.appendChild(urlTextDiv);
      itemDiv.appendChild(removeButton);
      blockedList.appendChild(itemDiv);
    });
  }

  // Update declarative net request rules
  function updateRules(blockedUrls) {
    const rules = blockedUrls.map((item, index) => {
      const entry = typeof item === 'string' ? {url: item, mode: 'exact'} : item;
      let urlFilter = entry.url;
      // For prefix mode, add * wildcard to match any suffix
      if (entry.mode === 'prefix') {
        urlFilter = entry.url + '*';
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
});