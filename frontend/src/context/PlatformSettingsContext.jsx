import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { getApiUrl } from '../utils/apiConfig';
import { createSocket } from '../utils/socket';

const DEFAULT_SAFETY_TIPS = '• अपनी प्राइवेसी बनाए रखने के लिए अपना मोबाइल नंबर, नाम, पता, बैंक A/C नंबर या OTP किसी से शेयर न करें।\n• प्लेटफॉर्म के बाहर किसी से भी पैसे का लेन-देन न करें।\n• किसी भी असुरक्षित स्थान पर किसी से व्यक्तिगत रूप से न मिलें।\n• किसी के बहकावे अथवा लालच के शिकार न हों।';

const DEFAULT_HOME_STATS = {
  stat1Value: '100k+',
  stat1Label: 'Consultations',
  stat2Value: '4.9',
  stat2Label: 'Avg. Rating',
  stat3Value: 'Top 1%',
  stat3Label: 'Vetted Minds',
};

const DEFAULT_SOCIAL_LINKS = {
  instagram: '',
  facebook: '',
  twitter: '',
  linkedin: '',
  youtube: '',
};

const PlatformSettingsContext = createContext({
  platformName: 'ExpertHub',
  platformLogo: '',
  heroSlides: [],
  homeStats: DEFAULT_HOME_STATS,
  socialLinks: DEFAULT_SOCIAL_LINKS,
  supportEmail: 'support12@stitchplatform.com',
  contactPhone: '+91 98765 43210',
  address: 'Plot 42, Tech Park, Bengaluru, Karnataka, India',
  enableMarketplace: true,
  enableFreeChat: true,
  freeChatDurationMinutes: 5,
  payoutDaysInterval: 7,
  payoutEstimatedDays: 3,
  platformCommissionRate: 20,
  callSafetyTips: DEFAULT_SAFETY_TIPS,
  loading: false,
  refreshSettings: () => {}
});

const SETTINGS_CACHE_KEY = 'platform_settings_cache_v1';

const DEFAULT_SETTINGS = {
  platformName: 'ExpertHub',
  platformLogo: '',
  heroSlides: [],
  homeStats: DEFAULT_HOME_STATS,
  socialLinks: DEFAULT_SOCIAL_LINKS,
  supportEmail: 'support12@stitchplatform.com',
  contactPhone: '+91 98765 43210',
  address: 'Plot 42, Tech Park, Bengaluru, Karnataka, India',
  enableMarketplace: true,
  enableFreeChat: true,
  freeChatDurationMinutes: 5,
  payoutDaysInterval: 7,
  payoutEstimatedDays: 3,
  platformCommissionRate: 20,
  callSafetyTips: DEFAULT_SAFETY_TIPS,
  loading: false,
};

const readCachedSettings = () => {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...parsed, loading: false };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

const writeCachedSettings = (nextSettings) => {
  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(nextSettings));
  } catch {
    try {
      // If base64 slides/logo exceed localStorage quota, still cache lightweight flags & text
      const { heroSlides, platformLogo, ...compact } = nextSettings;
      localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }
};

export const PlatformSettingsProvider = ({ children }) => {
  const [settings, setSettings] = useState(readCachedSettings);

  const fetchSettings = useCallback(async () => {
    try {
      // Try /public/settings first
      const res = await axios.get(getApiUrl('/public/settings'), { timeout: 6000 });
      if (res.data && res.data.success) {
        const nextSettings = {
          platformName: res.data.platformName || 'ExpertHub',
          platformLogo: res.data.platformLogo || '',
          heroSlides: Array.isArray(res.data.heroSlides) ? res.data.heroSlides : [],
          homeStats: res.data.homeStats || DEFAULT_HOME_STATS,
          socialLinks: res.data.socialLinks || DEFAULT_SOCIAL_LINKS,
          supportEmail: res.data.supportEmail || 'support12@stitchplatform.com',
          contactPhone: res.data.contactPhone || '+91 98765 43210',
          address: res.data.address || 'Plot 42, Tech Park, Bengaluru, Karnataka, India',
          enableMarketplace: res.data.enableMarketplace !== false,
          enableFreeChat: res.data.enableFreeChat !== false,
          freeChatDurationMinutes: Number(res.data.freeChatDurationMinutes) || 5,
          payoutDaysInterval: Number(res.data.payoutDaysInterval ?? 7),
          payoutEstimatedDays: Number(res.data.payoutEstimatedDays ?? 3),
          platformCommissionRate: Number(res.data.platformCommissionRate ?? 20),
          callSafetyTips: res.data.callSafetyTips || DEFAULT_SAFETY_TIPS,
          loading: false
        };
        setSettings(nextSettings);
        writeCachedSettings(nextSettings);
        return;
      }
    } catch (e) {
      // Fallback to /public/stats
      try {
        const statsRes = await axios.get(getApiUrl('/public/stats'), { timeout: 6000 });
        if (statsRes.data) {
          setSettings(prev => {
            const nextSettings = {
              ...prev,
              platformName: statsRes.data.platformName || prev.platformName,
              platformLogo: statsRes.data.platformLogo || prev.platformLogo,
              heroSlides: Array.isArray(statsRes.data.heroSlides) ? statsRes.data.heroSlides : prev.heroSlides,
              supportEmail: statsRes.data.supportEmail || prev.supportEmail,
              contactPhone: statsRes.data.contactPhone || prev.contactPhone,
              address: statsRes.data.address || prev.address,
              enableFreeChat: statsRes.data.enableFreeChat !== false,
              freeChatDurationMinutes: Number(statsRes.data.freeChatDurationMinutes) || prev.freeChatDurationMinutes,
              payoutDaysInterval: Number(statsRes.data.payoutDaysInterval ?? prev.payoutDaysInterval),
              payoutEstimatedDays: Number(statsRes.data.payoutEstimatedDays ?? prev.payoutEstimatedDays),
              callSafetyTips: statsRes.data.callSafetyTips || prev.callSafetyTips || DEFAULT_SAFETY_TIPS,
              loading: false
            };
            writeCachedSettings(nextSettings);
            return nextSettings;
          });
          return;
        }
      } catch (err2) {
        // use fallback defaults
      }
    } finally {
      setSettings(prev => (prev.loading ? { ...prev, loading: false } : prev));
    }
  }, []);

  useEffect(() => {
    fetchSettings();

    // Auto-refresh when tab gains focus so changes made in Admin settings tab reflect instantly
    const handleFocus = () => {
      fetchSettings();
    };

    window.addEventListener('focus', handleFocus);

    const socket = createSocket();
    socket.on('platform_settings_updated', (updated) => {
      if (updated && typeof updated === 'object') {
        setSettings((prev) => ({
          ...prev,
          ...(updated.platformName !== undefined ? { platformName: updated.platformName } : {}),
          ...(updated.platformLogo !== undefined ? { platformLogo: updated.platformLogo } : {}),
        }));
      }
      fetchSettings();
    });

    return () => {
      window.removeEventListener('focus', handleFocus);
      socket.disconnect();
    };
  }, [fetchSettings]);

  return (
    <PlatformSettingsContext.Provider value={{ ...settings, refreshSettings: fetchSettings }}>
      {children}
    </PlatformSettingsContext.Provider>
  );
};

export const usePlatformSettings = () => useContext(PlatformSettingsContext);
export default PlatformSettingsContext;
