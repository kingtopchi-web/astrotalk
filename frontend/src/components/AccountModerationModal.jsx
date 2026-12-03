import React from 'react';
import { useAuth } from '../context/AuthContext';

const AccountModerationModal = () => {
  const { moderationAlert, clearModerationAlert } = useAuth();

  if (!moderationAlert) return null;

  const { type, title, message, reason, noticeMessage, suspendedUntil } = moderationAlert;

  const isBlocked = type === 'BLOCKED';
  const isSuspended = type === 'SUSPENDED';
  const isWarning = type === 'WARNING';
  const isReinstated = type === 'REINSTATED';

  const headerStyle = isBlocked
    ? 'bg-red-600 text-white'
    : isSuspended
    ? 'bg-orange-600 text-white'
    : isReinstated
    ? 'bg-emerald-600 text-white'
    : 'bg-amber-500 text-white';

  const iconName = isBlocked
    ? 'block'
    : isSuspended
    ? 'pause_circle'
    : isReinstated
    ? 'verified_user'
    : 'warning';

  const defaultTitle = isBlocked
    ? 'Account Permanently Blocked'
    : isSuspended
    ? 'Account Temporarily Suspended'
    : isReinstated
    ? 'Account Reinstated'
    : 'Official Moderation Warning';

  const handleAction = () => {
    clearModerationAlert();
    if (isBlocked) {
      window.location.href = '/login';
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/75 backdrop-blur-sm p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className={`px-6 py-5 flex items-center gap-3 ${headerStyle}`}>
          <span className="material-symbols-outlined text-3xl shrink-0">{iconName}</span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-90">
              Platform Safety &amp; Moderation
            </p>
            <h3 className="text-lg font-extrabold leading-tight">
              {title || defaultTitle}
            </h3>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
            {message ||
              (isBlocked
                ? 'Your account has been permanently blocked by Platform Administration due to policy violations.'
                : isSuspended
                ? 'Your account has been temporarily suspended by Platform Administration. Interactive features are restricted.'
                : isReinstated
                ? 'Your account has been restored by Administration. All platform features are active again.'
                : 'You have received an official warning from Platform Administration.')}
          </p>

          {(reason || noticeMessage || suspendedUntil) && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-xs">
              {reason && (
                <div>
                  <span className="font-bold text-slate-500 dark:text-slate-400 uppercase block text-[10px]">
                    Reason
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{reason}</span>
                </div>
              )}
              {noticeMessage && (
                <div>
                  <span className="font-bold text-slate-500 dark:text-slate-400 uppercase block text-[10px]">
                    Admin Notice
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">{noticeMessage}</span>
                </div>
              )}
              {isSuspended && suspendedUntil && (
                <div>
                  <span className="font-bold text-slate-500 dark:text-slate-400 uppercase block text-[10px]">
                    Suspension Ends
                  </span>
                  <span className="font-semibold text-orange-700 dark:text-orange-400">
                    {new Date(suspendedUntil).toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          )}

          {isWarning && (
            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 font-medium">
              Please adhere strictly to community guidelines to avoid suspension or permanent account block.
            </p>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={handleAction}
            className={`px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90 ${
              isBlocked
                ? 'bg-red-600'
                : isSuspended
                ? 'bg-orange-600'
                : isReinstated
                ? 'bg-emerald-600'
                : 'bg-slate-900 dark:bg-amber-600'
            }`}
          >
            {isBlocked ? 'Go to Login' : 'I Understand'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AccountModerationModal;
