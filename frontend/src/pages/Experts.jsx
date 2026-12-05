import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import axios from 'axios';
import { Columns, Filter, Download, Search as SearchIcon, List, Video, Phone, X, MessageSquare, Heart, Wallet, CheckCircle2, AlertCircle, ArrowRight, Globe, MapPin, Bell, Calendar } from 'lucide-react';
import UserLayout from '../components/UserLayout';
import { useAuth } from '../context/AuthContext';
import { usePlatformSettings } from '../context/PlatformSettingsContext';
import { fetchFreeChatConfig, getApiUrl } from '../utils/apiConfig';
import { getCachedUserLocation, requestUserLocation } from '../utils/userLocation';
import { createSocket } from '../utils/socket';
import { isExpertServiceAvailable } from '../utils/serviceAvailability';
import FreeCallShareModal from '../components/FreeCallShareModal';
import BookAppointmentModal from '../components/BookAppointmentModal';
import { useCall } from '../context/CallContext';
import { isSelfExpert, SELF_CONSULTATION_MESSAGE, ACTIVE_CALL_BLOCK_MESSAGE } from '../utils/selfExpertCheck';

function ExpertDiscovery() {
  const { user } = useAuth();
  const { activeCall } = useCall();
  const { callSafetyTips } = usePlatformSettings();
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [experts, setExperts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const queryParams = new URLSearchParams(useLocation().search);
  const modeParam = (queryParams.get('mode') || '').toLowerCase();
  const normalizedModeParam = ['chat', 'audio', 'video'].includes(modeParam) ? modeParam : '';
  const catParam = queryParams.get('categoryId');
  const searchParam = queryParams.get('search');
  const [search, setSearch] = useState(searchParam || '');
  const [consultationMode, setConsultationMode] = useState(normalizedModeParam);
  const [selectedCategory, setSelectedCategory] = useState(catParam || '');
  const [selectedSubCategory, setSelectedSubCategory] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [userLocation, setUserLocation] = useState(getCachedUserLocation);
  
  // Admin-like toolbar state
  const [showSearch, setShowSearch] = useState(true);
  const [showFilters, setShowFilters] = useState(true);
  const [viewMode, setViewMode] = useState('grid');

  // Call Modal State
  const [showCallModal, setShowCallModal] = useState(false);
  const [showFreeCallShareModal, setShowFreeCallShareModal] = useState(false);
  const [callType, setCallType] = useState('video');
  const [callMinutes, setCallMinutes] = useState(15);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [selectedExpert, setSelectedExpert] = useState(null);
  const [savedExpertIds, setSavedExpertIds] = useState(new Set());
  const [notifiedExpertIds, setNotifiedExpertIds] = useState(new Set());
  const [walletBalance, setWalletBalance] = useState(0);
  const [loadingWallet, setLoadingWallet] = useState(false);
  const [freeChatStatus, setFreeChatStatus] = useState(null);
  const [freeDurationMinutes, setFreeDurationMinutes] = useState(5);
  const [showAppointmentModal, setShowAppointmentModal] = useState(false);
  const [appointmentExpert, setAppointmentExpert] = useState(null);
  const [appointmentInitialType, setAppointmentInitialType] = useState('call');

  const openAppointmentModal = (expert, type = 'call') => {
    setAppointmentExpert(expert);
    setAppointmentInitialType(type);
    setShowAppointmentModal(true);
  };

  useEffect(() => {
    fetchFreeChatConfig().then(cfg => {
      if (cfg) {
        setFreeChatStatus(cfg);
        if (cfg.freeChatDurationMinutes) {
          setFreeDurationMinutes(cfg.freeChatDurationMinutes);
        }
      }
    }).catch(() => {});
  }, [user]);

  // Request actual user coordinates for accurate geographic distance filtering
  useEffect(() => {
    requestUserLocation((coords) => {
      setUserLocation(coords);
    });
  }, []);

  // Real-time listener for expert status changes
  useEffect(() => {
    let socket;
    try {
      socket = createSocket();
      socket.on('expert_status_changed', (data) => {
        if (!data?.expertId) return;
        setExperts(prev => prev.map(exp => {
          if (exp._id?.toString() === data.expertId.toString()) {
            return {
              ...exp,
              ...(data.onlineStatus !== undefined ? { onlineStatus: data.onlineStatus } : {}),
              ...(data.consultationServices ? { consultationServices: data.consultationServices } : {})
            };
          }
          return exp;
        }));
      });
    } catch (e) {
      console.warn('Socket connect failed on Experts', e);
    }
    return () => {
      if (socket) socket.disconnect();
    };
  }, []);
  
  // Modern Toast and Shortfall Prompt state
  const [toast, setToast] = useState(null); // { message, type: 'success' | 'error' | 'info' }
  const [showShortfallModal, setShowShortfallModal] = useState(false);
  const [shortfallData, setShortfallData] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const navigate = useNavigate();

  // Load saved experts for currently logged-in user
  useEffect(() => {
    const fetchSaved = async () => {
      const token = localStorage.getItem('token');
      if (!token) return;

      let userRole = user?.role;
      if (!userRole) {
        try {
          const u = JSON.parse(localStorage.getItem('user'));
          userRole = u?.role;
        } catch (e) {}
      }
      if (userRole && userRole !== 'USER' && userRole !== 'EXPERT') return;

      try {
        const res = await axios.get(getApiUrl('/user/saved-experts'), {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (Array.isArray(res.data)) {
          setSavedExpertIds(new Set(res.data.map(exp => (typeof exp === 'object' ? exp._id : exp))));
        }
      } catch (err) {
        console.error('Failed to load saved experts:', err);
      }
    };
    fetchSaved();
  }, [user]);

  const handleToggleSave = async (expertId, e) => {
    e.stopPropagation();
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    let userRole = user?.role;
    if (!userRole) {
      try {
        const u = JSON.parse(localStorage.getItem('user'));
        userRole = u?.role;
      } catch (e) {}
    }
    if (userRole && userRole !== 'USER' && userRole !== 'EXPERT') return;

    const isCurrentlySaved = savedExpertIds.has(expertId);
    setSavedExpertIds(prev => {
      const next = new Set(prev);
      if (isCurrentlySaved) next.delete(expertId);
      else next.add(expertId);
      return next;
    });

    try {
      const res = await axios.post(
        getApiUrl(`/user/saved-experts/${expertId}`),
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data?.savedExperts) {
        setSavedExpertIds(new Set(res.data.savedExperts.map(id => id.toString())));
      }
    } catch (err) {
      console.error('Save expert error:', err);
      // Revert state on error
      setSavedExpertIds(prev => {
        const reverted = new Set(prev);
        if (isCurrentlySaved) reverted.add(expertId);
        else reverted.delete(expertId);
        return reverted;
      });
    }
  };

  const fetchUserWallet = async () => {
    const token = localStorage.getItem('token');
    if (!token) return 0;
    try {
      setLoadingWallet(true);
      const res = await axios.get(getApiUrl('/wallet'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      const bal = Number(res.data?.balance || 0);
      setWalletBalance(bal);
      return bal;
    } catch (err) {
      console.error('Wallet fetch error:', err);
      return 0;
    } finally {
      setLoadingWallet(false);
    }
  };

  const isFreeChatEnabled = freeChatStatus ? freeChatStatus.enableFreeChat !== false : true;
  const isExpertFreeEligible = (expertId) => {
    if (!user || (user.role !== 'USER' && user.role !== 'EXPERT') || !expertId) return false;
    if (isSelfExpert(user, expertId)) return false;
    if (!isFreeChatEnabled) return false;
    const usedList = freeChatStatus?.usedExpertIds || [];
    const hasUsedToday = Boolean(freeChatStatus?.hasUsedToday);
    if (hasUsedToday) return false;
    if (usedList.includes(expertId)) return false;
    return true;
  };

  const isSelectedExpertFree = Boolean(
    callType === 'audio' && selectedExpert && isExpertFreeEligible(selectedExpert._id)
  );
  const isSelectedExpertClaimed = Boolean(
    selectedExpert && (freeChatStatus?.usedExpertIds || []).includes(selectedExpert._id)
  );
  const isDailyLimitReached = Boolean(freeChatStatus?.hasUsedToday);

  const handleNotifyExpert = async (expertId, expertName, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const token = localStorage.getItem('token');
    if (!token) {
      showToast("Please login first to notify this expert", "info");
      navigate('/login');
      return;
    }
    try {
      setNotifiedExpertIds(prev => new Set([...prev, expertId]));
      await axios.post(getApiUrl(`/public/experts/${expertId}/notify-connect`), {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      showToast(`सूचना भेज दी गई! ${expertName || 'एक्सपर्ट'} को कनेक्ट रिक्वेस्ट भेज दी गई है।`, 'success');
    } catch (err) {
      console.error('Failed to notify expert', err);
      showToast('अनुरोध भेज दिया गया है।', 'success');
    }
  };

  const openCallModal = async (expert, type) => {
    const token = localStorage.getItem('token');
    if (!token) {
      showToast("Please login first", 'info');
      navigate('/login');
      return;
    }

    if (activeCall?.consultationId) {
      showToast(ACTIVE_CALL_BLOCK_MESSAGE, 'info');
      return;
    }

    if (isSelfExpert(user, expert)) {
      showToast(SELF_CONSULTATION_MESSAGE, 'info');
      return;
    }

    if (expert.onlineStatus !== 'online') {
      showToast(`${expert.name || 'Expert'} is currently offline. Please send a connect notification.`, 'info');
      return;
    }

    if (!isExpertServiceAvailable(expert, type)) {
      showToast('Not Available Now', 'info');
      return;
    }

    setSelectedExpert(expert);
    setCallType(type);
    
    const curBal = await fetchUserWallet();
    const rate = type === 'video' 
      ? Math.max(20, expert.rates?.video || expert.pricePerMinute || 20)
      : type === 'audio' 
      ? Math.max(10, expert.rates?.audio || expert.pricePerMinute || 10)
      : Math.max(5, expert.rates?.chat || expert.pricePerMinute || 5);

    // If audio and user has free consultation eligibility for this expert today, allow starting without balance!
    const isFreeCallEligible = type === 'audio' && isExpertFreeEligible(expert._id);

    // Require at least 1 minute rate to start (only for paid sessions)
    if (!isFreeCallEligible && curBal < rate) {
      setShortfallData({
        currentBalance: curBal,
        neededAmount: rate,
        shortfall: Math.ceil(rate - curBal)
      });
      setShowShortfallModal(true);
      return;
    }

    setShowCallModal(true);
  };

  const getPerMinuteRate = () => {
    if (!selectedExpert) return 20;
    if (callType === 'video') return Math.max(20, selectedExpert.rates?.video || selectedExpert.pricePerMinute || 20);
    if (callType === 'audio') return Math.max(10, selectedExpert.rates?.audio || selectedExpert.pricePerMinute || 10);
    if (callType === 'chat') return Math.max(5, selectedExpert.rates?.chat || selectedExpert.pricePerMinute || 5);
    return 20;
  };

  const executeSessionBookingAndPayment = async () => {
    try {
      setProcessingPayment(true);
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };

      const isFreeCall = callType === 'audio' && isExpertFreeEligible(selectedExpert._id);

      // 1. Create booking (Free if eligible, or Pay-As-You-Go with NO upfront deduction)
      const bookingRes = await axios.post(
        getApiUrl('/bookings'),
        {
          expertId: selectedExpert._id,
          date: new Date().toISOString(),
          type: callType === 'audio' ? 'Audio' : callType === 'chat' ? 'Chat' : 'Video',
          duration: 60,
          isInstant: true,
          isFree: isFreeCall
        },
        { headers }
      );

      if (isFreeCall) {
        setFreeChatStatus(prev => ({
          ...(prev || {}),
          usedExpertIds: [...(prev?.usedExpertIds || []), selectedExpert._id],
          hasUsedToday: true,
          hasUsedFreeChat: true
        }));
      }

      const consultationId = bookingRes.data._id;

      showToast(isFreeCall ? '🎁 Free Audio Call Connected! Connecting your session...' : 'Connecting session... Billed per-second from wallet.', 'success');
      setShowCallModal(false);
      setShowShortfallModal(false);

      // Instant redirect
      if (callType === 'chat') {
        axios.post(
          getApiUrl('/messages/conversations'),
          { expertId: selectedExpert._id },
          { headers }
        ).catch(() => {});
        navigate('/messages');
      } else {
        navigate(`/live/${consultationId}?type=${callType}`);
      }
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || err.message || 'Connection failed', 'error');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleInitiateSessionClick = () => {
    if (!acceptedTerms) {
      alert('कृपया सत्र शुरू करने से पहले नियम व सुरक्षा दिशानिर्देश स्वीकार करें (Please accept safety guidelines & terms to proceed).');
      return;
    }
    const isFreeCall = callType === 'audio' && isExpertFreeEligible(selectedExpert?._id);
    if (isFreeCall) {
      setShowFreeCallShareModal(true);
    } else {
      executeSessionBookingAndPayment();
    }
  };

  const handleConfirmShortfallTopup = async () => {
    if (!shortfallData) return;
    try {
      setProcessingPayment(true);
      await handleTopupShortfall(shortfallData.shortfall);
      setShowShortfallModal(false);
      await executeSessionBookingAndPayment();
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Wallet recharge was cancelled.', 'error');
      setProcessingPayment(false);
    }
  };

  useEffect(() => {
    setConsultationMode(normalizedModeParam);
    setPage(1);
  }, [normalizedModeParam]);

  useEffect(() => {
    if (catParam) {
      setSelectedCategory(catParam);
    }
  }, [catParam]);

  useEffect(() => {
    axios.get(getApiUrl('/public/categories')).then(res => setCategories(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedCategory) {
      axios.get(getApiUrl(`/public/categories/${selectedCategory}/subcategories`))
        .then(res => setSubCategories(res.data))
        .catch(() => setSubCategories([]));
    } else {
      setSubCategories([]);
      setSelectedSubCategory('');
    }
  }, [selectedCategory]);

  const fetchExperts = async (overrideSearch = null) => {
    setLoading(true);
    setError('');
    try {
      const activeSearch = overrideSearch !== null 
        ? overrideSearch 
        : (searchParam !== null && searchParam !== undefined ? searchParam : search);

      const params = { page, limit: 12 };
      if (selectedCategory) params.categoryId = selectedCategory;
      if (selectedSubCategory) params.subCategoryId = selectedSubCategory;
      if (activeSearch && activeSearch.trim()) params.search = activeSearch.trim();
      if (userLocation?.lat && userLocation?.lng) {
        params.latitude = userLocation.lat;
        params.longitude = userLocation.lng;
      }

      const res = await axios.get(getApiUrl('/public/experts'), {
        params
      });
      const data = res.data?.data || res.data?.experts || [];
      setExperts(data);
      setTotalPages(res.data.totalPages || 1);
      setTotal(res.data.total ?? data.length);
    } catch (err) {
      setError('Unable to load experts. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (searchParam !== null && searchParam !== undefined) {
      setSearch(searchParam);
      setPage(1);
    }
  }, [searchParam]);

  useEffect(() => { 
    fetchExperts(searchParam); 
  }, [page, selectedCategory, selectedSubCategory, searchParam, userLocation]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    navigate(`/experts?search=${encodeURIComponent(search.trim())}`);
  };

  const exportToCSV = () => {
    if (!experts.length) return;
    const csvContent = "data:text/csv;charset=utf-8," + 
      "Name,Category,Specialty,Experience,Rate\n" +
      experts.map(e => `"${e.name || ''}","${e.categoryId?.name || ''}","${e.specialty || e.specialization || ''}","${e.experience || ''}","${e.rates?.chat || e.pricePerMinute || 0}"`).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "experts.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const pageMeta =
    consultationMode === 'chat'
      ? { title: 'Chat with an Expert', subtitle: 'Start an instant 1-on-1 chat session with verified professionals.' }
      : consultationMode === 'audio'
      ? { title: 'Voice Call with an Expert', subtitle: 'Connect directly via audio call with verified professionals.' }
      : consultationMode === 'video'
      ? { title: 'Video Call with an Expert', subtitle: 'Start a live face-to-face video consultation with verified professionals.' }
      : { title: 'Find an Expert', subtitle: 'Browse verified professionals ready to help you.' };

  return (
    <UserLayout title={pageMeta.title} subtitle={pageMeta.subtitle}>
      <div className="bg-surface border border-border-color rounded-xl p-3.5 sm:p-4 mb-4 shadow-sm">
        {/* Dynamic Toolbar */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
              <div className="flex items-center gap-2 flex-wrap flex-1">
                {showSearch && (
                  <form onSubmit={handleSearch} className="relative">
                    <input 
                      type="text" 
                      placeholder="Search name, specialty..." 
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-8 pr-3 py-1.5 border border-border-color rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-orange-400 w-48"
                    />
                    <SearchIcon size={14} className="absolute left-2.5 top-2.5 text-on-surface/50" />
                  </form>
                )}
                
                {showFilters && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      value={selectedCategory}
                      onChange={e => { setSelectedCategory(e.target.value); setSelectedSubCategory(''); setPage(1); }}
                      className="py-1.5 px-3 border border-border-color rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-orange-400 bg-surface"
                    >
                      <option value="">All Categories</option>
                      {categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                    </select>

                    {selectedCategory && (
                      <select
                        value={selectedSubCategory}
                        onChange={e => { setSelectedSubCategory(e.target.value); setPage(1); }}
                        className="py-1.5 px-3 border border-border-color rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-orange-400 bg-surface"
                      >
                        <option value="">All Sub-categories</option>
                        {subCategories.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
                      </select>
                    )}

                    <select
                      value={consultationMode}
                      onChange={(e) => {
                        const nextMode = e.target.value;
                        setConsultationMode(nextMode);
                        setPage(1);
                        const nextParams = new URLSearchParams(window.location.search);
                        if (nextMode) nextParams.set('mode', nextMode);
                        else nextParams.delete('mode');
                        const qs = nextParams.toString();
                        navigate(qs ? `/experts?${qs}` : '/experts', { replace: true });
                      }}
                      className="py-1.5 px-3 border border-border-color rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-orange-400 bg-surface font-medium"
                    >
                      <option value="">All Consultation Modes</option>
                      <option value="chat">Chat Only</option>
                      <option value="audio">Voice Call Only</option>
                      <option value="video">Video Call Only</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')} className="w-9 h-9 flex items-center justify-center bg-surface border border-border-color rounded-lg text-on-surface/80 hover:bg-surface-light transition" title="Toggle View">
                  {viewMode === 'grid' ? <List size={16} /> : <Columns size={16} />}
                </button>
                <button onClick={() => setShowFilters(!showFilters)} className={`w-9 h-9 flex items-center justify-center border border-border-color rounded-lg transition ${showFilters ? 'bg-primary/10 text-primary border-primary/20' : 'bg-surface text-on-surface/80 hover:bg-surface-light'}`} title="Filter">
                  <Filter size={16} />
                </button>
                <button onClick={exportToCSV} className="w-9 h-9 flex items-center justify-center bg-surface border border-border-color rounded-lg text-on-surface/80 hover:bg-surface-light transition" title="Download CSV">
                  <Download size={16} />
                </button>
                <button onClick={() => setShowSearch(!showSearch)} className={`w-9 h-9 flex items-center justify-center border border-border-color rounded-lg transition ${showSearch ? 'bg-primary/10 text-primary border-primary/20' : 'bg-surface text-on-surface/80 hover:bg-surface-light'}`} title="Search">
                  <SearchIcon size={16} />
                </button>
              </div>
            </div>
      </div>

      {/* Expert Grid */}
      <div>
        {error ? (
            <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm">{error}</div>
          ) : loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="bg-surface rounded-2xl shadow-sm p-4 animate-pulse border border-border-color">
                  <div className="flex gap-3 mb-3">
                    <div className="w-14 h-14 rounded-2xl bg-surface-light"></div>
                    <div className="flex-1 space-y-2 pt-1">
                      <div className="h-4 bg-surface-light rounded w-3/4"></div>
                      <div className="h-3 bg-surface-light rounded w-1/2"></div>
                    </div>
                  </div>
                  <div className="h-3 bg-surface-light rounded w-full mb-2"></div>
                  <div className="h-8 bg-surface-light rounded-xl mt-3"></div>
                </div>
              ))}
            </div>
          ) : experts.length === 0 ? (
            <div className="text-center py-12 sm:py-16">
              <div className="text-4xl mb-3">🔍</div>
              <h3 className="text-lg font-bold text-on-surface mb-1.5">No experts found</h3>
              <p className="text-on-surface/60 text-sm">No experts matching your filters. Try adjusting your search.</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-on-surface/60 mb-4">{total} expert(s) found</p>
              <div className={viewMode === 'grid' ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" : "flex flex-col gap-4"}>
                {experts.map((expert) => (
                  <div
                    key={expert._id}
                    onClick={() => navigate(`/expert/${expert._id}`)}
                    className={`bg-surface rounded-lg shadow-xs border border-border-color hover:border-primary/40 hover:shadow-md transition-all relative group cursor-pointer ${
                      viewMode === 'list'
                        ? 'flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4'
                        : 'flex flex-col justify-between h-full p-4'
                    }`}
                  >
                    {/* Heart Save / Bookmark Button (Grid View only - placed at top right) */}
                    {viewMode === 'grid' && (
                      <button
                        type="button"
                        onClick={(e) => handleToggleSave(expert._id, e)}
                        aria-label={savedExpertIds.has(expert._id) ? "Remove from saved" : "Save expert"}
                        title={savedExpertIds.has(expert._id) ? "Remove from saved" : "Save expert"}
                        className={`absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 z-10 cursor-pointer ${
                          savedExpertIds.has(expert._id)
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-500 border border-rose-200 dark:border-rose-800'
                            : 'text-slate-400 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50/80 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <Heart
                          size={17}
                          strokeWidth={2}
                          className={`transition-transform duration-200 hover:scale-115 active:scale-90 ${
                            savedExpertIds.has(expert._id) ? 'fill-rose-500 text-rose-500' : ''
                          }`}
                        />
                      </button>
                    )}

                    {/* Top Info Section: Avatar + Identity */}
                    <div className={`flex items-start gap-3 ${viewMode === 'grid' ? '' : 'min-w-[220px]'}`}>
                      <div className="relative shrink-0">
                        <img
                          src={expert.profileImage || `https://ui-avatars.com/api/?name=${encodeURIComponent(expert.name)}&background=F97316&color=fff`}
                          alt={expert.name}
                          className="w-13 h-13 sm:w-14 sm:h-14 rounded-lg object-cover border border-border-color/80 shadow-2xs"
                        />
                        <div
                          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-surface ${
                            expert.onlineStatus === 'online' ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                          title={expert.onlineStatus === 'online' ? 'Online' : 'Offline'}
                        />
                      </div>
                      <div className="min-w-0 flex-1 pr-7">
                        <h3 className="font-bold text-on-surface text-sm sm:text-base truncate group-hover:text-primary transition-colors leading-snug">
                          {expert.name}
                        </h3>
                        <p className="text-xs text-on-surface/60 truncate mt-0.5 font-medium">
                          {expert.categoryId?.name || expert.specialty || 'Consultant'}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                          {expert.subCategoryId && (
                            <span className="inline-block text-[10px] bg-primary/10 text-primary font-semibold px-2 py-0.5 rounded">
                              {expert.subCategoryId.name}
                            </span>
                          )}
                          {expert.experience && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 font-medium px-2 py-0.5 rounded">
                              <span>📅 {expert.experience} exp</span>
                            </span>
                          )}
                          {typeof expert.distanceKm === 'number' && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 font-semibold px-2 py-0.5 rounded" title={`Distance: ${expert.distanceKm} km`}>
                              <MapPin size={9} className="text-emerald-600 shrink-0" />
                              <span>{Math.round(expert.distanceKm)} km</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Middle Section: Languages & Specialization */}
                    <div className={`mt-2.5 space-y-1.5 flex-1 ${viewMode === 'list' ? 'hidden sm:block px-4' : ''}`}>
                      {expert.languages && expert.languages.length > 0 && (
                        <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                          <Globe size={11} className="text-amber-500 shrink-0" />
                          <span className="truncate">
                            Languages: {expert.languages.join(', ')}
                          </span>
                        </div>
                      )}
                      {expert.specialization && (
                        <p className="text-xs text-on-surface/75 line-clamp-2 leading-relaxed min-h-[34px]">
                          {expert.specialization}
                        </p>
                      )}
                    </div>

                    {/* Bottom / Right Section: Rating, Price & Action Buttons */}
                    <div className={`mt-auto ${viewMode === 'list' ? 'pt-0 border-t-0 w-full sm:w-auto shrink-0 sm:min-w-[190px]' : 'pt-3 border-t border-border-color/80 w-full'} flex flex-col gap-2`}>
                      {/* Rating & Rate Header */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1">
                          {expert.rating > 0 ? (
                            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                              <span className="text-amber-500">★</span>
                              <span>{Number(expert.rating).toFixed(1)}</span>
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                              New
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <span className="text-sm font-extrabold text-on-surface tracking-tight">
                              ₹{consultationMode === 'video'
                                ? Math.max(20, expert.rates?.video || expert.pricePerMinute || 20)
                                : consultationMode === 'audio'
                                ? Math.max(10, expert.rates?.audio || expert.pricePerMinute || 10)
                                : Math.max(5, expert.rates?.chat || expert.pricePerMinute || 5)}
                            </span>
                            <span className="text-[11px] text-on-surface/50 font-medium">/min</span>
                          </div>

                          {/* Heart Save Button (List View only - aligned right beside price) */}
                          {viewMode === 'list' && (
                            <button
                              type="button"
                              onClick={(e) => handleToggleSave(expert._id, e)}
                              aria-label={savedExpertIds.has(expert._id) ? "Remove from saved" : "Save expert"}
                              title={savedExpertIds.has(expert._id) ? "Remove from saved" : "Save expert"}
                              className={`w-7.5 h-7.5 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shrink-0 ${
                                savedExpertIds.has(expert._id)
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-500 border border-rose-200 dark:border-rose-800'
                                  : 'text-slate-400 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50/80 dark:hover:bg-slate-800/80'
                              }`}
                            >
                              <Heart
                                size={17}
                                strokeWidth={2}
                                className={`transition-transform duration-200 hover:scale-115 active:scale-90 ${
                                  savedExpertIds.has(expert._id) ? 'fill-rose-500 text-rose-500' : ''
                                }`}
                              />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      {expert.onlineStatus === 'online' ? (
                        consultationMode ? (
                          isExpertServiceAvailable(expert, consultationMode) ? (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); openCallModal(expert, consultationMode); }}
                              className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 touch-manipulation shadow-sm ${
                                consultationMode === 'chat'
                                  ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                  : consultationMode === 'audio'
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'bg-amber-500 hover:bg-amber-600 text-white'
                              }`}
                            >
                              {consultationMode === 'chat' && <MessageSquare size={15} className="shrink-0" />}
                              {consultationMode === 'audio' && <Phone size={15} className="shrink-0" />}
                              {consultationMode === 'video' && <Video size={15} className="shrink-0" />}
                              <span>
                                {consultationMode === 'chat'
                                  ? 'Chat Now'
                                  : consultationMode === 'audio'
                                  ? 'Voice Call Now'
                                  : 'Video Call Now'}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              onClick={(e) => e.stopPropagation()}
                              title={`${consultationMode === 'chat' ? 'Chat' : consultationMode === 'audio' ? 'Voice Call' : 'Video Call'} - Not Available Now`}
                              className="w-full py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-not-allowed opacity-80 select-none"
                            >
                              <span className="flex items-center gap-1 line-through">
                                {consultationMode === 'chat' && <MessageSquare size={13} />}
                                {consultationMode === 'audio' && <Phone size={13} />}
                                {consultationMode === 'video' && <Video size={13} />}
                                <span>{consultationMode === 'chat' ? 'Chat' : consultationMode === 'audio' ? 'Voice Call' : 'Video Call'}</span>
                              </span>
                              <span className="text-[11px] font-semibold text-rose-500 dark:text-rose-400 whitespace-nowrap">
                                • Not Available Now
                              </span>
                            </button>
                          )
                        ) : (
                          <div className="grid grid-cols-3 gap-2 w-full">
                            {isExpertServiceAvailable(expert, 'chat') ? (
                              <button 
                                type="button"
                                onClick={(e) => { e.stopPropagation(); openCallModal(expert, 'chat'); }}
                                className="bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/50 text-xs font-bold py-2 px-2 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 touch-manipulation shadow-2xs"
                              >
                                <MessageSquare size={12} className="shrink-0" />
                                <span>Chat</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                onClick={(e) => e.stopPropagation()}
                                title="Chat - Not Available Now"
                                className="bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 text-[10px] font-bold py-1.5 px-1 rounded-xl flex flex-col items-center justify-center leading-tight cursor-not-allowed opacity-75 select-none"
                              >
                                <span className="flex items-center gap-0.5 line-through"><MessageSquare size={9} /> Chat</span>
                                <span className="text-[7.5px] font-semibold text-rose-500 dark:text-rose-400 whitespace-nowrap">Not Available Now</span>
                              </button>
                            )}

                            {isExpertServiceAvailable(expert, 'audio') ? (
                              <button 
                                type="button"
                                onClick={(e) => { e.stopPropagation(); openCallModal(expert, 'audio'); }}
                                className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50 text-xs font-bold py-2 px-2 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 touch-manipulation shadow-2xs"
                              >
                                <Phone size={12} className="shrink-0" />
                                <span>Call</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                onClick={(e) => e.stopPropagation()}
                                title="Audio Call - Not Available Now"
                                className="bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 text-[10px] font-bold py-1.5 px-1 rounded-xl flex flex-col items-center justify-center leading-tight cursor-not-allowed opacity-75 select-none"
                              >
                                <span className="flex items-center gap-0.5 line-through"><Phone size={9} /> Call</span>
                                <span className="text-[7.5px] font-semibold text-rose-500 dark:text-rose-400 whitespace-nowrap">Not Available Now</span>
                              </button>
                            )}

                            {isExpertServiceAvailable(expert, 'video') ? (
                              <button 
                                type="button"
                                onClick={(e) => { e.stopPropagation(); openCallModal(expert, 'video'); }}
                                className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold py-2 px-2 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 touch-manipulation shadow-2xs"
                              >
                                <Video size={12} className="shrink-0" />
                                <span>Video</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                onClick={(e) => e.stopPropagation()}
                                title="Video Call - Not Available Now"
                                className="bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 text-[10px] font-bold py-1.5 px-1 rounded-xl flex flex-col items-center justify-center leading-tight cursor-not-allowed opacity-75 select-none"
                              >
                                <span className="flex items-center gap-0.5 line-through"><Video size={9} /> Video</span>
                                <span className="text-[7.5px] font-semibold text-rose-500 dark:text-rose-400 whitespace-nowrap">Not Available Now</span>
                              </button>
                            )}
                          </div>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openAppointmentModal(expert, consultationMode === 'video' ? 'video' : consultationMode === 'chat' ? 'chat' : 'call');
                          }}
                          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl font-bold text-xs bg-amber-500 hover:bg-amber-600 text-white transition-all cursor-pointer active:scale-95 touch-manipulation shadow-sm text-center overflow-hidden"
                          title="एक्सपर्ट अभी ऑफलाइन है। अपॉइंटमेंट बुक करें।"
                        >
                          <Calendar size={14} className="shrink-0" />
                          <span className="leading-tight">
                            Book Appointment
                            <span className="block text-[9.5px] font-semibold opacity-95">अपॉइंटमेंट बुक करें</span>
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex justify-center gap-3 mt-8">
                  <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                    className="px-4 py-2 text-sm border border-slate-300 rounded-xl disabled:opacity-40 hover:bg-surface-light transition">
                    ← Previous
                  </button>
                  <span className="px-4 py-2 text-sm text-on-surface/60">Page {page} of {totalPages}</span>
                  <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
                    className="px-4 py-2 text-sm border border-slate-300 rounded-xl disabled:opacity-40 hover:bg-surface-light transition">
                    Next →
                  </button>
                </div>
              )}
            </>
          )}
      </div>

      {/* Call Modal */}
      {showCallModal && selectedExpert && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
          <div className="bg-surface rounded-2xl shadow-xl w-full max-w-sm sm:max-w-md overflow-hidden border border-border-color">
            <div className="p-3 sm:p-4 border-b border-border-color flex items-center justify-between">
              <h3 className="font-bold text-base sm:text-lg text-on-surface flex items-center gap-2">
                {callType === 'video' ? <Video size={18} className="text-primary"/> : callType === 'audio' ? <Phone size={18} className="text-emerald-500"/> : <MessageSquare size={18} className="text-blue-500" />}
                Instant {callType === 'video' ? 'Video Call' : callType === 'audio' ? 'Voice Call' : 'Chat'} with {selectedExpert.name}
              </h3>
              <button onClick={() => setShowCallModal(false)} className="text-on-surface/50 hover:text-on-surface/80 p-1">
                <X size={20} />
              </button>
            </div>
            <div className="p-3.5 sm:p-5 space-y-2.5 sm:space-y-3">
              {/* Compact Consultation Rate & Wallet Summary */}
              {isSelectedExpertFree ? (
                <div className="bg-gradient-to-r from-amber-500/15 to-orange-500/15 rounded-xl p-3 border border-amber-300 dark:border-amber-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500 text-white font-bold inline-block mb-0.5">
                      🎁 1-Time Free Consultation
                    </span>
                    <p className="text-lg font-black text-amber-600 dark:text-amber-400">₹0 <span className="text-xs font-medium text-on-surface/70">/ Free Call</span></p>
                    <p className="text-[10px] sm:text-xs text-on-surface/70 mt-0.5">Admin limit: {freeDurationMinutes} min{freeDurationMinutes === 1 ? '' : 's'} • Zero wallet deduction</p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] sm:text-xs px-2 sm:px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 font-bold border border-emerald-500/20">
                      100% Free
                    </span>
                  </div>
                </div>
              ) : (
                <div className="bg-surface-light border border-border-color rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-on-surface/60 uppercase tracking-wider font-semibold">Consultation Rate</p>
                      <p className="text-base font-black text-primary">₹{getPerMinuteRate()}<span className="text-xs font-normal text-on-surface/60"> / min</span></p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-on-surface/60 font-medium">Wallet Balance</p>
                      <p className="text-xs font-bold text-on-surface">₹{walletBalance.toFixed(2)}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-border-color/60 text-on-surface/60">
                    <span className="text-emerald-600 font-semibold flex items-center gap-1">
                      ⚡ Per-Second Billing (पहले कोई एडवांस नहीं कटेगा)
                    </span>
                    {(() => {
                      const rate = getPerMinuteRate();
                      const totalSecs = rate > 0 ? Math.floor((walletBalance / rate) * 60) : 0;
                      const m = Math.floor(totalSecs / 60);
                      const s = totalSecs % 60;
                      const formattedTime = m > 0 ? (s > 0 ? `~${m}m ${s}s` : `~${m}m`) : `~${s}s`;
                      return <span className="font-bold text-on-surface">{formattedTime} talk time</span>;
                    })()}
                  </div>
                  {callType === 'audio' && isSelectedExpertClaimed && (
                    <p className="text-[10px] text-on-surface/60 pt-0.5">
                      ℹ️ You have used your 1-time free consultation with {selectedExpert?.name}. Regular per-minute rates apply.
                    </p>
                  )}
                </div>
              )}

              {/* Safety & Privacy Guidelines (Editable by Admin) */}
              <div className="bg-blue-50/70 dark:bg-slate-800/80 border border-blue-200/80 dark:border-slate-700 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-blue-700 dark:text-blue-300 font-bold text-xs">
                  <span>🛡️</span>
                  <span>सुरक्षा एवं गोपनीयता दिशानिर्देश (Safety Guidelines)</span>
                </div>
                <div className="text-[11px] sm:text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line bg-white/70 dark:bg-slate-900/60 p-2.5 rounded-lg border border-blue-100 dark:border-slate-700/80">
                  {callSafetyTips || '• अपनी प्राइवेसी बनाए रखने के लिए अपना मोबाइल नंबर, नाम, पता, बैंक A/C नंबर या OTP किसी से शेयर न करें।\n• प्लेटफॉर्म के बाहर किसी से भी पैसे का लेन-देन न करें।\n• किसी भी असुरक्षित स्थान पर किसी से व्यक्तिगत रूप से न मिलें।\n• किसी के बहकावे अथवा लालच के शिकार न हों।'}
                </div>
              </div>

              {/* Accept Terms & Conditions Checkbox */}
              <label className="flex items-start gap-2.5 p-2 rounded-xl bg-surface-light border border-border-color cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-primary cursor-pointer accent-amber-500 shrink-0"
                />
                <span className="text-[11px] sm:text-xs text-on-surface/70 leading-tight">
                  मैं <strong className="text-on-surface">नियम व सुरक्षा दिशानिर्देश</strong> स्वीकार करता/करती हूँ (I accept Terms & Safety Guidelines)
                </span>
              </label>
              
              <button 
                onClick={handleInitiateSessionClick}
                disabled={processingPayment || !acceptedTerms}
                className="w-full bg-primary text-background font-bold py-2.5 sm:py-3 rounded-xl hover:bg-primary-light transition-colors disabled:opacity-50 shadow-sm flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
              >
                {processingPayment ? (
                  'Connecting...'
                ) : isSelectedExpertFree ? (
                  <>
                    <Phone size={16} />
                    <span>Start Free Call ({freeDurationMinutes}m) / मुफ़्त कॉल शुरू करें (₹0)</span>
                  </>
                ) : (
                  <>
                    {callType === 'chat' ? <MessageSquare size={16} /> : <Phone size={16} />}
                    <span>Start {callType === 'chat' ? 'Chat' : 'Call'} Now / अभी शुरू करें</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shortfall Modal */}
      {showShortfallModal && shortfallData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-surface border border-border-color rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button 
              onClick={() => setShowShortfallModal(false)}
              className="absolute top-4 right-4 text-on-surface/50 hover:text-on-surface p-1 rounded-lg"
            >
              ✕
            </button>
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mb-4">
              <Wallet size={28} />
            </div>
            <h3 className="text-xl font-bold text-on-surface mb-1">Insufficient Wallet Balance</h3>
            <p className="text-xs text-amber-600 font-semibold mb-3">अपर्याप्त बैलेंस</p>
            <p className="text-sm text-on-surface/70 mb-4">
              इस विशेषज्ञ से बात शुरू करने के लिए आपके वॉलेट में कम से कम 1 मिनट का बैलेंस (<span className="font-bold text-on-surface">₹{shortfallData.neededAmount}</span>) होना आवश्यक है।
            </p>
            <div className="bg-surface-light rounded-xl p-3.5 border border-border-color mb-5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-on-surface/60">वर्तमान वॉलेट बैलेंस:</span>
                <span className="font-bold text-on-surface">₹{shortfallData.currentBalance.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-border-color pt-2">
                <span className="text-on-surface/60">कम से कम जोड़ने योग्य राशि:</span>
                <span className="font-black text-primary text-base">₹{shortfallData.shortfall}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowShortfallModal(false)}
                className="flex-1 py-3 px-4 border border-border-color rounded-xl font-bold text-on-surface/70 hover:bg-surface-light transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowShortfallModal(false);
                  navigate('/wallet');
                }}
                className="flex-1 py-3 px-4 bg-primary text-background rounded-xl font-bold hover:bg-primary-light transition-colors shadow-sm"
              >
                Recharge Wallet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-5 duration-300">
          <div className={`flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-xl text-sm font-semibold border ${
            toast.type === 'error'
              ? 'bg-rose-950/90 text-rose-200 border-rose-800 backdrop-blur-md'
              : toast.type === 'info'
              ? 'bg-slate-900/95 text-slate-100 border-slate-700 backdrop-blur-md'
              : 'bg-emerald-950/90 text-emerald-200 border-emerald-800 backdrop-blur-md'
          }`}>
            <span>{toast.message}</span>
            <button onClick={() => setToast(null)} className="ml-2 text-xs opacity-70 hover:opacity-100">✕</button>
          </div>
        </div>
      )}

      {/* Free Call Viral Share Modal */}
      <FreeCallShareModal
        isOpen={showFreeCallShareModal}
        onClose={() => setShowFreeCallShareModal(false)}
        onProceed={() => {
          setShowFreeCallShareModal(false);
          executeSessionBookingAndPayment();
        }}
        expertName={selectedExpert?.name}
        freeDuration={freeDurationMinutes || 5}
      />
      {/* Book Appointment Modal (When Expert is Offline) */}
      <BookAppointmentModal
        isOpen={showAppointmentModal}
        onClose={() => {
          setShowAppointmentModal(false);
          setAppointmentExpert(null);
        }}
        expert={appointmentExpert}
        initialType={appointmentInitialType}
      />
    </UserLayout>
  );
}

export default ExpertDiscovery;
