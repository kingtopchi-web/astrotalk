import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePlatformSettings } from '../context/PlatformSettingsContext';
import NotificationDropdown from './NotificationDropdown';
import LogoutModal from './LogoutModal';
import { getApiUrl } from '../utils/apiConfig';
import ThemeToggle from './ThemeToggle';
import { useCart } from '../context/CartContext';
import { useChatNotifications } from '../context/ChatNotificationContext';

function Header() {
  const { auth, logout } = useAuth();
  const { totalItems } = useCart();
  const { totalUnread } = useChatNotifications();
  const { platformName, platformLogo, supportEmail, contactPhone } = usePlatformSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const isHomePage = location.pathname === '/';
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(null);

  useEffect(() => {
    // Fetch categories for the navbar dropdown
    fetch(getApiUrl('/public/categories'))
      .then(res => res.json())
      .then(data => setCategories(Array.isArray(data) ? data : []))
      .catch(err => console.error(err));
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close mobile menu on route change & prevent background scroll
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isMobileMenuOpen]);

  const dropdownRef = useRef(null);
  const [categories, setCategories] = useState([]);

  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = () => {
    setShowLogoutModal(false);
    logout();
    navigate('/');
  };

  const getNavLinks = () => {
    const role = auth.user?.role;
    
    const categoryDropdown = categories.map(cat => ({
      name: cat.name,
      path: `/experts?categoryId=${cat._id}`,
      icon: cat.icon || 'category'
    }));

    // Add 'All Categories' option at the top
    const categoriesMenu = {
      name: 'Categories',
      path: '#',
      dropdown: [
        { name: 'All Categories', path: '/categories', icon: 'list' },
        ...categoryDropdown
      ]
    };
    
    // Consultations Dropdown (available for both guest & logged in users)
    const consultationsMenu = { 
      name: 'Consultations', 
      path: '#',
      dropdown: [
        { name: 'Chat with Expert', path: '/experts?mode=chat', icon: 'chat' },
        { name: 'Voice Call with Expert', path: '/experts?mode=audio', icon: 'call' },
        { name: 'Video Call with Expert', path: '/experts?mode=video', icon: 'videocam' },
        { name: 'My Consultations', path: '/bookings', icon: 'history' },
        { name: 'Upcoming Consultations', path: '/bookings?tab=upcoming', icon: 'event' },
        { name: 'Ongoing Consultations', path: '/bookings?tab=ongoing', icon: 'timelapse' },
        { name: 'Completed Consultations', path: '/bookings?tab=completed', icon: 'check_circle' },
      ]
    };

    // Digital Products Marketplace Dropdown
    const marketplaceMenu = {
      name: 'Marketplace',
      path: '/marketplace',
      dropdown: [
        { name: 'Marketplace Home', path: '/marketplace', icon: 'storefront' },
        { name: 'Browse Digital Products', path: '/marketplace/catalog', icon: 'apps' },
        { name: 'Sell a Digital Product', path: '/marketplace/sell', icon: 'sell' },
        { name: 'Seller Hub', path: '/marketplace/seller', icon: 'inventory_2' },
        { name: 'My Purchases', path: '/marketplace/purchases', icon: 'cloud_download' },
      ]
    };

    // Core public links (without login)
    const publicLinks = [
      { name: 'Find Experts', path: '/experts' },
      categoriesMenu,
      consultationsMenu,
      marketplaceMenu,
      { name: 'Free Services', path: '/free-services' },
      { name: 'Blog / Resources', path: '/blog' },
      { name: 'Contact', path: '/contact' },
    ];

    if (!auth.token) {
      return publicLinks;
    }

    if (role === 'EXPERT') {
      return [
        { name: 'Scheduled Consultations', path: '/expert/consultations' },
        { name: 'Upcoming Consultations', path: '/expert/consultations' },
        { name: 'Earnings', path: '/expert/earnings' },
        marketplaceMenu,
        { name: 'Blog / Resources', path: '/blog' },
      ];
    }

    if (role === 'ADMIN') {
      return [
        { name: 'Dashboard', path: '/admin/dashboard' },
        { name: 'Manage Experts', path: '/admin/experts' },
        { name: 'Manage Users', path: '/admin/users' },
      ];
    }

    // Default USER
    return [
      { name: 'Find Experts', path: '/experts' },
      categoriesMenu,
      consultationsMenu,
      marketplaceMenu,
      { name: 'Free Services', path: '/free-services' },
      { name: 'Blog / Resources', path: '/blog' },
    ];
  };

  const navLinks = getNavLinks();

  return (
    <header className="fixed top-0 inset-x-0 z-50 glass-panel-dark border-b border-border transition-all duration-300">
      <div className="max-w-screen-2xl mx-auto px-3 sm:px-5 lg:px-6 h-[72px] flex items-center justify-between gap-2 sm:gap-4">
        {/* Logo */}
        <div className="flex items-center shrink-0 gap-2 sm:gap-2.5 max-lg:flex-1 max-lg:justify-center max-lg:pl-6 lg:pl-0">
          <Link to="/" className="flex items-center gap-2.5 sm:gap-3 group select-none py-1 shrink-0">
            <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-2xl overflow-hidden bg-white border border-slate-200/90 shadow-sm flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:shadow-md transition-all duration-300">
              <img 
                src={platformLogo || '/logo.png'} 
                alt={`${platformName || 'ExpertHub'} Logo`} 
                className="w-full h-full object-cover" 
                onError={(e) => {
                  if (!e.currentTarget.src.endsWith('/logo.png')) {
                    e.currentTarget.src = '/logo.png';
                  }
                }}
              />
            </div>
            <span className="font-heading font-black text-lg sm:text-xl xl:text-2xl text-on-background tracking-tight group-hover:text-primary transition-colors flex items-center gap-1 shrink-0">
              {platformName ? (
                platformName
              ) : (
                <>
                  <span>Expert</span>
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700">Hub</span>
                </>
              )}
            </span>
          </Link>
        </div>

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center justify-center gap-3 xl:gap-5 2xl:gap-7 whitespace-nowrap mx-1 xl:mx-3 min-w-0" ref={dropdownRef}>
          {navLinks.map((link, idx) => (
            <div key={idx} className="relative group h-full flex items-center shrink-0">
              {link.dropdown ? (
                <button 
                  onClick={() => setDropdownOpen(dropdownOpen === link.name ? null : link.name)}
                  className="flex items-center gap-1 font-body font-medium text-xs xl:text-sm text-on-surface hover:text-primary transition-colors focus:outline-none h-full py-4 whitespace-nowrap cursor-pointer"
                >
                  <span>{link.name}</span>
                  <span className={`material-symbols-outlined text-[16px] align-middle transition-transform group-hover:rotate-180`}>
                    keyboard_arrow_down
                  </span>
                </button>
              ) : (
                <Link to={link.path} className="font-body font-medium text-xs xl:text-sm text-on-surface hover:text-primary transition-colors h-full flex items-center py-4 whitespace-nowrap">
                  {link.name}
                </Link>
              )}
              
              {/* Dropdown Menu */}
              {link.dropdown && (
                <div className="absolute top-[80%] pt-2 left-1/2 -translate-x-1/2 w-64 xl:w-72 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                  <div className="bg-surface-card border border-border rounded-2xl shadow-card py-2">
                    {link.dropdown.map((dropItem, dIdx) => (
                      <Link 
                        key={dIdx} 
                        to={dropItem.path} 
                        onClick={() => setDropdownOpen(null)}
                        className="flex items-center gap-3 px-4 py-2.5 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface"
                      >
                        <span className="material-symbols-outlined text-[18px] text-primary">{dropItem.icon}</span>
                        {dropItem.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </nav>

        {/* Right Section (Auth / Profile) */}
        <div className="hidden lg:flex items-center justify-end gap-2.5 xl:gap-3.5 shrink-0">
          {/* Theme Toggle Button (Only on Home Page) */}
          {isHomePage && (
            <div className="shrink-0 flex items-center">
              <div className="hidden 2xl:block">
                <ThemeToggle variant="segmented" />
              </div>
              <div className="2xl:hidden">
                <ThemeToggle variant="button" />
              </div>
            </div>
          )}
          
          {!auth.token ? (
            <div className="flex items-center gap-2 xl:gap-3 shrink-0">
              <Link to="/login" className="shrink-0 font-body font-bold text-xs xl:text-sm bg-primary text-background hover:bg-primary-light transition-colors px-4 xl:px-6 py-2 rounded-full shadow-sm flex items-center gap-1.5 whitespace-nowrap">
                <span className="material-symbols-outlined text-[18px]">person</span>
                Login
              </Link>
            </div>
          ) : (
             <div className="flex items-center gap-2 xl:gap-3 shrink-0 relative" ref={dropdownRef}>

               {/* Messages with Unread Badge */}
               {['USER', 'EXPERT'].includes(auth.user?.role) && (
                 <Link
                   to={auth.user?.role === 'EXPERT' ? '/expert/messages' : '/messages'}
                   className="shrink-0 relative p-2 rounded-full hover:bg-surface-muted text-on-surface hover:text-emerald-600 transition-colors flex items-center justify-center"
                   title={totalUnread > 0 ? `${totalUnread} unread messages` : 'Messages'}
                 >
                   <span className="material-symbols-outlined text-[22px]">chat</span>
                   {totalUnread > 0 && (
                     <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-emerald-600 text-white rounded-full text-[10px] font-bold flex items-center justify-center shadow">
                       {totalUnread > 99 ? '99+' : totalUnread}
                     </span>
                   )}
                 </Link>
               )}

               {/* Marketplace Cart */}
               <Link
                 to="/marketplace/cart"
                 className="shrink-0 relative p-2 rounded-full hover:bg-surface-muted text-on-surface hover:text-primary transition-colors flex items-center justify-center"
                 title="Marketplace Cart"
               >
                 <span className="material-symbols-outlined text-[22px]">shopping_cart</span>
                 {totalItems > 0 && (
                   <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-indigo-600 text-white rounded-full text-[10px] font-bold flex items-center justify-center shadow">
                     {totalItems > 9 ? '9+' : totalItems}
                   </span>
                 )}
               </Link>

               {/* Notifications */}
               <div className="shrink-0">
                 <NotificationDropdown 
                   role={auth.user?.role || 'USER'} 
                   viewAllPath={auth.user?.role === 'EXPERT' ? '/expert/notifications' : '/notifications'} 
                 />
               </div>
               
               {/* Profile Dropdown Trigger */}
               <div className="relative group h-full flex items-center shrink-0">
                 <button 
                   onClick={() => setDropdownOpen(dropdownOpen === 'profile' ? null : 'profile')}
                   className="flex items-center gap-2 focus:outline-none py-4"
                 >
                   <div className="w-10 h-10 rounded-full bg-secondary-light border border-secondary/20 overflow-hidden group-hover:border-secondary transition-colors relative">
                      <img 
                        src={auth.user?.profileImage || localStorage.getItem('user_avatar') || `https://ui-avatars.com/api/?name=${encodeURIComponent(auth.user?.name || 'User')}&background=2563eb&color=fff`} 
                        alt={auth.user?.name || 'Profile'}
                        className="w-full h-full object-cover rounded-full"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(auth.user?.name || 'User')}&background=2563eb&color=fff`;
                        }}
                      />
                   </div>
                 </button>
  
                 {/* Profile Dropdown Menu */}
                 <div className="absolute top-[80%] pt-2 right-0 w-64 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                   <div className="bg-surface-card border border-border rounded-2xl shadow-card py-2">
                     <div className="px-4 py-3 border-b border-border mb-2">
                       <p className="text-sm font-bold text-on-background truncate">{auth.user?.name || 'User'}</p>
                       <p className="text-xs text-on-surface-variant truncate">{auth.user?.email}</p>
                     </div>
                     
                     {auth.user?.role === 'EXPERT' ? (
                       <>
                         <Link to="/expert/dashboard" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">dashboard</span> Dashboard
                         </Link>
                         <Link to="/marketplace/seller" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">inventory_2</span> Marketplace Seller Hub
                         </Link>
                         <Link to="/marketplace/purchases" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">cloud_download</span> My Purchased Products
                         </Link>
                         <Link to="/expert/profile" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">person</span> My Profile
                         </Link>
                         <Link to="/expert/settings" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">settings</span> Settings
                         </Link>
                       </>
                     ) : auth.user?.role === 'ADMIN' ? (
                       <Link to="/admin/dashboard" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                         <span className="material-symbols-outlined text-[18px] text-primary">dashboard</span> Admin Dashboard
                       </Link>
                     ) : (
                       <>
                         <Link to="/dashboard" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">dashboard</span> Dashboard
                         </Link>
                         <Link to="/profile" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">person</span> My Profile
                         </Link>
                         <Link to="/marketplace/purchases" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">cloud_download</span> My Purchases
                         </Link>
                         <Link to="/marketplace/seller" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">inventory_2</span> Marketplace Seller Hub
                         </Link>
                         <Link to="/profile?edit=true" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">edit</span> Edit Profile
                         </Link>
                         <Link to="/bookings" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">history</span> My Consultations
                         </Link>
                         <Link to="/wallet" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">account_balance_wallet</span> Wallet & Transactions
                         </Link>
                         <Link to="/settings" onClick={() => setDropdownOpen(null)} className="flex items-center gap-3 px-4 py-2 hover:bg-primary/5 hover:text-primary transition-colors text-sm font-medium text-on-surface">
                           <span className="material-symbols-outlined text-[18px] text-primary">settings</span> Account Settings
                         </Link>
                       </>
                     )}
                     
                     <div className="border-t border-border mt-2 pt-2">
                        <button onClick={() => { setDropdownOpen(null); handleLogout(); }} className="w-full flex items-center gap-3 px-4 py-2 hover:bg-error/10 hover:text-error transition-colors text-sm font-bold text-error">
                          <span className="material-symbols-outlined text-[18px]">logout</span> Logout
                        </button>
                      </div>
                   </div>
                 </div>
               </div>
             </div>
          )}
        </div>

        {/* Mobile Menu Toggle & Theme */}
        <div className="lg:hidden flex items-center gap-1.5 shrink-0">
          {isHomePage && <ThemeToggle variant="button" className="shrink-0 p-1.5" />}
          
          <Link
            to="/marketplace/cart"
            className="shrink-0 relative p-1.5 rounded-full text-on-surface hover:text-primary transition-colors flex items-center justify-center"
            title="Cart"
          >
            <span className="material-symbols-outlined text-[22px]">shopping_cart</span>
            {totalItems > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 bg-indigo-600 text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                {totalItems > 9 ? '9+' : totalItems}
              </span>
            )}
          </Link>
          
          {auth.token && ['USER', 'EXPERT'].includes(auth.user?.role) && (
            <Link
              to={auth.user?.role === 'EXPERT' ? '/expert/messages' : '/messages'}
              className="shrink-0 relative p-1.5 rounded-full text-on-surface hover:text-emerald-600 transition-colors flex items-center justify-center"
              title={totalUnread > 0 ? `${totalUnread} unread messages` : 'Messages'}
            >
              <span className="material-symbols-outlined text-[22px]">chat</span>
              {totalUnread > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 bg-emerald-600 text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                  {totalUnread > 99 ? '99+' : totalUnread}
                </span>
              )}
            </Link>
          )}

          {auth.token && (
            <div className="shrink-0">
              <NotificationDropdown 
                role={auth.user?.role || 'USER'} 
                viewAllPath={auth.user?.role === 'EXPERT' ? '/expert/notifications' : '/notifications'} 
              />
            </div>
          )}

          <button 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="shrink-0 text-on-surface-variant p-2 -mr-1 cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            <span className="material-symbols-outlined text-[28px]">
              {isMobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {isMobileMenuOpen && (
        <div className="lg:hidden absolute top-full left-0 w-full max-h-[calc(100vh-4rem)] overflow-y-auto bg-surface border-b border-border shadow-card pt-4 px-4 pb-28 flex flex-col gap-2 animate-in fade-in slide-in-from-top-2">
          {/* Mobile Theme Switcher (Only on Home Page) */}
          {isHomePage && (
            <div className="flex items-center justify-between p-2.5 mb-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <span className="text-xs font-bold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-primary">palette</span>
                Theme Mode
              </span>
              <ThemeToggle variant="segmented" />
            </div>
          )}
          {navLinks.map((link, idx) => (
            <div key={idx} className="flex flex-col">
              {link.dropdown ? (
                <>
                  <div className="font-heading font-semibold text-sm text-on-surface-variant uppercase tracking-wider py-2 mt-2">
                    {link.name}
                  </div>
                  <div className="flex flex-col gap-1 pl-4 border-l-2 border-border ml-2">
                    {link.dropdown.map((dropItem, dIdx) => (
                      <Link 
                        key={dIdx} 
                        to={dropItem.path} 
                        className="font-body font-medium text-base text-on-surface py-2 flex items-center gap-3"
                        onClick={() => setIsMobileMenuOpen(false)}
                      >
                        <span className="material-symbols-outlined text-[18px] text-primary">{dropItem.icon}</span>
                        {dropItem.name}
                      </Link>
                    ))}
                  </div>
                </>
              ) : (
                <Link 
                  to={link.path} 
                  className="font-heading font-semibold text-lg text-on-surface py-2 border-b border-border"
                  onClick={() => setIsMobileMenuOpen(false)}
                >
                  {link.name}
                </Link>
              )}
            </div>
          ))}
          
          {!auth.token ? (
            <div className="flex flex-col gap-3 mt-4">
              <Link to="/login" onClick={() => setIsMobileMenuOpen(false)} className="flex items-center justify-center gap-2 text-center font-body font-bold text-background bg-primary py-3 rounded-full shadow-sm hover:bg-primary-light transition-colors">
                <span className="material-symbols-outlined text-[18px]">person</span>
                Login
              </Link>
              <Link to="/register" onClick={() => setIsMobileMenuOpen(false)} className="text-center font-body font-semibold text-primary border border-primary/30 hover:bg-primary/5 py-3 rounded-full transition-colors">
                Sign Up
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-border">
               <div className="font-heading font-semibold text-sm text-on-surface-variant uppercase tracking-wider py-2">
                 My Profile
               </div>
               
               {auth.user?.role === 'EXPERT' ? (
                 <>
                   <Link to="/expert/dashboard" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                     <span className="material-symbols-outlined text-[20px] text-primary">dashboard</span> Dashboard
                   </Link>
                   <Link to="/expert/profile" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                     <span className="material-symbols-outlined text-[20px] text-primary">person</span> My Profile
                   </Link>
                   <Link to="/expert/settings" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                     <span className="material-symbols-outlined text-[20px] text-primary">settings</span> Settings
                   </Link>
                 </>
               ) : auth.user?.role === 'ADMIN' ? (
                 <Link to="/admin/dashboard" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                   <span className="material-symbols-outlined text-[20px] text-primary">dashboard</span> Admin Dashboard
                 </Link>
               ) : (
                 <>
                   <Link to="/dashboard" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                     <span className="material-symbols-outlined text-[20px] text-primary">dashboard</span> Dashboard
                   </Link>
                   <Link to="/profile" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                     <span className="material-symbols-outlined text-[20px] text-primary">person</span> My Profile
                   </Link>
                   <Link to="/profile?edit=true" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                     <span className="material-symbols-outlined text-[20px] text-primary">edit</span> Edit Profile
                   </Link>
                   <Link to="/bookings" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                     <span className="material-symbols-outlined text-[20px] text-primary">history</span> My Consultations
                   </Link>
                   <Link to="/wallet" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                     <span className="material-symbols-outlined text-[20px] text-primary">account_balance_wallet</span> Wallet & Transactions
                   </Link>
                   <Link to="/settings" onClick={() => setIsMobileMenuOpen(false)} className="font-body font-medium text-lg text-on-surface py-2 flex items-center gap-3">
                     <span className="material-symbols-outlined text-[20px] text-primary">settings</span> Account Settings
                   </Link>
                 </>
               )}
               
               {/* Responsive Mobile Logout Button */}
                <div className="pt-3 mt-3 border-t border-border">
                  <button 
                    type="button"
                    onClick={() => { 
                      setIsMobileMenuOpen(false); 
                      handleLogout(); 
                    }} 
                    className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl bg-red-50 hover:bg-red-100/80 active:bg-red-200/80 dark:bg-red-950/30 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 border border-red-200/80 dark:border-red-900/50 shadow-sm transition-all duration-150 group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-900/50 flex items-center justify-center shrink-0 text-red-600 dark:text-red-400 group-hover:scale-105 transition-transform">
                        <span className="material-symbols-outlined text-[22px]">logout</span>
                      </div>
                      <div className="text-left">
                        <span className="block font-heading font-bold text-base text-red-600 dark:text-red-400 leading-tight">
                          Logout
                        </span>
                        <span className="block text-[11px] text-red-500/80 dark:text-red-400/70 font-medium">
                          Sign out of your account
                        </span>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-red-400 group-hover:translate-x-0.5 transition-transform">
                      chevron_right
                    </span>
                  </button>
                </div>
            </div>
          )}
        </div>
      )}

      <LogoutModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={confirmLogout}
      />
    </header>
  );
}

export default Header;

