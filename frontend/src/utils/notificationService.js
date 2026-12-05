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

// Deduplicate concurrent notification fetches (e.g., Desktop + Mobile NotificationDropdown mounting together)
const inFlightNotificationFetches = new Map();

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
    const cacheKey = `${role || 'USER'}:${token.slice(-16)}`;
    try {
      let requestPromise = inFlightNotificationFetches.get(cacheKey);
      if (!requestPromise) {
        requestPromise = axios
          .get(getApiUrl('/notifications'), {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 15000
          })
          .finally(() => {
            inFlightNotificationFetches.delete(cacheKey);
          });
        inFlightNotificationFetches.set(cacheKey, requestPromise);
      }

      const res = await requestPromise;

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
      console.warn('Backend notifications fetch delayed/unreachable, using cached state:', err.message);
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
        timeout: 10000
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
  const notifType = (notif.type || '').toLowerCase();
  const actionLower = (notif.actionText || '').toLowerCase();
  const titleLower = (notif.title || '').toLowerCase();

  if (!target) {
    switch (notifType) {
      case 'booking_confirmed':
      case 'expert_ready':
      case 'rate_consultation':
      case 'upcoming_session':
      case 'consultation_request':
      case 'incoming_call':
      case 'consultation_completed':
        target = role === 'EXPERT' ? '/expert/consultations' : '/bookings';
        break;
      case 'chat_message':
        target = role === 'EXPERT' ? '/expert/messages' : '/messages';
        break;
      case 'wallet_update':
      case 'wallet_recharge':
      case 'wallet_topup':
        target = role === 'EXPERT' ? '/expert/earnings' : '/wallet';
        break;
      case 'earnings_update':
      case 'payout_request':
      case 'payout_processed':
      case 'payout_failed':
        if (titleLower.includes('seller') || actionLower.includes('confirm') || actionLower.includes('sales')) {
          target = '/marketplace/seller?tab=earnings';
        } else {
          target = role === 'EXPERT' ? '/expert/earnings' : '/marketplace/seller?tab=earnings';
        }
        break;
      case 'bank_verification_request':
      case 'bank_verified':
      case 'bank_rejected':
        target = role === 'EXPERT' ? '/expert/settings' : '/marketplace/seller?tab=earnings';
        break;
      case 'document_submitted':
      case 'document_under_review':
      case 'document_verified':
      case 'document_rejected':
      case 'document_reupload_required':
        target = '/expert/settings';
        break;
      case 'expert_approved':
      case 'expert_rejected':
      case 'expert_reapproval':
        target = '/expert/dashboard';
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

  // Split path & query string so rewrites work cleanly while preserving query params
  const [rawPath, rawSearch] = target.split('?');
  let pathname = rawPath.replace(/\/+$/, '') || '/';
  let search = rawSearch || '';

  // Normalize /consultations/:id to /live/:id
  if (pathname.startsWith('/consultations/')) {
    const consultationId = pathname.replace('/consultations/', '');
    if (consultationId && consultationId !== 'undefined') {
      return `/live/${consultationId}?type=video`;
    }
    pathname = '/bookings';
  }

  // Normalize legacy seller dashboard links to real route
  if (pathname === '/seller/dashboard' || pathname === '/sell') {
    pathname = '/marketplace/seller';
  }

  // Smart tab routing for /marketplace/seller (supports both new and existing DB notifications)
  if (pathname === '/marketplace/seller' && !search) {
    if (
      ['payout_request', 'payout_processed', 'payout_failed', 'bank_verification_request', 'bank_verified', 'bank_rejected'].includes(notifType) ||
      actionLower.includes('confirm') ||
      actionLower.includes('reason') ||
      actionLower.includes('payout') ||
      actionLower.includes('bank') ||
      actionLower.includes('balance') ||
      actionLower.includes('earnings') ||
      titleLower.includes('payout') ||
      titleLower.includes('₹1') ||
      titleLower.includes('bank')
    ) {
      search = 'tab=earnings';
    } else if (notifType === 'earnings_update' || actionLower.includes('sales') || titleLower.includes('sale')) {
      search = 'tab=sales';
    } else {
      search = 'tab=products';
    }
  }

  // Self-referential notification page links should open the notice/broadcast modal directly
  if (pathname === '/notifications' || pathname === '/expert/notifications') {
    return '';
  }

  if (role === 'EXPERT') {
    if (pathname === '/bookings' || pathname === '/booking' || pathname === '/consultations') pathname = '/expert/consultations';
    else if (pathname === '/dashboard') pathname = '/expert/dashboard';
    else if (pathname === '/wallet') pathname = '/expert/earnings';
    else if (pathname === '/messages') pathname = '/expert/messages';
    else if (pathname === '/profile') pathname = '/expert/profile';
    else if (pathname === '/settings') pathname = '/expert/settings';
    else if (pathname === '/support') pathname = '/expert/dashboard';
  } else {
    if (pathname === '/consultations' || pathname.startsWith('/expert/consultations')) pathname = '/bookings';
    else if (pathname.startsWith('/expert/dashboard')) pathname = '/dashboard';
    else if (pathname.startsWith('/expert/earnings')) pathname = '/wallet';
    else if (pathname.startsWith('/expert/messages')) pathname = '/messages';
    else if (pathname.startsWith('/expert/profile')) pathname = '/profile';
    else if (pathname.startsWith('/expert/settings')) pathname = '/settings';
    else if (pathname.startsWith('/expert/schedule')) pathname = '/bookings';
  }

  return search ? `${pathname}?${search}` : pathname;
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
