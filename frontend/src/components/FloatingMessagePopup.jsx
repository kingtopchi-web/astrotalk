import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, Send, X, ArrowUpRight, User, CheckCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import { useChatNotifications } from '../context/ChatNotificationContext';

function SingleMessagePopup({ popup, isExpert, onOpenChat, onDismiss, onMarkRead, onQuickReply }) {
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || sending) return;
    setError('');
    setSending(true);
    const res = await onQuickReply(popup.conversationId, replyText);
    setSending(false);
    if (res.ok) {
      setReplyText('');
    } else {
      setError(res.error || 'Could not send reply');
    }
  };

  const sender = popup.sender || {};
  const unreadLabel = popup.unreadCount > 99 ? '99+' : popup.unreadCount;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-emerald-500/30 dark:border-emerald-500/40 overflow-hidden w-full animate-in slide-in-from-bottom-4 fade-in duration-200">
      {/* WhatsApp-style Header */}
      <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2.5 flex items-center justify-between gap-2 text-white">
        <div
          onClick={() => onOpenChat(popup.conversationId)}
          className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
        >
          <div className="relative shrink-0">
            {sender.profileImage ? (
              <img
                src={sender.profileImage}
                alt={sender.name || 'User'}
                className="w-9 h-9 rounded-full object-cover border border-white/40"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center border border-white/30">
                <User size={18} />
              </div>
            )}
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-lime-300 border-2 border-emerald-700" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="font-bold text-sm truncate leading-tight">
                {sender.name || (isExpert ? 'Client' : 'Expert')}
              </p>
              <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold leading-none">
                {unreadLabel} new
              </span>
            </div>
            <p className="text-[11px] text-emerald-100 truncate">
              {sender.role === 'EXPERT' ? 'Expert Message' : 'Client Message'} · Tap to open chat
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onMarkRead(popup.conversationId)}
            title="Mark as read"
            className="p-2 rounded-lg hover:bg-white/20 text-white/90 hover:text-white transition-colors cursor-pointer touch-manipulation"
          >
            <CheckCheck size={15} />
          </button>
          <button
            type="button"
            onClick={() => onOpenChat(popup.conversationId)}
            title="Open Full Chat"
            className="p-2 rounded-lg hover:bg-white/20 text-white/90 hover:text-white transition-colors cursor-pointer touch-manipulation"
          >
            <ArrowUpRight size={16} />
          </button>
          <button
            type="button"
            onClick={() => onDismiss(popup.conversationId)}
            title="Dismiss"
            className="p-2 rounded-lg hover:bg-white/20 text-white/90 hover:text-white transition-colors cursor-pointer touch-manipulation"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Incoming Message Previews */}
      <div className="px-3.5 py-2.5 bg-slate-50/90 dark:bg-slate-950/60 space-y-1.5 max-h-36 overflow-y-auto">
        {(popup.messages || []).map((m) => (
          <div
            key={m._id}
            onClick={() => onOpenChat(popup.conversationId)}
            className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl rounded-tl-xs px-3 py-2 shadow-xs cursor-pointer hover:border-emerald-300 transition-colors"
          >
            <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 break-words leading-snug">
              {m.text}
            </p>
            {m.createdAt && (
              <p className="text-[10px] text-slate-400 mt-1 text-right">
                {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Inline Quick Reply Bar */}
      <form onSubmit={handleSubmit} className="p-2.5 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
        {error && (
          <p className="text-[11px] font-medium text-rose-600 px-1">{error}</p>
        )}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={replyText}
            onChange={(e) => {
              setReplyText(e.target.value);
              if (error) setError('');
            }}
            placeholder="Quick reply..."
            className="flex-1 min-w-0 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-3.5 py-2 text-[15px] sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 transition-all"
          />
          <button
            type="submit"
            disabled={!replyText.trim() || sending}
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 cursor-pointer touch-manipulation"
            title="Send Reply"
          >
            <Send size={15} />
          </button>
        </div>
      </form>
    </div>
  );
}

export default function FloatingMessagePopup() {
  const { user } = useAuth();
  const { activeCall } = useCall();
  const navigate = useNavigate();
  const {
    floatingPopups,
    dismissPopup,
    markConversationRead,
    sendQuickReply,
  } = useChatNotifications();

  if (!user?._id || !['USER', 'EXPERT'].includes(user?.role)) return null;
  if (!floatingPopups || floatingPopups.length === 0) return null;

  const isExpert = user.role === 'EXPERT';

  const handleOpenChat = (conversationId) => {
    const basePath = isExpert ? '/expert/messages' : '/messages';
    markConversationRead(conversationId);
    navigate(`${basePath}?conversationId=${encodeURIComponent(conversationId)}`);
  };

  // Shift above active minimized call widget if present
  const bottomOffsetClass = activeCall ? 'bottom-36 md:bottom-24' : 'bottom-20 md:bottom-5';

  return (
    <div className={`fixed ${bottomOffsetClass} left-3 right-3 sm:left-auto sm:right-5 z-[55] sm:w-[360px] max-h-[calc(100dvh-110px)] overflow-y-auto flex flex-col gap-2.5 pointer-events-auto`}>
      {floatingPopups.map((popup) => (
        <SingleMessagePopup
          key={popup.conversationId}
          popup={popup}
          isExpert={isExpert}
          onOpenChat={handleOpenChat}
          onDismiss={dismissPopup}
          onMarkRead={markConversationRead}
          onQuickReply={sendQuickReply}
        />
      ))}
    </div>
  );
}
