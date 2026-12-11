import React, { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthProvider } from "./contexts/AuthContext";
import { GymProvider, useGym } from "./contexts/GymContext";
import { PublicWebsite } from "./pages/PublicWebsite";
import { SaasLandingPage } from "./pages/SaasLandingPage";
import { SaasPricingPage } from "./pages/SaasPricingPage";
import { AdminDashboard } from "./pages/AdminDashboard";
import { MemberPortal } from "./pages/MemberPortal";
import { TrainerPortal } from "./pages/TrainerPortal";
import { SuperAdminPortal } from "./pages/SuperAdminPortal";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ProfilePage } from "./pages/ProfilePage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { GymOwnerOnboardingPage } from "./pages/GymOwnerOnboardingPage";
import { AcceptInvitePage } from "./pages/AcceptInvitePage";

const GymSlugRoute: React.FC = () => {
  const { gymSlug } = useParams<{ gymSlug: string }>();
  const { selectGym } = useGym();

  useEffect(() => {
    if (gymSlug) {
      selectGym(gymSlug);
    }
  }, [gymSlug, selectGym]);

  return <PublicWebsite />;
};

const GymCheckoutRoute: React.FC = () => {
  const { gymSlug } = useParams<{ gymSlug: string }>();
  const { selectGym } = useGym();

  useEffect(() => {
    if (gymSlug) {
      selectGym(gymSlug);
    }
  }, [gymSlug, selectGym]);

  return <CheckoutPage />;
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <GymProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<SaasLandingPage />} />
              <Route path="/pricing" element={<SaasPricingPage />} />
              <Route path="/gym/:gymSlug" element={<GymSlugRoute />} />
              <Route path="/gym/:gymSlug/checkout" element={<GymCheckoutRoute />} />
              <Route path="/g/:gymSlug" element={<GymSlugRoute />} />
              <Route path="/g/:gymSlug/checkout" element={<GymCheckoutRoute />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/onboarding" element={<GymOwnerOnboardingPage />} />
              <Route path="/accept-invite" element={<AcceptInvitePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/member" element={<MemberPortal />} />
              <Route path="/trainer" element={<TrainerPortal />} />
              <Route path="/super-admin" element={<SuperAdminPortal />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </GymProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
};

export default App;
