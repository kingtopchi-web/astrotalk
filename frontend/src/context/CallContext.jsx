import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { getApiUrl } from '../utils/apiConfig';

const CallContext = createContext();
const ACTIVE_CALL_STORAGE_KEY = 'active_call_session';

const readStoredCall = () => {
  try {
    const raw = sessionStorage.getItem(ACTIVE_CALL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.consultationId ? parsed : null;
  } catch {
    return null;
  }
};

const writeStoredCall = (callState) => {
  try {
    if (callState?.consultationId) {
      sessionStorage.setItem(ACTIVE_CALL_STORAGE_KEY, JSON.stringify(callState));
    } else {
      sessionStorage.removeItem(ACTIVE_CALL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

export function CallProvider({ children }) {
  const [activeCall, setActiveCallState] = useState(readStoredCall);
  const navigate = useNavigate();
  const location = useLocation();

  const setActiveCall = useCallback((updater) => {
    setActiveCallState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      writeStoredCall(next);
      return next;
    });
  }, []);

  // Restore ongoing minimized call from backend if sessionStorage was empty on refresh
  useEffect(() => {
    if (location.pathname.startsWith('/live/')) return;
    const token = localStorage.getItem('token');
    if (!token || activeCall?.consultationId) return;

    let cancelled = false;
    axios.get(getApiUrl('/bookings/active-call'), {
      headers: { Authorization: `Bearer ${token}` }
    }).then((res) => {
      if (cancelled) return;
      const serverCall = res.data?.activeCall;
      if (serverCall?.consultationId) {
        setActiveCall({
          consultationId: serverCall.consultationId,
          type: serverCall.type || 'audio',
          isMinimized: true
        });
      }
    }).catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // If user visits /live/:id directly, register it into activeCall
  useEffect(() => {
    const match = location.pathname.match(/^\/live\/([^/?]+)/);
    if (match) {
      const consultationId = match[1];
      const type = new URLSearchParams(location.search).get('type') || 'audio';
      setActiveCall((prev) => {
        if (prev?.consultationId === consultationId) {
          // If already registered and currently on /live route, ensure full screen
          if (prev.isMinimized) {
            return { ...prev, isMinimized: false };
          }
          return prev;
        }
        return { consultationId, type, isMinimized: false };
      });
    }
  }, [location.pathname, location.search, setActiveCall]);

  const minimizeCall = () => {
    setActiveCall((prev) => (prev ? { ...prev, isMinimized: true } : null));
    if (location.pathname.startsWith('/live/') || location.pathname.startsWith('/consultations/')) {
      navigate('/');
    }
  };

  const maximizeCall = () => {
    if (!activeCall) return;
    setActiveCall((prev) => (prev ? { ...prev, isMinimized: false } : null));
    navigate(`/live/${activeCall.consultationId}?type=${activeCall.type || 'audio'}`);
  };

  const endCall = () => {
    setActiveCall(null);
  };

  return (
    <CallContext.Provider value={{ activeCall, setActiveCall, minimizeCall, maximizeCall, endCall }}>
      {children}
    </CallContext.Provider>
  );
}

export function useCall() {
  const context = useContext(CallContext);
  if (!context) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return context;
}

