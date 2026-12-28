import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ShopMismatchNotice from './components/layout/ShopMismatchNotice';
import { AuthProvider } from './contexts/AuthContext';
import { PortalProvider } from './contexts/PortalContext';
import { CartProvider } from './contexts/CartContext';
import { PreviewProvider } from './context/PreviewContext';
import StatusProvider from './contexts/StatusProvider';
import { ShopTimezoneProvider } from './contexts/ShopTimezoneContext';
import ProtectedRoute from './components/ProtectedRoute';
import ContentPage from './pages/ContentPage';
import HelpPage from './pages/HelpPage';
import ReportBugPage from './pages/ReportBugPage';
import AccountPage from './pages/AccountPage';
import AppLayout from './components/layout/AppLayout';
import AllChannelOrdersPage from './pages/production/AllChannelOrdersPage';
import WhereaboutsPage from './pages/production/WhereaboutsPage';
import BatchesPage from './pages/production/BatchesPage';
import PushOutConfirmPage from './pages/production/PushOutConfirmPage';
import HeldPage from './pages/production/HeldPage';
import ProposalsPage from './pages/production/ProposalsPage';
import StockedGoodsPage from './pages/production/StockedGoodsPage';
import ProductsPage from './pages/production/ProductsPage';
import FloorPage from './pages/production/FloorPage';
import MailReviewPage from './pages/production/MailReviewPage';
import PortalLayout from './components/layout/PortalLayout';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import GetStartedWizardPage from './pages/GetStartedWizardPage';
import PortalsListPage from './pages/PortalsListPage';
import CreatePortalPage from './pages/CreatePortalPage';
import PortalDetailPage from './pages/PortalDetailPage';
import ProductManagementPage from './pages/ProductManagementPage';
import ProductRepricePage from './pages/ProductRepricePage';
import PrinterOrdersPage from './pages/PrinterOrdersPage';
import PrinterOrderDetailPage from './pages/PrinterOrderDetailPage';
import ProductionLayout from './components/production/ProductionLayout';
import NewOrderOnBehalfPage from './pages/NewOrderOnBehalfPage';
import OrderEntryPage from './pages/OrderEntryPage';
import AnalyticsPage from './pages/AnalyticsPage';
import AgentControlCenterPage from './pages/AgentControlCenterPage';
import AgentTaskDetailPage from './pages/AgentTaskDetailPage';
import StripeOnboardingPage from './pages/StripeOnboardingPage';
import AcceptInvitationPage from './pages/AcceptInvitationPage';
import SettingsLayout from './pages/settings/SettingsLayout';
import TeamPage from './pages/settings/TeamPage';
import CompanyProfilePage from './pages/settings/CompanyProfilePage';
import AdminPage from './pages/settings/AdminPage';
import FloorSettingsPage from './pages/settings/FloorSettingsPage';
import NotificationsPage from './pages/settings/NotificationsPage';
import IntegrationsPage from './pages/settings/IntegrationsPage';
import AuditTrailPage from './pages/settings/AuditTrailPage';
import PortalHomePage from './pages/portal/PortalHomePage';
import PortalCatalogPage from './pages/portal/PortalCatalogPage';
import PortalProductDetailPage from './pages/portal/PortalProductDetailPage';
import CartPage from './pages/portal/CartPage';
import CheckoutPage from './pages/portal/CheckoutPage';
import OrderConfirmationPage from './pages/portal/OrderConfirmationPage';
import MyOrdersPage from './pages/portal/MyOrdersPage';
import MyQuotesPage from './pages/portal/MyQuotesPage';
import OrderDetailPage from './pages/portal/OrderDetailPage';
import QuotesPage from './pages/QuotesPage';
import MessageCenterPage from './pages/MessageCenterPage';
import EquipmentPage from './pages/EquipmentPage';
import BatchPage from './pages/production/BatchPage';
import NotFoundPage from './pages/NotFoundPage';
import PortalLegalPage from './pages/portal/PortalLegalPage';
import ChoosePortalPage from './pages/ChoosePortalPage';

function App() {
  return (
    <BrowserRouter>
      <StatusProvider>
      <PreviewProvider>
        <AuthProvider>
          <ShopTimezoneProvider>
          <ShopMismatchNotice />
          <Routes>
          <Route path="/privacy" element={<ContentPage page="privacy" />} />
          <Route path="/terms" element={<ContentPage page="terms" />} />
          <Route path="/contact" element={<ContentPage page="contact" />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/help/:slug" element={<HelpPage />} />
          <Route path="/report-a-bug" element={<ReportBugPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/invite" element={<AcceptInvitationPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/invite/:token" element={<AcceptInvitationPage />} />
          <Route
            path="/account"
            element={
              <ProtectedRoute>
                <AccountPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/choose-portal"
            element={
              <ProtectedRoute>
                <ChoosePortalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <DashboardPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/get-started"
            element={
              <ProtectedRoute>
                <GetStartedWizardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portals"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <PortalsListPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/portals/create"
            element={
              <ProtectedRoute>
                <CreatePortalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/portals/:portalId"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <PortalDetailPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/portals/:portalId/products"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <ProductManagementPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/portals/:portalId/products/reprice"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <ProductRepricePage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          {/* The production side (canvas boards 1–5, 6 Nov 2026): its own shell, staff auth */}
          <Route
            path="/production/orders"
            element={
              <ProtectedRoute>
                <AllChannelOrdersPage />
              </ProtectedRoute>
            }
          />
          {/* Rev 48.1 walk (30 Nov 2026), item 3: an order opened from the floor
              stays in the floor's shell — the same page, this shell, a way back. */}
          <Route
            path="/production/orders/:orderId"
            element={
              <ProtectedRoute>
                <ProductionLayout>
                  <PrinterOrderDetailPage />
                </ProductionLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/orders/:orderId/whereabouts"
            element={
              <ProtectedRoute>
                <WhereaboutsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/batches"
            element={
              <ProtectedRoute>
                <BatchesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/batches/:unitId"
            element={
              <ProtectedRoute>
                <BatchPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/batches/:unitId/push-out"
            element={
              <ProtectedRoute>
                <PushOutConfirmPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/held"
            element={
              <ProtectedRoute>
                <HeldPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/proposals"
            element={
              <ProtectedRoute>
                <ProposalsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/stocked-goods"
            element={
              <ProtectedRoute>
                <StockedGoodsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/products"
            element={
              <ProtectedRoute>
                <ProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/floor"
            element={
              <ProtectedRoute>
                <FloorPage />
              </ProtectedRoute>
            }
          />
          {/* C3 (Guardian, 28 Dec 2026): the PageDNA mail review list and one copy; intake:pull. */}
          <Route
            path="/production/mail-review"
            element={
              <ProtectedRoute>
                <MailReviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/production/mail-review/:name"
            element={
              <ProtectedRoute>
                <MailReviewPage />
              </ProtectedRoute>
            }
          />
          {/* Navigation 1c (28 Nov 2026): one Settings — the floor's settings are the hub's Floor tab. */}
          <Route path="/production/settings" element={<Navigate to="/settings/floor" replace />} />
          {/* Printer admin order routes */}
          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <PrinterOrdersPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/new"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <NewOrderOnBehalfPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/entry"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <OrderEntryPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/:orderId"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <PrinterOrderDetailPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          {/* Messages */}
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <MessageCenterPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          {/* Quotes */}
          <Route
            path="/quotes"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <QuotesPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          {/* Analytics */}
          <Route
            path="/analytics"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <AnalyticsPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          {/* Agent Control Center */}
          <Route
            path="/agents"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <AgentControlCenterPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/agents/:taskId"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <AgentTaskDetailPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          {/* Equipment */}
          <Route
            path="/equipment"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <EquipmentPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          {/* Settings hub */}
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <SettingsLayout />
                </AppLayout>
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/settings/team" replace />} />
            <Route path="company" element={<CompanyProfilePage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="admin" element={<AdminPage />} />
            <Route path="floor" element={<FloorSettingsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="integrations" element={<IntegrationsPage />} />
            <Route path="stripe" element={<StripeOnboardingPage />} />
            <Route path="audit-trail" element={<AuditTrailPage />} />
          </Route>
          {/* Public portal routes */}
          <Route
            path="/p/:slug"
            element={
              <PortalProvider>
                <CartProvider>
                  <PortalLayout />
                </CartProvider>
              </PortalProvider>
            }
          >
            <Route index element={<PortalHomePage />} />
            <Route path="products" element={<PortalCatalogPage />} />
            <Route path="products/:productId" element={<PortalProductDetailPage />} />
            <Route path="cart" element={<CartPage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="orders/:orderId/confirmation" element={<OrderConfirmationPage />} />
            <Route path="quotes" element={<MyQuotesPage />} />
            <Route path="orders" element={<MyOrdersPage />} />
            <Route path="orders/:orderId" element={<OrderDetailPage />} />
            <Route path="privacy" element={<PortalLegalPage kind="privacy" />} />
            <Route path="terms" element={<PortalLegalPage kind="terms" />} />
          </Route>
          {/* Footer placeholder pages */}
          <Route path="/" element={<LandingPage />} />
          {/* Walk t09 (20 Nov 2026): every unknown address lands on a page that says so. */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
          </ShopTimezoneProvider>
        </AuthProvider>
      </PreviewProvider>
      </StatusProvider>
    </BrowserRouter>
  );
}

export default App;
