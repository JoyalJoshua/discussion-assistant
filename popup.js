const $ = s => document.querySelector(s);
let state = null;

function pageState() {
  const shell = document.querySelector('[data-faculty-chat-panel]');
  if (!shell) return { ok:false, error:'Saveetha chat panel is not loaded yet. Open Chat and try again.' };
  const mode = shell.dataset.chatMode || '';
  if (mode !== 'topic') {
    if (mode === 'topics') return { ok:false, mode:'topics', error:'You are on the Discussion Topics list. Click one topic to open its comments.' };
    return { ok:false, error:'Open Chat → Discussion topics, then click one topic.' };
  }
  const viewerId = shell.dataset.viewerId || '';
  const topicId = shell.dataset.activeTopicId || '';
  const topicTitle = document.querySelector('.faculty-chat-conversation-header h2')?.textContent?.trim() ||
    document.querySelector('[data-faculty-chat-panel] .faculty-chat-conversation-header')?.textContent?.trim() || 'Current discussion topic';
  const articles = [...document.querySelectorAll('[data-chat-message-list] article[data-chat-message-id]')];
  const messages = articles.map(article => {
    const senderId = article.dataset.senderId || '';
    const senderName = article.querySelector('.faculty-chat-message-meta strong')?.textContent?.trim() || 'Student';
    const text = article.querySelector('.faculty-chat-message-text')?.innerText?.trim() || '';
    const isAI = article.classList.contains('is-ai') || senderName.toLowerCase() === 'scholar';
    return { id:article.dataset.chatMessageId, senderId, senderName, text, isAI };
  }).filter(m => m.text);
  const eligible = messages.filter(m => !m.isAI && (!viewerId || m.senderId !== viewerId));
  return {ok:true, viewerId, topicId, topicTitle, messages, eligibleCount:eligible.length};
}

async function getState() {
  const tabs = await chrome.tabs.query({active:true,currentWindow:true});
  const tab = tabs[0];
  if (!tab?.id || !tab.url?.startsWith('https://learner.saveetha.in/')) throw new Error('Open your Saveetha page in the active tab.');
  try {
    const result = await chrome.scripting.executeScript({target:{tabId:tab.id}, func:pageState});
    return result?.[0]?.result || {ok:false,error:'Could not read the Saveetha page.'};
  } catch (e) {
    throw new Error('Chrome blocked page access. Reload the Saveetha tab once, then reopen the extension.');
  }
}

async function highlight(id) {
  const tabs = await chrome.tabs.query({active:true,currentWindow:true});
  if (!tabs[0]?.id) return;
  await chrome.scripting.executeScript({target:{tabId:tabs[0].id}, args:[id], func:(messageId)=>{
    const el = document.querySelector(`article[data-chat-message-id="${CSS.escape(messageId)}"]`);
    if (!el) return false;
    el.scrollIntoView({behavior:'smooth',block:'center'});
    const old = el.style.outline;
    el.style.outline='3px solid #2563eb';
    setTimeout(()=>el.style.outline=old,1800);
    return true;
  }});
}

function draftFor(m) {
  return `Hi ${m.senderName},\n\nYour point about this topic is clear, especially the way you described the practical approach. I think one useful aspect to consider is how the proposed method could be evaluated in a real implementation.\n\nQuestion: What specific criteria would you use to evaluate the effectiveness of the approach you described?`;
}
function aiPromptFor(m, topic) {
  return `Act as a college student participating in a technical discussion forum.\n\nTopic: ${topic}\n\nStudent: ${m.senderName}\n\nStudent's comment:\n${m.text}\n\nWrite one natural, concise reply (2-4 sentences) that directly engages with the student's idea. Then ask ONE meaningful technical follow-up question. Avoid generic praise and do not mention AI. Output exactly:\nReply: ...\nQuestion: ...`;
}
function sample(arr,n){const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a.slice(0,n);}
function render(items){
  const root=$('#cards'); root.innerHTML=''; const tpl=$('#cardTemplate');
  items.forEach(m=>{
    const node=tpl.content.cloneNode(true); const card=node.querySelector('.card');
    node.querySelector('.name').textContent=m.senderName;
    node.querySelector('.comment').textContent=m.text;
    node.querySelector('.draft').value=draftFor(m);
    node.querySelector('.copy').onclick=async e=>{await navigator.clipboard.writeText(e.target.closest('.card').querySelector('.draft').value);e.target.textContent='Copied';setTimeout(()=>e.target.textContent='Copy draft',900)};
    node.querySelector('.prompt').onclick=async e=>{await navigator.clipboard.writeText(aiPromptFor(m,state.topicTitle));e.target.textContent='Prompt copied';setTimeout(()=>e.target.textContent='Copy AI prompt',900)};
    node.querySelector('.show').onclick=()=>highlight(m.id);
    root.appendChild(node);
  });
}
async function load(){
  try{
    state=await getState();
    if(!state.ok){$('#status').textContent=state.error;$('#status').className='error';$('#topic').textContent='';return;}
    $('#status').textContent=`${state.eligibleCount} eligible student comments found`;
    $('#status').className='ok';
    $('#topic').textContent=state.topicTitle;
  }catch(e){$('#status').textContent=e.message;$('#status').className='error';}
}
$('#selectBtn').onclick=()=>{
  if(!state?.ok)return;
  const n=Math.max(1,Math.min(Number($('#count').value)||5,20));
  const eligible=state.messages.filter(m=>!m.isAI&&(!state.viewerId||m.senderId!==state.viewerId));
  render(sample(eligible,n));
};
$('#refreshBtn').onclick=load;
load();
