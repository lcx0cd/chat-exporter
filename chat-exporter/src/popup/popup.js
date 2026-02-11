document.addEventListener('DOMContentLoaded', () => {
  const exportBtn = document.getElementById('exportBtn');
  const startAttentionBtn = document.getElementById('startAttentionBtn');
  const syncAttentionBtn = document.getElementById('syncAttentionBtn');
  const formatSelect = document.getElementById('formatSelect');
  const statusDiv = document.getElementById('status');
  const statsDiv = document.getElementById('stats');
  const focusNotesInput = document.getElementById('focusNotes');

  function setStatus(text, timeoutMs = 1800) {
    statusDiv.textContent = text;
    if (timeoutMs > 0) {
      setTimeout(() => {
        if (statusDiv.textContent === text) {
          statusDiv.textContent = '';
        }
      }, timeoutMs);
    }
  }

  async function getActiveTab() {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tabs || tabs.length === 0) {
      throw new Error('无法获取当前标签页');
    }

    const tab = tabs[0];
    if (!tab.url || !tab.url.includes('tu-zi.com')) {
      throw new Error('请在tu-zi.com网站上使用此插件');
    }

    return tab;
  }

  function updateStats(payload) {
    if (!payload || !Array.isArray(payload.messages)) {
      statsDiv.textContent = '重点: 0 ｜ 连线: 0 ｜ 消息: 0';
      return;
    }

    const focusCount = payload.messages.filter((msg) => msg.attention && msg.attention.weight > 0).length;
    const linksCount = Array.isArray(payload.links) ? payload.links.length : 0;
    const messageCount = payload.messages.length;

    statsDiv.textContent = `重点: ${focusCount} ｜ 连线: ${linksCount} ｜ 消息: ${messageCount}`;
  }

  function buildContextPack(payload, notes) {
    const messages = payload.messages || [];
    const links = payload.links || [];

    const sorted = [...messages].sort((a, b) => {
      const wA = a.attention ? a.attention.weight : 0;
      const wB = b.attention ? b.attention.weight : 0;
      if (wB !== wA) {
        return wB - wA;
      }
      return a.messageId.localeCompare(b.messageId);
    });

    return {
      meta: {
        exportedAt: new Date().toISOString(),
        strategy: 'weight_desc_then_messageId',
        source: 'chat-exporter'
      },
      summaryHints: notes || '',
      threads: [
        {
          threadId: 'thread-1',
          messages
        }
      ],
      highlights: messages
        .filter((msg) => msg.attention && msg.attention.weight > 0)
        .map((msg) => ({
          messageId: msg.messageId,
          weight: msg.attention.weight,
          polarity: msg.attention.polarity,
          snippet: msg.content.slice(0, 140)
        })),
      edges: links,
      renderOrder: sorted.map((msg) => msg.messageId)
    };
  }

  function buildMarkdown(messages) {
    const sections = messages.map((msg) => {
      const role = msg.type === 'user' ? '用户' : 'AI';
      const weight = msg.attention ? msg.attention.weight : 0;
      return `### ${role}（权重:${weight}）\n${msg.content}\n`;
    });

    const highlights = messages
      .filter((msg) => msg.attention && msg.attention.weight > 0)
      .map((msg) => `- ${msg.messageId} | 权重 ${msg.attention.weight} | ${msg.content.slice(0, 80)}`)
      .join('\n');

    return `${sections.join('\n')}\n\n---\n\n## 人工重点摘要\n${highlights || '- 无'}\n`;
  }

  async function fetchAttentionPayload() {
    const tab = await getActiveTab();
    const notes = focusNotesInput.value.trim();

    await browser.tabs.sendMessage(tab.id, {
      type: 'SET_ATTENTION_NOTES',
      notes
    });

    const payload = await browser.tabs.sendMessage(tab.id, { type: 'GET_ATTENTION_DATA' });
    updateStats(payload);
    return payload;
  }

  startAttentionBtn.addEventListener('click', async () => {
    try {
      const tab = await getActiveTab();
      await browser.tabs.sendMessage(tab.id, { type: 'START_ATTENTION_MODE' });
      setStatus('标注模式已开启，请回页面点击消息。');
    } catch (error) {
      setStatus(`开启失败: ${error.message}`, 2500);
    }
  });

  syncAttentionBtn.addEventListener('click', async () => {
    try {
      await fetchAttentionPayload();
      setStatus('标注数据同步成功。');
    } catch (error) {
      setStatus(`同步失败: ${error.message}`, 2500);
    }
  });

  // 导出聊天记录
  exportBtn.addEventListener('click', async () => {
    try {
      statusDiv.textContent = '正在导出...';
      exportBtn.disabled = true;

      const payload = await fetchAttentionPayload();
      const chatHistory = payload.messages;

      if (!chatHistory || chatHistory.length === 0) {
        throw new Error('未找到聊天记录，请确保页面已加载完成');
      }

      let content;
      let fileExtension;
      const format = formatSelect.value;

      if (format === 'json') {
        content = JSON.stringify(payload, null, 2);
        fileExtension = 'json';
      } else if (format === 'context-pack') {
        content = JSON.stringify(buildContextPack(payload, focusNotesInput.value.trim()), null, 2);
        fileExtension = 'context-pack.json';
      } else {
        content = buildMarkdown(chatHistory);
        fileExtension = 'md';
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `chat-history-${timestamp}.${fileExtension}`;

      const a = document.createElement('a');
      const blob = new Blob([content], {
        type: format.includes('json') ? 'application/json' : 'text/markdown;charset=utf-8'
      });
      a.href = URL.createObjectURL(blob);
      a.download = filename;

      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      setTimeout(() => {
        URL.revokeObjectURL(a.href);
      }, 100);

      statusDiv.textContent = '导出成功！';
      setTimeout(() => {
        statusDiv.textContent = '';
        exportBtn.disabled = false;
      }, 2000);
    } catch (error) {
      console.error('导出失败:', error);
      statusDiv.textContent = '导出失败: ' + error.message;
      exportBtn.disabled = false;
    }
  });
});
