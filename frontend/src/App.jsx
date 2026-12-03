import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useParams, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PlatformSettingsProvider, usePlatformSettings } from './context/PlatformSettingsContext';
import { ThemeProvider } from './context/ThemeContext';
import { CallProvider, useCall } from './context/CallContext';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import ScrollToTop from './components/ScrollToTop';

// Public/User Pages
import Home from './pages/Home';
import BookConsultation from './pages/BookConsultation';
import LiveSession from './pages/LiveSession';
import WalletRecharge from './pages/WalletRecharge';
import Login from './pages/Login';
import Register from './pages/Register';
import Experts from './pages/Experts';
import Categories from './pages/Categories';
import CategoryExperts from './pages/CategoryExperts';
import FreeServices from './pages/FreeServices';
import Blog from './pages/Blog';
import Notifications from './pages/Notifications';
import Bookings from './pages/Bookings';
import Profile from './pages/Profile';
import UserDashboard from './pages/UserDashboard';
import ExpertPublicProfile from './pages/ExpertProfile';
import About from './pages/About';
import Contact from './pages/Contact';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Settings from './pages/Settings';
import Support from './pages/Support';
import Messages from './pages/Messages';
import HowItWorks from './pages/HowItWorks';
import TrustAndSafety from './pages/TrustAndSafety';
import Careers from './pages/Careers';
import Press from './pages/Press';
import Partners from './pages/Partners';
import HelpCenter from './pages/HelpCenter';
import Community from './pages/Community';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';

// Expert Pages
import ExpertLogin from './pages/expert/ExpertLogin';
import ExpertRegister from './pages/expert/ExpertRegister';
import ExpertDashboard from './pages/expert/ExpertDashboard';
import ExpertProfileEdit from './pages/expert/ExpertProfileEdit';

import ExpertLayout from './layouts/ExpertLayout';
import ExpertConsultations from './pages/expert/ExpertConsultations';
import ExpertSchedule from './pages/expert/ExpertSchedule';
import ExpertMessages from './pages/expert/ExpertMessages';
import ExpertEarnings from './pages/expert/ExpertEarnings';
import ExpertServices from './pages/expert/ExpertServices';
import ExpertClients from './pages/expert/ExpertClients';
import ExpertSettings from './pages/expert/ExpertSettings';
import ExpertNotifications from './pages/expert/ExpertNotifications';
import IncomingConsultationAlert from './components/IncomingConsultationAlert';
import AccountModerationModal from './components/AccountModerationModal';
import ErrorBoundary from './components/ErrorBoundary';
import BottomNav from './components/BottomNav';

// Marketplace Context & Pages
import { CartProvider } from './context/CartContext';
import MarketplaceHome from './pages/marketplace/MarketplaceHome';
import MarketplaceCatalog from './pages/marketplace/MarketplaceCatalog';
import ProductDetails from './pages/marketplace/ProductDetails';
import Cart from './pages/marketplace/Cart';
import OrderSuccess from './pages/marketplace/OrderSuccess';
import MyPurchases from './pages/marketplace/MyPurchases';
import SellerDashboard from './pages/marketplace/SellerDashboard';
import AddProduct from './pages/marketplace/AddProduct';
import MarketplaceDisabledNotice from './components/MarketplaceDisabledNotice';

import './index.css';


function PlatformHeaderManager() {
  useEffect(() => {
    // Enforce platform title & logo as tab favicon across all browsers
    document.title = 'ExpertHub';
    let iconLink = document.querySelector("link[rel*='icon']");
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'shortcut icon';
      document.head.appendChild(iconLink);
    }
    iconLink.type = 'image/png';
    iconLink.href = `/logo.png?v=${Date.now()}`;
  }, []);
  
  return null;
}

function GlobalActiveCallOverlay() {
  const { activeCall, minimizeCall, maximizeCall, endCall } = useCall();
  const location = useLocation();

  if (!activeCall?.consultationId) return null;

  const isLiveRoute = location.pathname.startsWith('/live/') || location.pathname.startsWith('/consultations/');
  const isMinimized = activeCall.isMinimized || !isLiveRoute;

  return (
    <LiveSession
      key={activeCall.consultationId}
      consultationId={activeCall.consultationId}
      isMinimized={isMinimized}
      onToggleMinimize={(min) => (min ? minimizeCall() : maximizeCall())}
      onEndSession={endCall}
    />
  );
}

function ConsultationRedirectWrapper() {
  const { id } = useParams();
  const location = useLocation();
  const search = location.search || '';
  return <Navigate to={`/live/${id}${search ? search : '?type=video'}`} replace />;
}

function LiveSessionRoutePlaceholder() {
  return <div className="min-h-screen bg-slate-900" />;
}

function MarketplaceGuard({ children }) {
  const { enableMarketplace, loading } = usePlatformSettings();
  if (loading) return null;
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
            <CartProvider>
              <ThemeProvider>
                <ScrollToTop />
                <PlatformHeaderManager />
                <IncomingConsultationAlert />
                <AccountModerationModal />
                <GlobalActiveCallOverlay />
                <ErrorBoundary>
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
              </ErrorBoundary>
              <BottomNav />
            </ThemeProvider>
          </CartProvider>
        </CallProvider>
      </Router>
      </PlatformSettingsProvider>
    </AuthProvider>
  );
}

export default App;
