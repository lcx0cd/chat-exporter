const ATTENTION_THREAD_ID = 'thread-1';

const attentionState = {
  enabled: false,
  mode: 'weight',
  selectedSource: null,
  links: [],
  notes: '',
  items: {},
  overlay: null,
  toolbar: null,
  clickHandler: null,
  redrawFrame: null
};

function getMessageElements() {
  return Array.from(document.querySelectorAll('.flex.w-full.flex-col.gap-1'));
}

function ensureMessageIds() {
  const messageElements = getMessageElements();
  messageElements.forEach((messageEl, index) => {
    if (!messageEl.dataset.attentionMessageId) {
      messageEl.dataset.attentionMessageId = `msg-${index + 1}`;
    }
  });
}

function getMessageId(messageEl) {
  return messageEl && messageEl.dataset ? messageEl.dataset.attentionMessageId : '';
}

function getAttentionItem(messageId) {
  if (!attentionState.items[messageId]) {
    attentionState.items[messageId] = {
      weight: 0,
      polarity: 'neutral',
      tags: []
    };
  }
  return attentionState.items[messageId];
}

function createAttentionOverlay() {
  if (attentionState.overlay) {
    return;
  }

  const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  overlay.setAttribute('id', 'ce-attention-overlay');
  overlay.style.position = 'fixed';
  overlay.style.left = '0';
  overlay.style.top = '0';
  overlay.style.width = '100vw';
  overlay.style.height = '100vh';
  overlay.style.pointerEvents = 'none';
  overlay.style.zIndex = '99998';
  document.body.appendChild(overlay);

  attentionState.overlay = overlay;
}

function createToolbar() {
  if (attentionState.toolbar) {
    return;
  }

  const toolbar = document.createElement('div');
  toolbar.id = 'ce-attention-toolbar';
  toolbar.style.position = 'fixed';
  toolbar.style.right = '16px';
  toolbar.style.bottom = '16px';
  toolbar.style.zIndex = '99999';
  toolbar.style.background = 'rgba(30, 30, 30, 0.92)';
  toolbar.style.color = '#fff';
  toolbar.style.padding = '10px';
  toolbar.style.borderRadius = '10px';
  toolbar.style.display = 'flex';
  toolbar.style.gap = '8px';
  toolbar.style.alignItems = 'center';
  toolbar.style.fontSize = '12px';

  const modeSelect = document.createElement('select');
  modeSelect.innerHTML = `
    <option value="weight">重点模式</option>
    <option value="link">连线模式</option>
  `;
  modeSelect.value = attentionState.mode;
  modeSelect.addEventListener('change', () => {
    attentionState.mode = modeSelect.value;
    attentionState.selectedSource = null;
    drawAttentionLinks();
  });

  const clearBtn = document.createElement('button');
  clearBtn.textContent = '清空';
  clearBtn.style.cursor = 'pointer';
  clearBtn.addEventListener('click', () => {
    attentionState.items = {};
    attentionState.links = [];
    attentionState.selectedSource = null;
    refreshAttentionView();
  });

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '关闭';
  closeBtn.style.cursor = 'pointer';
  closeBtn.addEventListener('click', () => disableAttentionMode());

  toolbar.appendChild(modeSelect);
  toolbar.appendChild(clearBtn);
  toolbar.appendChild(closeBtn);
  document.body.appendChild(toolbar);
  attentionState.toolbar = toolbar;
}

function drawAttentionLinks() {
  if (!attentionState.overlay) {
    return;
  }

  while (attentionState.overlay.firstChild) {
    attentionState.overlay.removeChild(attentionState.overlay.firstChild);
  }

  attentionState.links.forEach((link) => {
    const fromEl = document.querySelector(`[data-attention-message-id="${link.from}"]`);
    const toEl = document.querySelector(`[data-attention-message-id="${link.to}"]`);

    if (!fromEl || !toEl) {
      return;
    }

    const fromRect = fromEl.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();

    const x1 = fromRect.right;
    const y1 = fromRect.top + fromRect.height / 2;
    const x2 = toRect.left;
    const y2 = toRect.top + toRect.height / 2;
    const midX = (x1 + x2) / 2;

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#ffce45');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-dasharray', '6 4');

    attentionState.overlay.appendChild(path);
  });

  if (attentionState.selectedSource) {
    const sourceEl = document.querySelector(`[data-attention-message-id="${attentionState.selectedSource}"]`);
    if (sourceEl) {
      const sourceRect = sourceEl.getBoundingClientRect();
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', sourceRect.right);
      circle.setAttribute('cy', sourceRect.top + sourceRect.height / 2);
      circle.setAttribute('r', '6');
      circle.setAttribute('fill', '#42a5f5');
      attentionState.overlay.appendChild(circle);
    }
  }
}

function updateMessageVisuals() {
  ensureMessageIds();
  getMessageElements().forEach((messageEl) => {
    const messageId = getMessageId(messageEl);
    const item = getAttentionItem(messageId);
    const weight = item.weight || 0;

    messageEl.style.position = 'relative';
    messageEl.style.outline = weight > 0 ? `2px solid rgba(66, 165, 245, ${0.15 + weight * 0.2})` : 'none';
    messageEl.style.borderRadius = '8px';

    let badge = messageEl.querySelector('.ce-attention-badge');
    if (!badge) {
      badge = document.createElement('div');
      badge.className = 'ce-attention-badge';
      badge.style.position = 'absolute';
      badge.style.right = '-6px';
      badge.style.top = '-8px';
      badge.style.width = '20px';
      badge.style.height = '20px';
      badge.style.borderRadius = '999px';
      badge.style.display = 'flex';
      badge.style.alignItems = 'center';
      badge.style.justifyContent = 'center';
      badge.style.fontSize = '10px';
      badge.style.fontWeight = '700';
      badge.style.color = '#fff';
      badge.style.background = '#9e9e9e';
      badge.style.pointerEvents = 'none';
      messageEl.appendChild(badge);
    }

    badge.textContent = weight > 0 ? String(weight) : '·';
    badge.style.background = weight > 0 ? '#1976d2' : '#9e9e9e';
  });
}

function refreshAttentionView() {
  updateMessageVisuals();
  drawAttentionLinks();
}

function scheduleDraw() {
  if (attentionState.redrawFrame) {
    return;
  }

  attentionState.redrawFrame = requestAnimationFrame(() => {
    attentionState.redrawFrame = null;
    if (attentionState.enabled) {
      drawAttentionLinks();
    }
  });
}

function onAttentionClick(event) {
  const messageEl = event.target.closest('.flex.w-full.flex-col.gap-1');
  if (!messageEl || !attentionState.enabled) {
    return;
  }

  ensureMessageIds();
  const messageId = getMessageId(messageEl);
  if (!messageId) {
    return;
  }

  if (attentionState.mode === 'weight') {
    const item = getAttentionItem(messageId);
    item.weight = (item.weight + 1) % 6;
    refreshAttentionView();
    return;
  }

  if (attentionState.mode === 'link') {
    if (!attentionState.selectedSource) {
      attentionState.selectedSource = messageId;
      drawAttentionLinks();
      return;
    }

    if (attentionState.selectedSource !== messageId) {
      attentionState.links.push({
        from: attentionState.selectedSource,
        to: messageId,
        relation: 'path'
      });
    }

    attentionState.selectedSource = null;
    refreshAttentionView();
  }
}

function enableAttentionMode() {
  ensureMessageIds();
  createAttentionOverlay();
  createToolbar();

  if (!attentionState.clickHandler) {
    attentionState.clickHandler = onAttentionClick;
    document.addEventListener('click', attentionState.clickHandler, true);
  }

  window.addEventListener('scroll', scheduleDraw, { passive: true });
  window.addEventListener('resize', scheduleDraw);

  attentionState.enabled = true;
  refreshAttentionView();
}

function disableAttentionMode() {
  attentionState.enabled = false;
  attentionState.selectedSource = null;

  if (attentionState.clickHandler) {
    document.removeEventListener('click', attentionState.clickHandler, true);
    attentionState.clickHandler = null;
  }

  window.removeEventListener('scroll', scheduleDraw);
  window.removeEventListener('resize', scheduleDraw);

  if (attentionState.toolbar) {
    attentionState.toolbar.remove();
    attentionState.toolbar = null;
  }

  if (attentionState.overlay) {
    attentionState.overlay.remove();
    attentionState.overlay = null;
  }
}

// 提取聊天记录
function extractChatHistory() {
  ensureMessageIds();
  const messages = [];

  try {
    // 查找所有消息元素
    const allMessages = getMessageElements();

    allMessages.forEach((messageEl, index) => {
      const messageId = getMessageId(messageEl) || `msg-${index + 1}`;

      // 用户消息
      if (messageEl.classList.contains('items-end')) {
        const contentEl = messageEl.querySelector('.whitespace-pre-wrap');
        if (contentEl) {
          messages.push({
            messageId,
            threadId: ATTENTION_THREAD_ID,
            content: contentEl.textContent.trim(),
            type: 'user'
          });
        }
      }
      // AI消息
      else {
        const contentEl = messageEl.querySelector('.markdown.prose');
        if (contentEl) {
          let markdown = '';

          // 如果包含表格，特殊处理
          const tables = contentEl.querySelectorAll('table');
          if (tables.length > 0) {
            // 先处理表格之前的内容
            const preTableText = contentEl.innerHTML.split('<table')[0]
              .replace(/<p>/g, '')
              .replace(/<\/p>/g, '\n\n')
              .replace(/<[^>]*>/g, '')
              .trim();

            markdown += preTableText + '\n\n';

            // 处理每个表格
            tables.forEach((table) => {
              const rows = table.querySelectorAll('tr');
              const headers = Array.from(rows[0].querySelectorAll('th')).map((th) => th.textContent.trim());

              // 添加表头
              markdown += '| ' + headers.join(' | ') + ' |\n';

              // 添加分隔行
              markdown += '|' + headers.map(() => '--------').join('|') + '|\n';

              // 添加数据行
              Array.from(rows).slice(1).forEach((row) => {
                const cells = Array.from(row.querySelectorAll('td')).map((td) => td.textContent.trim());
                markdown += '| ' + cells.join(' | ') + ' |\n';
              });

              markdown += '\n';
            });

            // 处理表格之后的内容
            const postTableText = contentEl.innerHTML.split('</table>').pop()
              .replace(/<p>/g, '')
              .replace(/<\/p>/g, '\n\n')
              .replace(/<[^>]*>/g, '')
              .trim();

            if (postTableText) {
              markdown += postTableText;
            }
          } else {
            // 如果没有表格，使用普通的处理方式
            markdown = contentEl.innerHTML
              .replace(/<p>/g, '')
              .replace(/<\/p>/g, '\n\n')
              .replace(/<h3>/g, '### ')
              .replace(/<\/h3>/g, '\n\n')
              .replace(/<strong>/g, '**')
              .replace(/<\/strong>/g, '**')
              .replace(/<code>/g, '`')
              .replace(/<\/code>/g, '`')
              .replace(/<ul>/g, '')
              .replace(/<\/ul>/g, '\n')
              .replace(/<li>/g, '- ')
              .replace(/<\/li>/g, '\n')
              .replace(/<[^>]*>/g, '')
              .replace(/\n\s*\n\s*\n/g, '\n\n')
              .trim();
          }

          messages.push({
            messageId,
            threadId: ATTENTION_THREAD_ID,
            content: markdown,
            type: 'assistant'
          });
        }
      }
    });

    return messages;
  } catch (error) {
    console.error('提取聊天记录时出错:', error);
    return messages;
  }
}

function attachAttentionData(messages) {
  return messages.map((message) => {
    const item = getAttentionItem(message.messageId);
    return {
      ...message,
      attention: {
        weight: item.weight || 0,
        polarity: item.polarity || 'neutral',
        tags: item.tags || []
      }
    };
  });
}

function getAttentionPayload() {
  const messages = attachAttentionData(extractChatHistory());
  return {
    mode: attentionState.mode,
    notes: attentionState.notes || '',
    links: [...attentionState.links],
    messages
  };
}

// 监听来自popup的消息
browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_CHAT_HISTORY') {
    sendResponse(extractChatHistory());
    return true;
  }

  if (message.type === 'START_ATTENTION_MODE') {
    enableAttentionMode();
    sendResponse({ success: true });
    return true;
  }

  if (message.type === 'STOP_ATTENTION_MODE') {
    disableAttentionMode();
    sendResponse({ success: true });
    return true;
  }

  if (message.type === 'SET_ATTENTION_NOTES') {
    attentionState.notes = message.notes || '';
    sendResponse({ success: true });
    return true;
  }

  if (message.type === 'GET_ATTENTION_DATA') {
    sendResponse(getAttentionPayload());
    return true;
  }

  return true;
});
