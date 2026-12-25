import { useEffect, useState } from 'react';
import axios from 'axios';
import { getCurrentMemberId } from '../utils/auth.js';
import { clearMemberReaction } from '../utils/memberReactions.js';
import SafetyActions from '../components/SafetyActions.jsx';
import './css/messages.css';

const mergeMessages = (previous, incoming) => {
  const byId = new Map([...previous, ...incoming].map((message) => [message.id, message]));
  return [...byId.values()].sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0);
};
const validHistory = (data) => Boolean(
    data?.peer && typeof data.peer.name === 'string' &&
    typeof data.active === 'boolean' && typeof data.hasMore === 'boolean' &&
    Array.isArray(data.messages) && data.messages.every((message) => (
      typeof message.id === 'string' && /^[1-9]\d*$/.test(message.id) &&
      typeof message.senderId === 'string' && typeof message.content === 'string' &&
      typeof message.createdAt === 'string'
    )),
);

const Messages = () => {
  const [conversations, setConversations] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [selected, setSelected] = useState(null);
  const [conversation, setConversation] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(null);
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [listLoaded, setListLoaded] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const apiUrl = (import.meta.env.VITE_APP_BASE_URL || '').replace(/\/$/, '');
  const token = localStorage.getItem('authToken');
  const memberId = getCurrentMemberId();
  const auth = { headers: { Authorization: `Bearer ${token}` } };

  useEffect(() => {
    let active = true;
    let socket;
    let reconnect;
    const connect = () => {
      try {
        const url = new URL(`${apiUrl}/api/members/messages/live`, window.location.origin);
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        socket = new WebSocket(url);
        socket.onopen = () => socket.send(JSON.stringify({ type: 'authenticate', token }));
        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'ready') setLive(true);
            if (data.type === 'ready' || data.type === 'refresh') setRefresh((value) => value + 1);
          } catch (parseError) {
            console.error('Invalid message update:', parseError);
            setError('A live update could not be read.');
          }
        };
        socket.onerror = () => setLive(false);
        socket.onclose = (event) => {
          if (!active) return;
          setLive(false);
          if (event.code !== 1008) reconnect = window.setTimeout(connect, 3000);
        };
      } catch (connectionError) {
        console.error('Failed to connect message updates:', connectionError);
        setError('Live updates are unavailable. Messages will still refresh periodically.');
      }
    };
    connect();
    const interval = window.setInterval(() => setRefresh((value) => value + 1), 15000);
    return () => {
      active = false;
      window.clearTimeout(reconnect);
      window.clearInterval(interval);
      socket?.close();
    };
  }, [apiUrl, token]);

  useEffect(() => {
    let active = true;
    const config = { headers: { Authorization: `Bearer ${token}` } };
    Promise.all([
      axios.get(`${apiUrl}/api/members/messages`, config),
      axios.get(`${apiUrl}/api/members/safety/blocks`, config),
    ]).then(([messageResponse, blockResponse]) => {
      if (!active) return;
      const next = messageResponse.data.conversations;
      if (!Array.isArray(next) || !next.every((entry) => entry && typeof entry.peerId === 'string' &&
          typeof entry.name === 'string' && typeof entry.active === 'boolean') ||
          !Array.isArray(blockResponse.data.blocks) || !blockResponse.data.blocks.every(
              (block) => block && typeof block.targetId === 'string',
          )) {
        throw new Error('Invalid conversation list response.');
      }
      setConversations(next);
      setBlocks(blockResponse.data.blocks);
      setListLoaded(true);
      setSelected((current) => current && next.some((entry) => entry.peerId === current) ? current : null);
    }).catch((requestError) => {
      console.error('Failed to load conversations:', requestError.name, requestError.response?.status);
      if (active) setError('Your conversations could not be loaded.');
    });
    return () => { active = false; };
  }, [apiUrl, token, refresh]);

  useEffect(() => {
    if (!selected) return undefined;
    let active = true;
    setHistoryLoading(true);
    axios.get(`${apiUrl}/api/members/messages/${encodeURIComponent(selected)}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(({ data }) => {
      if (!active) return;
      if (!validHistory(data)) throw new Error('Invalid message history response.');
      setConversation((current) => ({
        ...data,
        peerId: selected,
        messages: current?.peerId === selected ? mergeMessages(current.messages, data.messages) : data.messages,
        hasMore: current?.peerId === selected && current.loadedOlder ? current.hasMore : data.hasMore,
        loadedOlder: current?.peerId === selected && current.loadedOlder,
      }));
    }).catch((requestError) => {
      console.error('Failed to load messages:', requestError.name, requestError.response?.status);
      if (active) setError(requestError.response?.data?.message || 'Messages could not be loaded.');
    }).finally(() => {
      if (active) setHistoryLoading(false);
    });
    return () => { active = false; };
  }, [apiUrl, token, selected, refresh]);

  const send = async (event) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !selected) return;
    setSending(true);
    setError('');
    try {
      const item = pending?.content === content ? pending : { content, clientId: crypto.randomUUID() };
      setPending(item);
      await axios.post(`${apiUrl}/api/members/messages/${encodeURIComponent(selected)}`, item, auth);
      setDraft('');
      setPending(null);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      console.error('Failed to send message:', requestError.name, requestError.response?.status);
      setError(requestError.response?.data?.message || 'Your message could not be sent. Retry to use the same message identifier.');
    } finally {
      setSending(false);
    }
  };

  const loadOlder = async () => {
    setLoadingOlder(true);
    setError('');
    try {
      const oldest = conversation.messages[0]?.id;
      const { data } = await axios.get(`${apiUrl}/api/members/messages/${encodeURIComponent(selected)}`, {
        ...auth, params: { before: oldest },
      });
      if (!validHistory(data)) throw new Error('Invalid message history response.');
      setConversation((current) => current?.peerId === selected ? {
        ...current,
        messages: mergeMessages(current.messages, data.messages),
        hasMore: data.hasMore,
        loadedOlder: true,
      } : current);
    } catch (requestError) {
      console.error('Failed to load older messages:', requestError.name, requestError.response?.status);
      setError(requestError.response?.data?.message || 'Older messages could not be loaded.');
    } finally {
      setLoadingOlder(false);
    }
  };

  const unmatch = async () => {
    if (!window.confirm('End this match? Your message history will remain available.')) return;
    try {
      await clearMemberReaction(selected);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      console.error('Failed to end match:', requestError.name, requestError.response?.status);
      setError(requestError.response?.data?.message || 'The match could not be ended.');
    }
  };

  const unblock = async (id) => {
    try {
      await axios.delete(`${apiUrl}/api/members/safety/blocks/${encodeURIComponent(id)}`, auth);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      console.error('Failed to remove block:', requestError.name, requestError.response?.status);
      setError(requestError.response?.data?.message || 'The block could not be removed.');
    }
  };

  return (
    <main className="page-content messages-page game-interface">
      <div>
        <h1>Messages</h1>
        <p>{live ? 'Live Updates Connected' : 'Checking for updates periodically.'}</p>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="messages-layout">
        <section aria-labelledby="matches-heading">
          <h2 id="matches-heading">Your Matches</h2>
          {!listLoaded && !error && <p>Loading conversations...</p>}
          {listLoaded && conversations.length === 0 && <p>No conversations yet.</p>}
          {conversations.map((entry) => (
            <button type="button" className="conversation-choice" key={entry.peerId}
                aria-pressed={selected === entry.peerId} onClick={() => {
                  setSelected(entry.peerId);
                  setConversation(null);
                  setDraft('');
                  setPending(null);
                  setError('');
                }}>
              {entry.name} <span>{entry.active ? entry.intent === 'date' ? 'Date Match' : 'Friend Match' : 'Match Ended'}</span>
            </button>
          ))}
          <h2>Blocked Members</h2>
          {listLoaded && blocks.length === 0 && <p>No blocked members.</p>}
          {blocks.map((block) => (
            <div className="blocked-member" key={block.targetId}>
              <span>{block.name || 'Unavailable Member'}</span>
              <button type="button" onClick={() => unblock(block.targetId)}>Unblock</button>
            </div>
          ))}
        </section>
        <section aria-label="Conversation">
          {!selected && <p>Select a match to view your conversation.</p>}
          {selected && conversation?.peerId !== selected && historyLoading && <p>Loading messages...</p>}
          {selected && conversation?.peerId === selected && (
            <>
              <h2>{conversation.peer.name}</h2>
              {!conversation.active && <p>This match has ended. Your message history is still available.</p>}
              {conversation.hasMore && (
                <button type="button" disabled={loadingOlder} onClick={loadOlder}>Load Older Messages</button>
              )}
              <ol className="message-list" aria-label="Messages">
                {conversation.messages.map((message) => (
                  <li key={message.id} className={message.senderId === memberId ? 'is-mine' : ''}>
                    <span>{message.senderId === memberId ? 'You' : conversation.peer.name}</span>
                    <p>{message.content}</p>
                    <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time>
                  </li>
                ))}
              </ol>
              {conversation.active && (
                <form onSubmit={send} className="message-compose">
                  <label htmlFor="message-content">Message</label>
                  <textarea id="message-content" maxLength={2000} required value={draft}
                      onChange={(event) => { setDraft(event.target.value); setPending(null); }} />
                  <button type="submit" disabled={sending || !draft.trim()}>{sending ? 'Sending...' : 'Send Message'}</button>
                </form>
              )}
              {conversation.active && <button type="button" onClick={unmatch}>End Match</button>}
              <SafetyActions memberId={selected} onBlocked={() => {
                setSelected(null);
                setConversation(null);
                setRefresh((value) => value + 1);
              }} />
            </>
          )}
        </section>
      </div>
    </main>
  );
};

export default Messages;
