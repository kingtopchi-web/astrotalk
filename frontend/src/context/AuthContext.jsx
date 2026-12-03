import React, { createContext, useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { getApiUrl } from '../utils/apiConfig';
import { createSocket } from '../utils/socket';
import { 
  saveAvatarToDB, 
  getAvatarFromDB, 
  clearAvatarFromDB, 
  cleanupLocalStorageQuota, 
  safeSetLocalStorage 
} from '../utils/avatarStorage';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [moderationAlert, setModerationAlert] = useState(null);

  const clearModerationAlert = () => setModerationAlert(null);

  useEffect(() => {
    // 1. Immediately clean up any previous huge items causing QuotaExceededError
    cleanupLocalStorageQuota();

    const storedUser = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    
    if (storedUser && token) {
      try {
        const parsedUser = JSON.parse(storedUser);
        const cachedAvatar = localStorage.getItem('user_avatar');

        if (!parsedUser.profileImage && cachedAvatar) {
          parsedUser.profileImage = cachedAvatar;
        }

        setUser(parsedUser);

        // Also check IndexedDB for persisted high-res avatar
        getAvatarFromDB().then((dbAvatar) => {
          if (dbAvatar) {
            setUser((curr) => curr ? { ...curr, profileImage: dbAvatar } : curr);
          }
        }).catch(() => {});

        // Fetch fresh profile in background so profileImage and updates stay synced
        if (parsedUser.role === 'USER') {
          axios.get(getApiUrl('/user/profile'), {
            headers: { Authorization: `Bearer ${token}` }
          }).then((res) => {
            if (res.data) {
              const activeImage = res.data.profileImage || parsedUser.profileImage || cachedAvatar || '';
              const merged = { ...parsedUser, ...res.data, profileImage: activeImage };
              setUser(merged);
              saveUserSafely(merged);
              if (activeImage) {
                saveAvatarToDB(activeImage);
                if (activeImage.length < 40000) {
                  safeSetLocalStorage('user_avatar', activeImage);
                }
              }
            }
          }).catch(() => {});
        } else if (parsedUser.role === 'EXPERT') {
          axios.get(getApiUrl('/expert/profile'), {
            headers: { Authorization: `Bearer ${token}` }
          }).then((res) => {
            if (res.data) {
              const activeImage = res.data.profileImage || parsedUser.profileImage || cachedAvatar || '';
              const merged = { ...parsedUser, ...res.data, profileImage: activeImage };
              setUser(merged);
              saveUserSafely(merged);
              if (activeImage) {
                saveAvatarToDB(activeImage);
                if (activeImage.length < 40000) {
                  safeSetLocalStorage('user_avatar', activeImage);
                }
              }
            }
          }).catch(() => {});
        }
      } catch (err) {
        console.error('Failed to parse stored user:', err);
      }
    }
    
    setLoading(false);
  }, []);

  const saveUserSafely = (userData) => {
    if (!userData) return;
    try {
      const userToStore = { ...userData };
      // If profileImage is a large base64 data URL, avoid blowing localStorage quota
      if (userToStore.profileImage && userToStore.profileImage.startsWith('data:') && userToStore.profileImage.length > 30000) {
        saveAvatarToDB(userToStore.profileImage);
        userToStore.profileImage = ''; // IndexedDB holds the full image
      }
      safeSetLocalStorage('user', JSON.stringify(userToStore));
    } catch (e) {
      console.warn('Safe user save warning:', e);
    }
  };

  const login = (userData, token) => {
    const cachedAvatar = localStorage.getItem('user_avatar');
    const activeImage = userData.profileImage || cachedAvatar || '';
    const finalUserData = {
      ...userData,
      profileImage: activeImage
    };
    setUser(finalUserData);
    saveUserSafely(finalUserData);
    safeSetLocalStorage('token', token);
    if (activeImage) {
      saveAvatarToDB(activeImage);
      if (activeImage.length < 40000) {
        safeSetLocalStorage('user_avatar', activeImage);
      }
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem('user_avatar');
    clearAvatarFromDB();
  };

  const updateUser = (updatedUser) => {
    setUser((prev) => {
      const activeImage = updatedUser?.profileImage || prev?.profileImage || localStorage.getItem('user_avatar') || '';
      const merged = {
        ...prev,
        ...updatedUser,
        profileImage: activeImage
      };

      // 1. Save to IndexedDB (virtually unlimited quota)
      if (activeImage) {
        saveAvatarToDB(activeImage);
        if (activeImage.length < 40000) {
          safeSetLocalStorage('user_avatar', activeImage);
        }
      }

      // 2. Save user metadata safely to localStorage without oversized base64
      saveUserSafely(merged);

      return merged;
    });
  };

  // Real-time socket sync + moderation enforcement + presence lifecycle
  useEffect(() => {
    if (!user?._id) return;
    const isExpert = user.role === 'EXPERT';
    let socket = null;
    try {
      socket = createSocket();
      socket.on('connect', () => {
        socket.emit('join_user', user._id);
      });
      if (socket.connected) {
        socket.emit('join_user', user._id);
      }
      socket.on('bank_status_updated', (data) => {
        if (isExpert && data?.bankDetails) {
          updateUser({ bankDetails: data.bankDetails });
        }
      });

      socket.on('account_warning', (data) => {
        setModerationAlert({
          type: 'WARNING',
          title: data?.title || 'Official Moderation Warning',
          message: data?.message,
          reason: data?.reason,
          noticeMessage: data?.noticeMessage
        });
      });

      socket.on('account_suspended', (data) => {
        const suspensionDetails = {
          isSuspended: true,
          type: data?.type || 'TEMPORARY',
          reason: data?.reason || '',
          noticeMessage: data?.noticeMessage || '',
          suspendedAt: data?.suspendedAt || new Date().toISOString(),
          suspendedUntil: data?.suspendedUntil || null
        };
        if (isExpert) {
          updateUser({ status: 'SUSPENDED', onlineStatus: 'offline', suspensionDetails });
        } else {
          logout();
        }
        setModerationAlert({
          type: 'SUSPENDED',
          title: 'Account Temporarily Suspended',
          message: data?.message,
          reason: suspensionDetails.reason,
          noticeMessage: suspensionDetails.noticeMessage,
          suspendedUntil: suspensionDetails.suspendedUntil
        });
      });

      socket.on('account_blocked', (data) => {
        logout();
        setModerationAlert({
          type: 'BLOCKED',
          title: 'Account Permanently Blocked',
          message: data?.message,
          reason: data?.reason,
          noticeMessage: data?.noticeMessage
        });
      });

      socket.on('account_reinstated', () => {
        updateUser({
          status: 'ACTIVE',
          suspensionDetails: {
            isSuspended: false,
            type: 'NONE',
            reason: '',
            noticeMessage: ''
          }
        });
        setModerationAlert({
          type: 'REINSTATED',
          title: 'Account Restored',
          message: 'Your account has been reinstated by Administration.'
        });
      });
    } catch (err) {
      console.warn('AuthContext socket error:', err);
    }

    // Reconnect promptly when expert returns from another app / backgrounded browser
    const handleReturnToForeground = () => {
      if (document.visibilityState === 'hidden') return;
      if (socket && socket.disconnected) {
        socket.connect();
      }
    };

    // Only fire closing signal on actual tab/browser unload (NOT when minimizing/switching apps)
    const handleBrowserClose = () => {
      try {
        if (socket?.connected) {
          socket.emit('expert_closing');
        }
        const token = localStorage.getItem('token');
        if (token) {
          fetch(getApiUrl('/expert/presence/closing'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: '{}',
            keepalive: true
          }).catch(() => {});
        }
      } catch (e) {}
    };

    if (isExpert) {
      document.addEventListener('visibilitychange', handleReturnToForeground);
      window.addEventListener('focus', handleReturnToForeground);
      window.addEventListener('online', handleReturnToForeground);
      window.addEventListener('beforeunload', handleBrowserClose);
    }

    return () => {
      if (isExpert) {
        document.removeEventListener('visibilitychange', handleReturnToForeground);
        window.removeEventListener('focus', handleReturnToForeground);
        window.removeEventListener('online', handleReturnToForeground);
        window.removeEventListener('beforeunload', handleBrowserClose);
      }
      if (socket) {
        socket.off('connect');
        socket.off('bank_status_updated');
        socket.off('account_warning');
        socket.off('account_suspended');
        socket.off('account_blocked');
        socket.off('account_reinstated');
        socket.disconnect();
      }
    };
  }, [user?._id, user?.role]);

  // Global Axios 403 moderation interceptor (catches blocked/suspended requests immediately)
  useEffect(() => {
    const interceptorId = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const status = error?.response?.status;
        const data = error?.response?.data;
        if (status === 403 && data?.code) {
          if (data.code === 'ACCOUNT_BLOCKED') {
            logout();
            setModerationAlert({
              type: 'BLOCKED',
              title: 'Account Permanently Blocked',
              message: data.message || 'Your account has been permanently blocked by Administration.'
            });
          } else if (data.code === 'ACCOUNT_SUSPENDED') {
            if (user?.role === 'EXPERT') {
              updateUser({
                status: 'SUSPENDED',
                onlineStatus: 'offline',
                suspensionDetails: data.suspensionDetails || { isSuspended: true }
              });
            } else if (user?._id) {
              logout();
            }
            setModerationAlert({
              type: 'SUSPENDED',
              title: 'Account Temporarily Suspended',
              message: data.message,
              reason: data.suspensionDetails?.reason,
              noticeMessage: data.suspensionDetails?.noticeMessage,
              suspendedUntil: data.suspensionDetails?.suspendedUntil
            });
          }
        }
        return Promise.reject(error);
      }
    );

    return () => {
      axios.interceptors.response.eject(interceptorId);
    };
  }, [user?._id, user?.role]);

  const auth = {
    token: localStorage.getItem('token'),
    user: user
  };

  return (
    <AuthContext.Provider value={{ auth, token: auth.token, user, login, logout, updateUser, loading, moderationAlert, clearModerationAlert }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
