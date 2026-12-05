import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { API_BASE_URL } from './utils/apiConfig';

import AdminLogin from './pages/AdminLogin';
import AdminLayout from './layouts/AdminLayout';

// Existing pages
import AdminDashboard from './pages/AdminDashboard';
import UsersList from './pages/UsersList';
import ExpertsList from './pages/ExpertsList';
import CategoriesList from './pages/CategoriesList';
import SubCategoriesList from './pages/SubCategoriesList';
import AdminProfile from './pages/AdminProfile';

// New pages
import Analytics from './pages/Analytics';
import ExpertApplications from './pages/ExpertApplications';
import ConsultationsList from './pages/ConsultationsList';
import AdminPlaceholder from './pages/AdminPlaceholder';
import SupportTickets from './pages/SupportTickets';
import ContactInquiries from './pages/ContactInquiries';
import ReviewsModeration from './pages/ReviewsModeration';
import ReportsModeration from './pages/ReportsModeration';
import TransactionsList from './pages/TransactionsList';
import Refunds from './pages/Refunds';
import Revenue from './pages/Revenue';
import Settings from './pages/Settings';
import Notifications from './pages/Notifications';
import RazorpayManagement from './pages/RazorpayManagement';
import CouponsManagement from './pages/CouponsManagement';
import MarketplaceManagement from './pages/MarketplaceManagement';
import Administrators from './pages/Administrators';

const applyAdminFavicon = (logoUrl) => {
  const isCustom = Boolean(logoUrl && typeof logoUrl === 'string' && logoUrl.trim());
  const rawHref = isCustom ? logoUrl.trim() : '/logo.png';
  const resolvedHref = rawHref.startsWith('data:')
    ? rawHref
    : `${rawHref}${rawHref.includes('?') ? '&' : '?'}v=${Date.now()}`;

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
};

function App() {
  React.useEffect(() => {
    let isMounted = true;

    const applyBrand = (data = {}) => {
      if (!isMounted) return;
      const name = data.platformName || 'ExpertHub';
      document.title = `${name} Admin`;
      applyAdminFavicon(data.platformLogo);
    };

    const fetchBrand = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/public/settings`);
        if (res.ok) {
          const data = await res.json();
          applyBrand(data);
          return;
        }
      } catch (err) {
        // Fallback to default branding
      }
      applyBrand({});
    };

    fetchBrand();

    const handleSettingsUpdated = (e) => {
      if (e?.detail) {
        applyBrand(e.detail);
      } else {
        fetchBrand();
      }
    };

    const handleFocus = () => fetchBrand();

    window.addEventListener('admin-settings-updated', handleSettingsUpdated);
    window.addEventListener('focus', handleFocus);
    return () => {
      isMounted = false;
      window.removeEventListener('admin-settings-updated', handleSettingsUpdated);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AdminLogin />} />

        {/* Protected Admin Routes */}
        <Route element={<AdminLayout />}>
          {/* MAIN */}
          <Route path="/dashboard" element={<AdminDashboard />} />
          <Route path="/analytics" element={<Analytics />} />

          {/* USERS & EXPERTS */}
          <Route path="/users" element={<UsersList />} />
          <Route path="/experts" element={<ExpertsList />} />
          <Route path="/expert-applications" element={<ExpertApplications />} />
          <Route path="/categories" element={<CategoriesList />} />
          <Route path="/sub-categories" element={<SubCategoriesList />} />

          {/* CONSULTATIONS */}
          <Route path="/consultations" element={<ConsultationsList />} />
          <Route path="/consultations/upcoming" element={<ConsultationsList filterStatus="scheduled" />} />
          <Route path="/consultations/completed" element={<ConsultationsList filterStatus="completed" />} />
          <Route path="/consultations/cancelled" element={<ConsultationsList filterStatus="cancelled" />} />

          {/* COMMUNICATION */}
          <Route path="/messages" element={<SupportTickets />} />
          <Route path="/contact-inquiries" element={<ContactInquiries />} />
          <Route path="/reviews" element={<ReviewsModeration />} />
          <Route path="/reports" element={<ReportsModeration />} />
          <Route path="/video-sessions" element={<AdminPlaceholder title="Video Sessions" description="Video session management coming soon." />} />
          <Route path="/notifications" element={<Notifications />} />

          {/* FINANCE */}
          <Route path="/transactions" element={<TransactionsList />} />
          <Route path="/refunds" element={<Refunds />} />
          <Route path="/revenue" element={<Revenue />} />
          <Route path="/coupons" element={<CouponsManagement />} />
          <Route path="/razorpay-accounts" element={<RazorpayManagement />} />

          {/* MARKETPLACE */}
          <Route path="/marketplace-management" element={<MarketplaceManagement />} />

          {/* SYSTEM */}
          <Route path="/settings" element={<Settings />} />

          {/* ADMIN */}
          <Route path="/profile" element={<AdminProfile />} />
          <Route path="/administrators" element={<Administrators />} />

          {/* Default */}
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
