import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useParams, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PlatformSettingsProvider, usePlatformSettings } from './context/PlatformSettingsContext';
import { ThemeProvider } from './context/ThemeContext';
import { CallProvider, useCall } from './context/CallContext';
import { ChatNotificationProvider } from './context/ChatNotificationContext';
import FloatingMessagePopup from './components/FloatingMessagePopup';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import ScrollToTop from './components/ScrollToTop';

// Public/User Pages
import Home from './pages/Home';
const BookConsultation = lazy(() => import('./pages/BookConsultation'));
const LiveSession = lazy(() => import('./pages/LiveSession'));
const WalletRecharge = lazy(() => import('./pages/WalletRecharge'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Experts = lazy(() => import('./pages/Experts'));
const Categories = lazy(() => import('./pages/Categories'));
const CategoryExperts = lazy(() => import('./pages/CategoryExperts'));
const FreeServices = lazy(() => import('./pages/FreeServices'));
const Blog = lazy(() => import('./pages/Blog'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Bookings = lazy(() => import('./pages/Bookings'));
const Profile = lazy(() => import('./pages/Profile'));
const UserDashboard = lazy(() => import('./pages/UserDashboard'));
const ExpertPublicProfile = lazy(() => import('./pages/ExpertProfile'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Settings = lazy(() => import('./pages/Settings'));
const Support = lazy(() => import('./pages/Support'));
const Messages = lazy(() => import('./pages/Messages'));
const HowItWorks = lazy(() => import('./pages/HowItWorks'));
const TrustAndSafety = lazy(() => import('./pages/TrustAndSafety'));
const Careers = lazy(() => import('./pages/Careers'));
const Press = lazy(() => import('./pages/Press'));
const Partners = lazy(() => import('./pages/Partners'));
const HelpCenter = lazy(() => import('./pages/HelpCenter'));
const Community = lazy(() => import('./pages/Community'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));

// Expert Pages
const ExpertLogin = lazy(() => import('./pages/expert/ExpertLogin'));
const ExpertRegister = lazy(() => import('./pages/expert/ExpertRegister'));
const ExpertDashboard = lazy(() => import('./pages/expert/ExpertDashboard'));
const ExpertProfileEdit = lazy(() => import('./pages/expert/ExpertProfileEdit'));

import ExpertLayout from './layouts/ExpertLayout';
const ExpertConsultations = lazy(() => import('./pages/expert/ExpertConsultations'));
const ExpertSchedule = lazy(() => import('./pages/expert/ExpertSchedule'));
const ExpertMessages = lazy(() => import('./pages/expert/ExpertMessages'));
const ExpertEarnings = lazy(() => import('./pages/expert/ExpertEarnings'));
const ExpertServices = lazy(() => import('./pages/expert/ExpertServices'));
const ExpertClients = lazy(() => import('./pages/expert/ExpertClients'));
const ExpertSettings = lazy(() => import('./pages/expert/ExpertSettings'));
const ExpertNotifications = lazy(() => import('./pages/expert/ExpertNotifications'));
import IncomingConsultationAlert from './components/IncomingConsultationAlert';
import AccountModerationModal from './components/AccountModerationModal';
import ErrorBoundary from './components/ErrorBoundary';
import BottomNav from './components/BottomNav';

// Marketplace Context & Pages
import { CartProvider } from './context/CartContext';
const MarketplaceHome = lazy(() => import('./pages/marketplace/MarketplaceHome'));
const MarketplaceCatalog = lazy(() => import('./pages/marketplace/MarketplaceCatalog'));
const ProductDetails = lazy(() => import('./pages/marketplace/ProductDetails'));
const Cart = lazy(() => import('./pages/marketplace/Cart'));
const OrderSuccess = lazy(() => import('./pages/marketplace/OrderSuccess'));
const MyPurchases = lazy(() => import('./pages/marketplace/MyPurchases'));
const SellerDashboard = lazy(() => import('./pages/marketplace/SellerDashboard'));
const AddProduct = lazy(() => import('./pages/marketplace/AddProduct'));
import MarketplaceDisabledNotice from './components/MarketplaceDisabledNotice';

import './index.css';


function PlatformHeaderManager() {
  const { platformName, platformLogo } = usePlatformSettings();

  useEffect(() => {
    const resolvedTitle = platformName || 'ExpertHub';
    document.title = resolvedTitle;

    const metaAppTitle = document.querySelector("meta[name='apple-mobile-web-app-title']");
    if (metaAppTitle) {
      metaAppTitle.setAttribute('content', resolvedTitle);
    }

    const isCustom = Boolean(platformLogo && typeof platformLogo === 'string' && platformLogo.trim());
    const rawHref = isCustom ? platformLogo.trim() : '/logo.png';
    const resolvedHref = rawHref.startsWith('data:')
      ? rawHref
      : `${rawHref}${rawHref.includes('?') ? '&' : '?'}v=${Date.now()}`;

    // Remove SVG favicon so browser tabs display the dynamic platformLogo/PNG cleanly
    document.querySelectorAll("link[rel*='icon'][type='image/svg+xml']").forEach((el) => el.remove());

    [
      { selector: "link[rel='icon']", rel: 'icon' },
      { selector: "link[rel='shortcut icon']", rel: 'shortcut icon' },
      { selector: "link[rel='apple-touch-icon']", rel: 'apple-touch-icon' },
    ].forEach(({ selector, rel }) => {
      let link = document.querySelector(selector);
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      if (!rawHref.startsWith('data:')) {
        link.type = 'image/png';
      } else {
        link.removeAttribute('type');
      }
      link.href = resolvedHref;
    });
  }, [platformName, platformLogo]);

  return null;
}

function GlobalActiveCallOverlay() {
  const { activeCall, minimizeCall, maximizeCall, endCall } = useCall();
  const location = useLocation();

  if (!activeCall?.consultationId) return null;

  const isLiveRoute = location.pathname.startsWith('/live/') || location.pathname.startsWith('/consultations/');
  const isMinimized = activeCall.isMinimized || !isLiveRoute;

  return (
    <Suspense fallback={null}>
      <LiveSession
        key={activeCall.consultationId}
        consultationId={activeCall.consultationId}
        isMinimized={isMinimized}
        onToggleMinimize={(min) => (min ? minimizeCall() : maximizeCall())}
        onEndSession={endCall}
      />
    </Suspense>
  );
}

function ConsultationRedirectWrapper() {
  const { id } = useParams();
  const location = useLocation();
  const search = location.search || '';
  return <Navigate to={`/live/${id}${search ? search : '?type=video'}`} replace />;
}

function LiveSessionRoutePlaceholder() {
  return null;
}

function RouteFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function MarketplaceGuard({ children }) {
  const { enableMarketplace } = usePlatformSettings();
  if (enableMarketplace === false) {
    return <MarketplaceDisabledNotice />;
  }
  return children;
}

function App() {
  return (
    <AuthProvider>
      <PlatformSettingsProvider>
        <Router>
          <CallProvider>
            <ChatNotificationProvider>
              <CartProvider>
                <ThemeProvider>
                  <ScrollToTop />
                  <PlatformHeaderManager />
                  <IncomingConsultationAlert />
                  <FloatingMessagePopup />
                  <AccountModerationModal />
                  <GlobalActiveCallOverlay />
                <ErrorBoundary>
                  <Suspense fallback={<RouteFallback />}>
                  <Routes>
          {/* Guest-Only Auth Routes (Logged-in users automatically redirected to dashboard) */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/expert/login" element={<ExpertLogin />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
          </Route>

          {/* Expert Registration (Accessible by Guests and Users upgrading to Expert) */}
          <Route path="/expert/register" element={<ExpertRegister />} />

          {/* Semi-Public / Public Pages */}
          <Route path="/" element={<Home />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/category/:id" element={<CategoryExperts />} />
          <Route path="/categories/:id" element={<CategoryExperts />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/resetpassword/:token" element={<ResetPassword />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/trust-and-safety" element={<TrustAndSafety />} />
          <Route path="/careers" element={<Careers />} />
          <Route path="/press" element={<Press />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/partners" element={<Partners />} />
          <Route path="/help-center" element={<HelpCenter />} />
          <Route path="/community" element={<Community />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms-of-service" element={<TermsOfService />} />

          {/* Digital Marketplace - Public Browsing */}
          <Route path="/marketplace" element={<MarketplaceGuard><MarketplaceHome /></MarketplaceGuard>} />
          <Route path="/products" element={<MarketplaceGuard><MarketplaceCatalog /></MarketplaceGuard>} />
          <Route path="/marketplace-management" element={<Navigate to="/marketplace" replace />} />
          <Route path="/marketplace/catalog" element={<MarketplaceGuard><MarketplaceCatalog /></MarketplaceGuard>} />
          <Route path="/marketplace/products/:slugOrId" element={<MarketplaceGuard><ProductDetails /></MarketplaceGuard>} />

          {/* Digital Marketplace - Unified User & Expert Commerce */}
          <Route element={<ProtectedRoute allowedRoles={['USER', 'EXPERT']} />}>
            <Route path="/marketplace/cart" element={<MarketplaceGuard><Cart /></MarketplaceGuard>} />
            <Route path="/marketplace/order-success/:orderId" element={<MarketplaceGuard><OrderSuccess /></MarketplaceGuard>} />
            <Route path="/marketplace/purchases" element={<MarketplaceGuard><MyPurchases /></MarketplaceGuard>} />
            <Route path="/marketplace/seller" element={<MarketplaceGuard><SellerDashboard /></MarketplaceGuard>} />
            <Route path="/sell" element={<MarketplaceGuard><SellerDashboard /></MarketplaceGuard>} />
            <Route path="/marketplace/sell" element={<MarketplaceGuard><AddProduct /></MarketplaceGuard>} />
            <Route path="/marketplace/edit/:id" element={<MarketplaceGuard><AddProduct /></MarketplaceGuard>} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['USER', 'EXPERT', 'ADMIN']} />}>
            <Route path="/experts" element={<Experts />} />
            <Route path="/free-services" element={<FreeServices />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/expert/:id" element={<ExpertPublicProfile />} />
          </Route>

          {/* User Protected Routes */}
          <Route element={<ProtectedRoute allowedRoles={['USER']} />}>
            <Route path="/dashboard" element={<UserDashboard />} />
            <Route path="/book/:id" element={<BookConsultation />} />
            <Route path="/bookings" element={<Bookings />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/profile/edit" element={<Profile autoEdit={true} />} />
            <Route path="/settings/edit-profile" element={<Profile autoEdit={true} />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/support" element={<Support />} />
            <Route path="/messages" element={<Messages />} />
          </Route>
          
          <Route element={<ProtectedRoute allowedRoles={['USER', 'EXPERT']} />}>
            <Route path="/wallet" element={<WalletRecharge />} />
            <Route path="/live/:id" element={<LiveSessionRoutePlaceholder />} />
            <Route path="/consultations/:id" element={<ConsultationRedirectWrapper />} />
            <Route path="/consultations" element={<Navigate to="/bookings" replace />} />
          </Route>


          {/* Expert Protected Routes */}
          <Route element={<ProtectedRoute allowedRoles={['EXPERT']} />}>
            <Route element={<ExpertLayout />}>
              <Route path="/expert/dashboard" element={<ExpertDashboard />} />
              <Route path="/expert/consultations" element={<ExpertConsultations />} />
              <Route path="/expert/schedule" element={<ExpertSchedule />} />
              <Route path="/expert/messages" element={<ExpertMessages />} />
              <Route path="/expert/earnings" element={<ExpertEarnings />} />
              <Route path="/expert/services" element={<ExpertServices />} />
              <Route path="/expert/profile" element={<ExpertProfileEdit />} />
              <Route path="/expert/profile/edit" element={<ExpertProfileEdit />} />
              <Route path="/expert/clients" element={<ExpertClients />} />
              <Route path="/expert/settings" element={<ExpertSettings />} />
              <Route path="/expert/notifications" element={<ExpertNotifications />} />
            </Route>
          </Route>

                </Routes>
                </Suspense>
              </ErrorBoundary>
              <BottomNav />
            </ThemeProvider>
          </CartProvider>
          </ChatNotificationProvider>
        </CallProvider>
      </Router>
      </PlatformSettingsProvider>
    </AuthProvider>
  );
}

export default App;
