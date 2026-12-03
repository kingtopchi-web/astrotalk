import axios from 'axios';
import { getApiUrl } from './apiConfig';

// Initial role-based sample notifications matching the user's exact specification
export const getInitialNotificationsByRole = (role) => {
  if (role === 'EXPERT') {
    return [
      {
        _id: 'exp-1',
        title: 'New Consultation Request',
        message: 'Priya Sharma requested a 30-minute video consultation.',
        actionText: 'View request · Accept or reject',
        badge: 'New',
        link: '/expert/consultations',
        type: 'consultation_request',
        isRead: false,
        timeAgo: 'Just now',
        createdAt: new Date().toISOString()
      },
      {
        _id: 'exp-2',
        title: 'Incoming Call',
        message: 'A user is requesting an audio/video session.',
        actionText: 'Open incoming call screen',
        badge: '',
        link: '/expert/consultations',
        type: 'incoming_call',
        isRead: false,
        timeAgo: '10 min ago',
        createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString()
      },
      {
        _id: 'exp-3',
        title: 'Earnings Update',
        message: 'Your consultation earnings or payout status has been updated.',
        actionText: 'View earnings',
        badge: '',
        link: '/expert/earnings',
        type: 'earnings_update',
        isRead: true,
        timeAgo: '2 hours ago',
        createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString()
      },
      {
        _id: 'exp-4',
        title: 'Upcoming Session',
        message: 'You have a consultation scheduled in 15 minutes.',
        actionText: 'View schedule',
        badge: '',
        link: '/expert/schedule',
        type: 'upcoming_session',
        isRead: true,
        timeAgo: '4 hours ago',
        createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString()
      }
    ];
  }

  if (role === 'ADMIN') {
    return [
      {
        _id: 'adm-1',
        title: 'New Expert Registration',
        message: 'A new expert has submitted an application for approval.',
        actionText: 'Review application',
        badge: 'New',
        link: '/admin/experts',
        type: 'expert_registration',
        isRead: false,
        timeAgo: '5 min ago',
        createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString()
      },
      {
        _id: 'adm-2',
        title: 'Payment / Refund Alert',
        message: 'A payment, refund or payout requires attention.',
        actionText: 'Open transaction details',
        badge: '',
        link: '/admin/payments',
        type: 'payment_alert',
        isRead: false,
        timeAgo: '20 min ago',
        createdAt: new Date(Date.now() - 20 * 60 * 1000).toISOString()
      },
      {
        _id: 'adm-3',
        title: 'New Complaint or Report',
        message: 'A user has reported an issue with a consultation.',
        actionText: 'Review support case',
        badge: '',
        link: '/admin/consultations',
        type: 'complaint_report',
        isRead: false,
        timeAgo: '1 hour ago',
        createdAt: new Date(Date.now() - 3600 * 1000).toISOString()
      },
      {
        _id: 'adm-4',
        title: 'System Alert',
        message: 'Important failures or unusual activity requiring admin attention.',
        actionText: 'Open system monitoring',
        badge: '',
        link: '/admin/dashboard',
        type: 'system_alert',
        isRead: true,
        timeAgo: '5 hours ago',
        createdAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString()
      }
    ];
  }

  // USER Notifications
  return [
    {
      _id: 'usr-1',
      title: 'Booking Confirmed',
      message: 'Your consultation with Dr. Rahul has been confirmed.',
      actionText: 'Open booking details',
      badge: 'New',
      link: '/bookings',
      type: 'booking_confirmed',
      isRead: false,
      timeAgo: '2 min ago',
      createdAt: new Date(Date.now() - 2 * 60 * 1000).toISOString()
    },
    {
      _id: 'usr-2',
      title: 'Expert Ready to Connect',
      message: 'Your video consultation is ready to start.',
      actionText: 'Join consultation',
      badge: '',
      link: '/bookings',
      type: 'expert_ready',
      isRead: false,
      timeAgo: '15 min ago',
      createdAt: new Date(Date.now() - 15 * 60 * 1000).toISOString()
    },
    {
      _id: 'usr-3',
      title: 'New Chat Message',
      message: 'Your expert has sent you a message.',
      actionText: 'Open chat',
      badge: '',
      link: '/messages',
      type: 'chat_message',
      isRead: false,
      timeAgo: '45 min ago',
      createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString()
    },
    {
      _id: 'usr-4',
      title: 'Wallet Update',
      message: 'Your recharge or consultation payment status has changed.',
      actionText: 'View transactions',
      badge: '',
      link: '/wallet',
      type: 'wallet_update',
      isRead: true,
      timeAgo: '3 hours ago',
      createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString()
    },
    {
      _id: 'usr-5',
      title: 'Rate Your Consultation',
      message: 'Share your feedback about your completed session.',
      actionText: 'Write a review',
      badge: '',
      link: '/bookings',
      type: 'rate_consultation',
      isRead: true,
      timeAgo: 'Yesterday',
      createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString()
    }
  ];
};

export const getNotificationCategory = (type = '', title = '') => {
  const t = (type || '').toLowerCase();
  const text = (title || '').toLowerCase();

  if (['booking_confirmed', 'consultation_request', 'expert_ready', 'rate_consultation', 'consultation_completed', 'incoming_call', 'upcoming_session'].includes(t) ||
      text.includes('consultation') || text.includes('booking') || text.includes('call') || text.includes('session')) {
    return 'consultation';
  }

  if (['chat', 'chat_message'].includes(t) || text.includes('message') || text.includes('chat')) {
    return 'messages';
  }

  if (['wallet_topup', 'wallet_update', 'wallet_recharge', 'earnings_update', 'payout_request', 'payout_processed'].includes(t) ||
      text.includes('wallet') || text.includes('recharge') || text.includes('payout') || text.includes('earnings')) {
    return 'wallet';
  }

  if (['payment_issue', 'payment_alert', 'refund_request'].includes(t) || text.includes('payment') || text.includes('refund')) {
    return 'payment';
  }

  if (['complaint_report', 'support', 'system_alert'].includes(t) || text.includes('support') || text.includes('complaint')) {
    return 'support';
  }

  return 'general';
};

const getStorageKey = (role) => `app_notifications_${role || 'USER'}`;
const getDeletedKey = (role) => `app_notifications_deleted_${role || 'USER'}`;

export const fetchNotifications = async (role = 'USER') => {
  const token = localStorage.getItem('token');
  const storageKey = getStorageKey(role);
  const deletedKey = getDeletedKey(role);

  // Load user notification preferences from localStorage
  let userPrefs = null;
  try {
    const rawUser = localStorage.getItem('user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      userPrefs = parsed.notificationPreferences?.push;
    }
  } catch (e) {}

  const filterByPreferences = (list) => {
    if (!userPrefs || typeof userPrefs !== 'object') return list;
    return list.filter(n => {
      const cat = getNotificationCategory(n.type, n.title);
      if (cat in userPrefs && userPrefs[cat] === false) {
        return false;
      }
      return true;
    });
  };

  // Load set of deleted IDs
  let deletedIds = [];
  try {
    const rawDel = localStorage.getItem(deletedKey);
    if (rawDel) deletedIds = JSON.parse(rawDel);
  } catch (e) {}

  // Check cached storage first
  let localList = [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) localList = JSON.parse(raw);
  } catch (e) {
    console.error('Storage parse error:', e);
  }

  const isInitializedKey = `app_notifs_inited_${role || 'USER'}`;
  const hasInitialized = localStorage.getItem(isInitializedKey);

  if (!hasInitialized && (!localList || localList.length === 0)) {
    localList = getInitialNotificationsByRole(role);
    localStorage.setItem(storageKey, JSON.stringify(localList));
    localStorage.setItem(isInitializedKey, 'true');
  }

  // Filter out any locally deleted IDs and disabled preference categories
  localList = filterByPreferences(localList.filter(n => !deletedIds.includes(n._id)));

  if (token) {
    try {
      const res = await axios.get(getApiUrl('/notifications'), {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 4000
      });

      if (res.data && res.data.notifications) {
        // Filter out any deleted IDs and disabled preferences
        const filteredFromBackend = filterByPreferences(
          res.data.notifications.filter(n => !deletedIds.includes(n._id) && !n.isDeleted)
        );
        localStorage.setItem(storageKey, JSON.stringify(filteredFromBackend));
        localStorage.setItem(isInitializedKey, 'true');
        const unreadCount = filteredFromBackend.filter(n => !n.isRead).length;
        return {
          notifications: filteredFromBackend,
          unreadCount
        };
      }
    } catch (err) {
      console.warn('Backend notifications endpoint unreachable, using synced local state:', err.message);
    }
  }

  const unreadCount = localList.filter(n => !n.isRead).length;
  return {
    notifications: localList,
    unreadCount
  };
};

export const markNotificationAsRead = async (id, role = 'USER') => {
  const token = localStorage.getItem('token');
  const storageKey = getStorageKey(role);

  // Update local storage immediately for zero-delay UX
  let localList = [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) localList = JSON.parse(raw);
  } catch (e) {}

  localList = localList.map(n => n._id === id ? { ...n, isRead: true } : n);
  localStorage.setItem(storageKey, JSON.stringify(localList));

  // Trigger event for bell icons
  window.dispatchEvent(new CustomEvent('notifications-updated', {
    detail: { unreadCount: localList.filter(n => !n.isRead).length }
  }));

  if (token) {
    try {
      await axios.patch(getApiUrl(`/notifications/${id}/read`), {}, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 4000
      });
    } catch (err) {
      console.warn('Backend mark read failed, local updated:', err.message);
    }
  }

  return {
    notifications: localList,
    unreadCount: localList.filter(n => !n.isRead).length
  };
};

export const markAllNotificationsAsRead = async (role = 'USER') => {
  const token = localStorage.getItem('token');
  const storageKey = getStorageKey(role);

  let localList = [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) localList = JSON.parse(raw);
  } catch (e) {}

  localList = localList.map(n => ({ ...n, isRead: true }));
  localStorage.setItem(storageKey, JSON.stringify(localList));

  window.dispatchEvent(new CustomEvent('notifications-updated', {
    detail: { unreadCount: 0 }
  }));

  if (token) {
    try {
      await axios.patch(getApiUrl('/notifications/read-all'), {}, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 4000
      });
    } catch (err) {
      console.warn('Backend mark-all read failed, local updated:', err.message);
    }
  }

  return {
    notifications: localList,
    unreadCount: 0
  };
};

export const deleteNotificationItem = async (id, role = 'USER') => {
  const token = localStorage.getItem('token');
  const storageKey = getStorageKey(role);
  const deletedKey = getDeletedKey(role);

  // Track deleted ID permanently so refresh never brings it back
  let deletedIds = [];
  try {
    const rawDel = localStorage.getItem(deletedKey);
    if (rawDel) deletedIds = JSON.parse(rawDel);
  } catch (e) {}

  if (!deletedIds.includes(id)) {
    deletedIds.push(id);
    localStorage.setItem(deletedKey, JSON.stringify(deletedIds));
  }

  let localList = [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) localList = JSON.parse(raw);
  } catch (e) {}

  localList = localList.filter(n => n._id !== id);
  localStorage.setItem(storageKey, JSON.stringify(localList));

  window.dispatchEvent(new CustomEvent('notifications-updated', {
    detail: { unreadCount: localList.filter(n => !n.isRead).length }
  }));

  if (token) {
    try {
      await axios.delete(getApiUrl(`/notifications/${id}`), {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 4000
      });
    } catch (err) {}
  }

  return {
    notifications: localList,
    unreadCount: localList.filter(n => !n.isRead).length
  };
};

export const clearAllNotifications = async (role = 'USER') => {
  const token = localStorage.getItem('token');
  const storageKey = getStorageKey(role);
  const deletedKey = getDeletedKey(role);

  // Track all IDs as deleted permanently so local refresh doesn't resurrect them
  let localList = [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) localList = JSON.parse(raw);
  } catch (e) {}

  let deletedIds = [];
  try {
    const rawDel = localStorage.getItem(deletedKey);
    if (rawDel) deletedIds = JSON.parse(rawDel);
  } catch (e) {}

  localList.forEach(n => {
    if (n._id && !deletedIds.includes(n._id)) {
      deletedIds.push(n._id);
    }
  });

  localStorage.setItem(deletedKey, JSON.stringify(deletedIds));
  localStorage.setItem(storageKey, JSON.stringify([]));

  window.dispatchEvent(new CustomEvent('notifications-updated', {
    detail: { unreadCount: 0 }
  }));

  if (token) {
    try {
      await axios.delete(getApiUrl('/notifications/clear-all'), {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 4000
      });
    } catch (err) {
      console.warn('Backend clear all failed, local state cleared:', err.message);
    }
  }

  return {
    notifications: [],
    unreadCount: 0
  };
};

/**
 * Resolve notification target link safely across USER and EXPERT roles
 */
export const resolveNotificationTarget = (notif, role = 'USER') => {
  if (!notif) return '';
  let target = (notif.link || '').trim();

  if (!target) {
    switch (notif.type) {
      case 'booking_confirmed':
      case 'expert_ready':
      case 'rate_consultation':
      case 'upcoming_session':
      case 'consultation_request':
      case 'incoming_call':
        target = role === 'EXPERT' ? '/expert/consultations' : '/bookings';
        break;
      case 'chat_message':
        target = role === 'EXPERT' ? '/expert/messages' : '/messages';
        break;
      case 'wallet_update':
      case 'wallet_recharge':
      case 'wallet_topup':
      case 'earnings_update':
      case 'payout_request':
      case 'payout_processed':
        target = role === 'EXPERT' ? '/expert/earnings' : '/wallet';
        break;
      default:
        target = '';
    }
  }

  if (!target || target === '#') return '';

  // Allow external URLs safely
  if (/^https?:\/\//i.test(target)) {
    return target;
  }

  // Ensure leading slash for internal routes
  if (!target.startsWith('/')) {
    target = `/${target}`;
  }

  // Normalize /consultations/:id to /live/:id
  if (target.startsWith('/consultations/')) {
    const consultationId = target.replace('/consultations/', '').split('?')[0];
    target = `/live/${consultationId}?type=video`;
  }

  // Self-referential notification page links should open the notice/broadcast modal directly
  if (target === '/notifications' || target === '/expert/notifications') {
    return '';
  }

  if (role === 'EXPERT') {
    if (target === '/bookings' || target === '/booking' || target === '/consultations') target = '/expert/consultations';
    else if (target === '/dashboard') target = '/expert/dashboard';
    else if (target === '/wallet') target = '/expert/earnings';
    else if (target === '/messages') target = '/expert/messages';
    else if (target === '/profile') target = '/expert/profile';
    else if (target === '/settings') target = '/expert/settings';
    else if (target === '/support') target = '/expert/dashboard';
  } else {
    if (target === '/consultations' || target.startsWith('/expert/consultations')) target = '/bookings';
    else if (target.startsWith('/expert/dashboard')) target = '/dashboard';
    else if (target.startsWith('/expert/earnings')) target = '/wallet';
    else if (target.startsWith('/expert/messages')) target = '/messages';
    else if (target.startsWith('/expert/profile')) target = '/profile';
    else if (target.startsWith('/expert/settings')) target = '/settings';
    else if (target.startsWith('/expert/schedule')) target = '/bookings';
  }

  return target;
};

/**
 * Navigate internally via react-router or open external links in a new tab
 */
export const navigateNotificationTarget = (target, navigate) => {
  if (!target) return;
  if (/^https?:\/\//i.test(target)) {
    window.open(target, '_blank', 'noopener,noreferrer');
  } else {
    navigate(target);
  }
};
