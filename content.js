(() => {
  const api = {
    getState() {
      const shell = document.querySelector('[data-faculty-chat-panel]');
      if (!shell) return { ok: false, error: 'Open the Saveetha subject Chat tab.' };

      const mode = shell.dataset.chatMode || '';
      if (mode !== 'topic') {
        if (mode === 'topics') {
          return { ok: false, mode: 'topics', error: 'Discussion topics list detected. Open one topic to load its student comments.' };
        }
        return { ok: false, error: 'Open Chat → Discussion topics, then open one topic.' };
      }

      const viewerId = shell.dataset.viewerId || '';
      const topicId = shell.dataset.activeTopicId || '';
      const topicTitle = document.querySelector('.faculty-chat-conversation-header h2')?.textContent?.trim() || '';

      const messages = [...document.querySelectorAll('[data-chat-message-list] article[data-chat-message-id]')]
        .map(article => {
          const senderId = article.dataset.senderId || '';
          const senderName = article.querySelector('.faculty-chat-message-meta strong')?.textContent?.trim() || 'Student';
          const text = article.querySelector('.faculty-chat-message-text')?.innerText?.trim() || '';
          const replyBtn = article.querySelector('[data-chat-reply]');
          const isAI = article.classList.contains('is-ai') || senderName.toLowerCase() === 'scholar';
          return {
            id: article.dataset.chatMessageId,
            senderId,
            senderName,
            text,
            isAI,
            replyMessageId: replyBtn?.dataset.messageId || article.dataset.chatMessageId
          };
        })
        .filter(m => m.text);

      return {
        ok: true,
        viewerId,
        topicId,
        topicTitle,
        messages,
        eligibleCount: messages.filter(m => !m.isAI && m.senderId !== viewerId).length
      };
    },

    highlight(messageId) {
      const el = document.querySelector(`article[data-chat-message-id="${CSS.escape(messageId)}"]`);
      if (!el) return false;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.style.outline = '3px solid #2563eb';
      setTimeout(() => { el.style.outline = ''; }, 1800);
      return true;
    }
  };

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    try {
      if (msg?.type === 'GET_STATE') sendResponse(api.getState());
      if (msg?.type === 'HIGHLIGHT') sendResponse({ ok: api.highlight(msg.messageId) });
    } catch (e) {
      sendResponse({ ok: false, error: e.message });
    }
    return true;
  });
})();