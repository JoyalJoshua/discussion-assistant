const $ = s => document.querySelector(s);

let state = null;
let selectedItems = [];

/* -------------------------------------------------------
   PAGE READING
------------------------------------------------------- */

function pageState() {
  const shell = document.querySelector('[data-faculty-chat-panel]');

  if (!shell) {
    return {
      ok: false,
      error: 'Saveetha chat panel is not loaded yet. Open Chat and try again.'
    };
  }

  const mode = shell.dataset.chatMode || '';

  if (mode !== 'topic') {
    if (mode === 'topics') {
      return {
        ok: false,
        mode: 'topics',
        error: 'You are on the Discussion Topics list. Open one topic first.'
      };
    }

    return {
      ok: false,
      error: 'Open Chat → Discussion topics → open one topic.'
    };
  }

  const viewerId = shell.dataset.viewerId || '';
  const topicId = shell.dataset.activeTopicId || '';

  const topicTitle =
    document.querySelector('.faculty-chat-conversation-header h2')
      ?.textContent?.trim() ||
    'Current discussion topic';

  const articles = [
    ...document.querySelectorAll(
      '[data-chat-message-list] article[data-chat-message-id]'
    )
  ];

  const messages = articles
    .map(article => {
      const senderId = article.dataset.senderId || '';

      const senderName =
        article.querySelector(
          '.faculty-chat-message-meta strong'
        )?.textContent?.trim() || 'Student';

      const text =
        article.querySelector(
          '.faculty-chat-message-text'
        )?.innerText?.trim() || '';

      const replyBtn = article.querySelector('[data-chat-reply]');

      const isAI =
        article.classList.contains('is-ai') ||
        senderName.toLowerCase() === 'scholar';

      return {
        id: article.dataset.chatMessageId,
        senderId,
        senderName,
        text,
        isAI,
        replyMessageId:
          replyBtn?.dataset.messageId ||
          article.dataset.chatMessageId
      };
    })
    .filter(m => m.text);

  const eligible = messages.filter(
    m =>
      !m.isAI &&
      (!viewerId || m.senderId !== viewerId)
  );

  return {
    ok: true,
    viewerId,
    topicId,
    topicTitle,
    messages,
    eligibleCount: eligible.length
  };
}


/* -------------------------------------------------------
   READ SAVEETHA PAGE
------------------------------------------------------- */

async function getState() {
  const tabs = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  const tab = tabs[0];

  if (
    !tab?.id ||
    !tab.url?.startsWith(
      'https://learner.saveetha.in/'
    )
  ) {
    throw new Error(
      'Open your Saveetha page in the active tab.'
    );
  }

  try {
    const result =
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: pageState
      });

    return (
      result?.[0]?.result || {
        ok: false,
        error: 'Could not read the Saveetha page.'
      }
    );
  } catch (e) {
    throw new Error(
      'Chrome blocked page access. Reload the Saveetha tab once, then reopen the extension.'
    );
  }
}


/* -------------------------------------------------------
   RANDOM SELECTION
------------------------------------------------------- */

function sample(arr, n) {
  const a = [...arr];

  for (
    let i = a.length - 1;
    i > 0;
    i--
  ) {
    const j = Math.floor(
      Math.random() * (i + 1)
    );

    [a[i], a[j]] =
      [a[j], a[i]];
  }

  return a.slice(0, n);
}


/* -------------------------------------------------------
   QUESTION STYLES
------------------------------------------------------- */

const QUESTION_STYLES = [
  {
    name: 'Practical application',
    instruction:
      'Ask how the student would apply their idea in a realistic implementation.'
  },

  {
    name: 'Challenge',
    instruction:
      'Identify a realistic problem or limitation that could affect the student’s approach.'
  },

  {
    name: 'Comparison',
    instruction:
      'Ask the student to compare their approach with a relevant alternative.'
  },

  {
    name: 'Evaluation',
    instruction:
      'Ask how the student would measure or evaluate whether their idea works.'
  },

  {
    name: 'Improvement',
    instruction:
      'Ask about one concrete improvement or extension to the student’s idea.'
  },

  {
    name: 'Scenario',
    instruction:
      'Introduce a realistic change in conditions and ask how their approach would respond.'
  },

  {
    name: 'Trade-off',
    instruction:
      'Ask about a meaningful trade-off such as cost, accuracy, speed, scalability, or reliability.'
  },

  {
    name: 'Technical decision',
    instruction:
      'Ask the student to justify a specific technical choice related to their comment.'
  }
];


/* -------------------------------------------------------
   CREATE UNIQUE QUESTION PLAN
------------------------------------------------------- */

function createQuestionPlan(count) {
  const styles = sample(
    QUESTION_STYLES,
    Math.min(
      count,
      QUESTION_STYLES.length
    )
  );

  return styles;
}


/* -------------------------------------------------------
   FALLBACK DRAFT
------------------------------------------------------- */

function fallbackDraft(m, style) {

  const replies = [
    `Hi ${m.senderName}, I found your point about the specific approach you described interesting. It connects well with the practical side of the discussion.`,

    `Hi ${m.senderName}, your comment highlights an important part of the topic. I think the idea becomes more useful when we consider how it would work in a real implementation.`,

    `Hi ${m.senderName}, I liked the way your comment focused on a specific aspect of the topic. That also raises an interesting practical consideration.`
  ];

  const questions = {
    'Practical application':
      'How would you apply this approach in a realistic project situation?',

    'Challenge':
      'What is one practical limitation you would expect when implementing this approach?',

    'Comparison':
      'How would you compare this approach with another method that could solve the same problem?',

    'Evaluation':
      'Which measurable factor would you use to determine whether this approach is successful?',

    'Improvement':
      'What is one specific improvement you would make if you developed this approach further?',

    'Scenario':
      'If one important condition in your proposed approach changed, how would you adapt the solution?',

    'Trade-off':
      'What trade-off would you consider most important when choosing this approach?',

    'Technical decision':
      'What technical factor would most influence the decision you described?'
  };

  const reply =
    replies[
      Math.floor(
        Math.random() * replies.length
      )
    ];

  return `Reply:
${reply}

Question:
${questions[style.name]}`;
}


/* -------------------------------------------------------
   AI PROMPT
------------------------------------------------------- */

function aiPromptFor(
  m,
  topic,
  style,
  previousQuestions = []
) {

  const previous =
    previousQuestions.length
      ? previousQuestions
          .map(
            (q, i) =>
              `${i + 1}. ${q}`
          )
          .join('\n')
      : 'None';

  return `Act as a college student participating naturally in a technical discussion forum.

DISCUSSION TOPIC:
${topic}

STUDENT:
${m.senderName}

STUDENT'S COMMENT:
${m.text}

YOUR TASK:
Write ONE concise reply and ONE meaningful follow-up question.

REPLY REQUIREMENTS:
- Directly refer to a specific idea from the student's comment.
- Add a useful observation or connection.
- Do not simply say "I agree", "Good point", or "Nice explanation".
- Do not repeat the student's comment.
- Sound like a genuine college student.
- Keep the reply to 2-4 sentences.
- Do not mention that AI was used.

QUESTION STYLE:
${style.name}

QUESTION INSTRUCTION:
${style.instruction}

QUESTION REQUIREMENTS:
- The question must depend on the student's actual comment.
- It must encourage reasoning, justification, application, or analysis.
- Do not ask for a basic definition.
- Do not ask something already answered in the comment.
- Avoid generic questions.
- Avoid repeatedly starting with "What", "How", or "Why".
- Do not use the same grammatical structure as previous questions.

PREVIOUS QUESTIONS FROM THIS BATCH:
${previous}

IMPORTANT:
The new question must be meaningfully different from the previous questions in:
1. wording
2. sentence structure
3. reasoning type
4. focus

Do not force the selected question style if it does not fit the student's comment. Rephrase it naturally so it fits the student's actual idea.

OUTPUT EXACTLY:

Reply:
<reply>

Question:
<question>`;
}


/* -------------------------------------------------------
   COPY TEXT
------------------------------------------------------- */

async function copyText(text, button, original) {

  try {

    await navigator.clipboard.writeText(text);

    button.textContent = 'Copied ✓';

    setTimeout(() => {
      button.textContent = original;
    }, 1000);

  } catch (e) {

    button.textContent = 'Copy failed';

    setTimeout(() => {
      button.textContent = original;
    }, 1000);

  }
}


/* -------------------------------------------------------
   HIGHLIGHT ORIGINAL COMMENT
------------------------------------------------------- */

async function highlight(id) {

  const tabs =
    await chrome.tabs.query({
      active: true,
      currentWindow: true
    });

  if (!tabs[0]?.id) return;

  await chrome.scripting.executeScript({
    target: {
      tabId: tabs[0].id
    },

    args: [id],

    func: messageId => {

      const el =
        document.querySelector(
          `article[data-chat-message-id="${CSS.escape(messageId)}"]`
        );

      if (!el) return false;

      el.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });

      const oldOutline =
        el.style.outline;

      el.style.outline =
        '3px solid #2563eb';

      setTimeout(() => {
        el.style.outline =
          oldOutline;
      }, 2000);

      return true;
    }
  });
}


/* -------------------------------------------------------
   RENDER CARDS
------------------------------------------------------- */

function render(items) {

  const root =
    $('#cards');

  root.innerHTML = '';

  const tpl =
    $('#cardTemplate');

  items.forEach((m, index) => {

    const node =
      tpl.content.cloneNode(true);

    const card =
      node.querySelector('.card');

    const style =
      m.questionStyle;

    node.querySelector(
      '.name'
    ).textContent =
      m.senderName;

    node.querySelector(
      '.comment'
    ).textContent =
      m.text;

    node.querySelector(
      '.style'
    ).textContent =
      style.name;

    const draft =
      node.querySelector('.draft');

    draft.value =
      fallbackDraft(
        m,
        style
      );

    const copyDraft =
      node.querySelector(
        '.copyDraft'
      );

    copyDraft.onclick =
      () =>
        copyText(
          draft.value,
          copyDraft,
          'Copy draft'
        );

    const copyQuestion =
      node.querySelector(
        '.copyQuestion'
      );

    copyQuestion.onclick =
      async () => {

        const text =
          draft.value
            .split(
              'Question:'
            )[1]
            ?.trim() || '';

        await copyText(
          text,
          copyQuestion,
          'Copy question'
        );
      };

    const promptButton =
      node.querySelector(
        '.prompt'
      );

    promptButton.onclick =
      async () => {

        const previousQuestions =
          selectedItems
            .slice(0, index)
            .map(
              x =>
                x.generatedQuestion ||
                ''
            )
            .filter(Boolean);

        const prompt =
          aiPromptFor(
            m,
            state.topicTitle,
            style,
            previousQuestions
          );

        await copyText(
          prompt,
          promptButton,
          'Copy AI prompt'
        );
      };

    node.querySelector(
      '.show'
    ).onclick =
      () =>
        highlight(m.id);

    node.querySelector(
      '.regenerate'
    ).onclick =
      () => {

        draft.value =
          fallbackDraft(
            m,
            style
          );
      };

    root.appendChild(
      node
    );
  });
}


/* -------------------------------------------------------
   LOAD
------------------------------------------------------- */

async function load() {

  try {

    state =
      await getState();

    if (!state.ok) {

      $('#status').textContent =
        state.error;

      $('#status').className =
        'error';

      $('#topic').textContent =
        '';

      return;
    }

    $('#status').textContent =
      `${state.eligibleCount} eligible student comments found`;

    $('#status').className =
      'ok';

    $('#topic').textContent =
      state.topicTitle;

  } catch (e) {

    $('#status').textContent =
      e.message;

    $('#status').className =
      'error';
  }
}


/* -------------------------------------------------------
   SELECT RANDOM COMMENTS
------------------------------------------------------- */

$('#selectBtn').onclick =
  () => {

    if (!state?.ok)
      return;

    const n =
      Math.max(
        1,
        Math.min(
          Number(
            $('#count').value
          ) || 5,
          20
        )
      );

    const eligible =
      state.messages.filter(
        m =>
          !m.isAI &&
          (!state.viewerId ||
            m.senderId !==
              state.viewerId)
      );

    if (
      eligible.length <
      n
    ) {

      $('#status').textContent =
        `Only ${eligible.length} eligible comments are available.`;

      $('#status').className =
        'error';

      return;
    }

    const styles =
      createQuestionPlan(n);

    selectedItems =
      sample(
        eligible,
        n
      ).map(
        (m, i) => ({
          ...m,
          questionStyle:
            styles[i]
        })
      );

    render(
      selectedItems
    );

    $('#status').textContent =
      `${n} comments selected with diverse question styles`;

    $('#status').className =
      'ok';
  };


/* -------------------------------------------------------
   REFRESH
------------------------------------------------------- */

$('#refreshBtn').onclick =
  async () => {

    $('#cards').innerHTML = '';

    selectedItems = [];

    await load();
  };


load();