import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { createSocket } from '../utils/socket';
import { getApiUrl } from '../utils/apiConfig';
import { useAuth } from './AuthContext';

const ChatNotificationContext = createContext({
  totalUnread: 0,
  unreadByConversation: {},
  floatingPopups: [],
  openConversationId: null,
  setOpenConversationId: () => {},
  dismissPopup: () => {},
  markConversationRead: async () => {},
  sendQuickReply: async () => ({ ok: false }),
  refreshUnreadSummary: async () => {},
});

export function ChatNotificationProvider({ children }) {
  const { user, token } = useAuth();
  const [totalUnread, setTotalUnread] = useState(0);
  const [unreadByConversation, setUnreadByConversation] = useState({});
  const [floatingPopups, setFloatingPopups] = useState([]);
  const [openConversationId, setOpenConversationIdState] = useState(null);

  const openConversationIdRef = useRef(null);
  const dismissedAtCountRef = useRef({});
  const socketRef = useRef(null);

  const setOpenConversationId = useCallback((convId) => {
    const normalized = convId ? String(convId) : null;
    openConversationIdRef.current = normalized;
    setOpenConversationIdState(normalized);
    if (normalized) {
      setFloatingPopups((prev) => prev.filter((p) => p.conversationId !== normalized));
    }
  }, []);

  const recomputeTotal = (map) =>
    Object.values(map).reduce((sum, n) => sum + (Number(n) > 0 ? Number(n) : 0), 0);

  const refreshUnreadSummary = useCallback(async () => {
    const activeToken = token || localStorage.getItem('token');
    if (!activeToken || !user?._id) {
      setTotalUnread(0);
      setUnreadByConversation({});
      setFloatingPopups([]);
      return;
    }

    try {
      const res = await axios.get(getApiUrl('/messages/unread-summary'), {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      const data = res.data || {};
      const byConv = data.unreadByConversation || {};
      setUnreadByConversation(byConv);
      setTotalUnread(typeof data.totalUnread === 'number' ? data.totalUnread : recomputeTotal(byConv));

      const unreadList = Array.isArray(data.unreadConversations) ? data.unreadConversations : [];
      setFloatingPopups((prev) => {
        const prevMap = new Map(prev.map((item) => [item.conversationId, item]));
        const next = [];
        for (const item of unreadList) {
          const cid = String(item.conversationId);
          if (openConversationIdRef.current === cid) continue;
          if (dismissedAtCountRef.current[cid] && dismissedAtCountRef.current[cid] >= item.unreadCount) {
            continue;
          }
          const existing = prevMap.get(cid);
          next.push({
            conversationId: cid,
            sender: item.sender,
            unreadCount: item.unreadCount,
            messages: existing?.messages?.length
              ? existing.messages
              : [{
                  _id: `summary_${cid}_${item.lastMessageAt || ''}`,
                  text: item.lastMessage,
                  createdAt: item.lastMessageAt,
                }],
            lastMessageAt: item.lastMessageAt,
          });
        }
        return next.slice(0, 3);
      });
    } catch (err) {
      // Ignore silent background refresh errors
    }
  }, [token, user?._id]);

  const markConversationRead = useCallback(async (conversationId) => {
    if (!conversationId) return;
    const cid = String(conversationId);
    const activeToken = token || localStorage.getItem('token');
    if (!activeToken) return;

    setFloatingPopups((prev) => prev.filter((p) => p.conversationId !== cid));
    delete dismissedAtCountRef.current[cid];
    setUnreadByConversation((prev) => {
      if (!prev[cid]) return prev;
      const next = { ...prev, [cid]: 0 };
      setTotalUnread(recomputeTotal(next));
      return next;
    });

    try {
      const res = await axios.post(
        getApiUrl(`/messages/conversations/${cid}/read`),
        {},
        { headers: { Authorization: `Bearer ${activeToken}` } }
      );
      if (typeof res.data?.totalUnread === 'number') {
        setTotalUnread(res.data.totalUnread);
      }
    } catch (err) {
      // Keep optimistic clear if transient error
    }
  }, [token]);

  const dismissPopup = useCallback((conversationId) => {
    const cid = String(conversationId);
    setFloatingPopups((prev) => {
      const target = prev.find((p) => p.conversationId === cid);
      if (target) {
        dismissedAtCountRef.current[cid] = target.unreadCount || 1;
      }
      return prev.filter((p) => p.conversationId !== cid);
    });
  }, []);

  const sendQuickReply = useCallback(async (conversationId, text) => {
    const cid = String(conversationId);
    const trimmed = String(text || '').trim();
    if (!trimmed) return { ok: false, error: 'Please type a message.' };

    const activeToken = token || localStorage.getItem('token');
    if (!activeToken) return { ok: false, error: 'Please log in to reply.' };

    try {
      const res = await axios.post(
        getApiUrl(`/messages/conversations/${cid}/messages`),
        { text: trimmed },
        { headers: { Authorization: `Bearer ${activeToken}` } }
      );
      delete dismissedAtCountRef.current[cid];
      setUnreadByConversation((prev) => {
        const next = { ...prev, [cid]: 0 };
        setTotalUnread(recomputeTotal(next));
        return next;
      });
      setFloatingPopups((prev) => prev.filter((p) => p.conversationId !== cid));
      return { ok: true, message: res.data };
    } catch (err) {
      return {
        ok: false,
        error: err.response?.data?.message || 'Unable to send reply.',
      };
    }
  }, [token]);

  // Load initial unread state when logged in
  useEffect(() => {
    refreshUnreadSummary();
  }, [refreshUnreadSummary]);

  // Global Socket.IO listener for incoming chat messages & unread counts across ALL pages
  useEffect(() => {
    const activeToken = token || localStorage.getItem('token');
    const userId = user?._id ? String(user._id) : null;
    if (!activeToken || !userId || !['USER', 'EXPERT'].includes(user?.role)) {
      return;
    }

    const socket = createSocket();
    socketRef.current = socket;

    const handleConnect = () => {
      socket.emit('join_user', userId);
    };

    socket.on('connect', handleConnect);
    if (socket.connected) {
      handleConnect();
    }

    socket.on('incoming_chat_message', (payload) => {
      if (!payload?.conversationId || !payload?.message) return;
      const cid = String(payload.conversationId);
      const isViewingThisChat =
        openConversationIdRef.current === cid &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible';

      if (isViewingThisChat) {
        markConversationRead(cid);
        return;
      }

      const nextConvUnread = Number(payload.unreadCount) || 1;
      delete dismissedAtCountRef.current[cid];

      setUnreadByConversation((prev) => {
        const next = { ...prev, [cid]: nextConvUnread };
        setTotalUnread(
          typeof payload.totalUnread === 'number' ? payload.totalUnread : recomputeTotal(next)
        );
        return next;
      });

      setFloatingPopups((prev) => {
        const existingIdx = prev.findIndex((p) => p.conversationId === cid);
        const incomingMsg = {
          _id: payload.message._id || `${Date.now()}`,
          text: payload.message.text || 'New message',
          createdAt: payload.message.createdAt || new Date().toISOString(),
        };

        if (existingIdx !== -1) {
          const existing = prev[existingIdx];
          const dedupedMsgs = existing.messages.some((m) => m._id === incomingMsg._id)
            ? existing.messages
            : [...existing.messages, incomingMsg].slice(-3);

          const updated = {
            ...existing,
            sender: payload.sender || existing.sender,
            unreadCount: nextConvUnread,
            messages: dedupedMsgs,
            lastMessageAt: incomingMsg.createdAt,
          };
          const rest = prev.filter((_, idx) => idx !== existingIdx);
          return [updated, ...rest].slice(0, 3);
        }

        const created = {
          conversationId: cid,
          sender: payload.sender || { name: 'New Message', role: 'USER', profileImage: '' },
          unreadCount: nextConvUnread,
          messages: [incomingMsg],
          lastMessageAt: incomingMsg.createdAt,
        };
        return [created, ...prev].slice(0, 3);
      });
    });

    socket.on('chat_unread_updated', (payload) => {
      if (!payload?.conversationId) return;
      const cid = String(payload.conversationId);
      setUnreadByConversation((prev) => {
        const next =
          typeof payload.unreadCount === 'number'
            ? { ...prev, [cid]: payload.unreadCount }
            : prev;
        setTotalUnread(
          typeof payload.totalUnread === 'number' ? payload.totalUnread : recomputeTotal(next)
        );
        return next;
      });
      if (payload.unreadCount === 0) {
        setFloatingPopups((prev) => prev.filter((p) => p.conversationId !== cid));
      }
    });

    socket.on('messages_read', ({ conversationId, readBy }) => {
      if (!conversationId || String(readBy) !== userId) return;
      const cid = String(conversationId);
      setUnreadByConversation((prev) => {
        const next = { ...prev, [cid]: 0 };
        setTotalUnread(recomputeTotal(next));
        return next;
      });
      setFloatingPopups((prev) => prev.filter((p) => p.conversationId !== cid));
    });

    return () => {
      socket.off('connect', handleConnect);
      socket.off('incoming_chat_message');
      socket.off('chat_unread_updated');
      socket.off('messages_read');
      socket.disconnect();
    };
  }, [token, user?._id, user?.role, markConversationRead]);

  return (
    <ChatNotificationContext.Provider
      value={{
        totalUnread,
        unreadByConversation,
        floatingPopups,
        openConversationId,
        setOpenConversationId,
        dismissPopup,
        markConversationRead,
        sendQuickReply,
        refreshUnreadSummary,
      }}
    >
      {children}
    </ChatNotificationContext.Provider>
  );
}

export const useChatNotifications = () => useContext(ChatNotificationContext);
