// Track blocked resources more reliably by monitoring resource load failures
function initializeBlockCountTracker() {
  const seenUrls = new Set();
  
  // Monitor for failed/blocked image loads
  document.addEventListener('error', function(e) {
    if (e.target.tagName === 'IMG' || e.target.tagName === 'SCRIPT' || e.target.tagName === 'LINK') {
      const url = e.target.src || e.target.href;
      if (url && !seenUrls.has(url)) {
        seenUrls.add(url);
        // Check if this looks like a blocked resource (empty src/href or ERR_ prefix)
        chrome.runtime.sendMessage({
          action: 'incrementBlockCount'
        }, function() {
          // Silently ignore response
        });
      }
    }
  }, true);
  
  // Also monitor resource timing for blocked resources
  // Blocked resources typically have zero transfer size
  if (window.PerformanceObserver) {
    try {
      const observer = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        for (const entry of entries) {
          // Check if resource was blocked (transferSize 0, name contains our origin)
          if (entry.transferSize === 0 && entry.decodedBodySize === 0 && entry.name) {
            const resourceType = entry.initiatorType;
            // Only count actual blocked resources (script, image, link, style, fetch, xhr)
            if (['script', 'img', 'link', 'css', 'fetch', 'xmlhttprequest'].includes(resourceType) && !seenUrls.has(entry.name)) {
              seenUrls.add(entry.name);
              chrome.runtime.sendMessage({
                action: 'incrementBlockCount'
              }, function() {
                // Silently ignore response
              });
            }
          }
        }
      });
      observer.observe({ entryTypes: ['resource'] });
    } catch (e) {
      // PerformanceObserver not supported, continue without it
    }
  }
}

// Initialize block count tracking when content script loads
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function() {
    setTimeout(initializeBlockCountTracker, 100);
  });
} else {
  setTimeout(initializeBlockCountTracker, 100);
}

// Listen for confirmation dialog messages from background script
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === 'showConfirmBlock') {
    showConfirmDialog(request.url, request.type);
  }
});

function showConfirmDialog(url, type) {
  // Create overlay
  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.7);
    z-index: 10000;
    display: flex;
    justify-content: center;
    align-items: center;
  `;

  // Create dialog
  const dialog = document.createElement('div');
  dialog.style.cssText = `
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    border-radius: 20px;
    padding: 30px;
    max-width: 500px;
    width: 90%;
    box-shadow: 0 8px 32px rgba(31, 38, 135, 0.37);
    border: 1px solid rgba(255, 255, 255, 0.18);
    backdrop-filter: blur(10px);
    color: white;
    text-align: center;
  `;

  // Title
  const title = document.createElement('h2');
  title.textContent = '確認封鎖資源';
  title.style.marginBottom = '20px';

  // Content
  const content = document.createElement('div');
  content.style.marginBottom = '20px';

  if (type === 'image') {
    const img = document.createElement('img');
    img.src = url;
    img.style.cssText = `
      max-width: 200px;
      max-height: 200px;
      border-radius: 10px;
      margin-bottom: 10px;
    `;
    content.appendChild(img);
  }

  const urlText = document.createElement('p');
  urlText.textContent = `URL: ${url}`;
  urlText.style.wordBreak = 'break-all';
  content.appendChild(urlText);

  // Buttons
  const buttonContainer = document.createElement('div');
  buttonContainer.style.display = 'flex';
  buttonContainer.style.gap = '10px';
  buttonContainer.style.justifyContent = 'center';

  const confirmBtn = document.createElement('button');
  confirmBtn.textContent = '確認封鎖';
  confirmBtn.style.cssText = `
    padding: 10px 20px;
    border: none;
    border-radius: 10px;
    background: linear-gradient(45deg, #ff6b6b, #ee5a24);
    color: white;
    cursor: pointer;
    transition: all 0.3s ease;
  `;
  confirmBtn.onclick = function() {
    addBlockedUrl(url);
    document.body.removeChild(overlay);
  };

  const cancelBtn = document.createElement('button');
  cancelBtn.textContent = '取消';
  cancelBtn.style.cssText = `
    padding: 10px 20px;
    border: none;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.2);
    color: white;
    cursor: pointer;
    transition: all 0.3s ease;
  `;
  cancelBtn.onclick = function() {
    document.body.removeChild(overlay);
  };

  buttonContainer.appendChild(confirmBtn);
  buttonContainer.appendChild(cancelBtn);

  dialog.appendChild(title);
  dialog.appendChild(content);
  dialog.appendChild(buttonContainer);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
}

function addBlockedUrl(url) {
  chrome.runtime.sendMessage({
    action: 'addBlockedUrl',
    url: url
  });
}