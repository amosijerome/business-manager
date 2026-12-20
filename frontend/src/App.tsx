import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { ProtectedRoute } from './components/ProtectedRoute';
import { DashboardLayout } from './components/DashboardLayout';
import { Login } from './pages/Login';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/PasswordRecovery';
import { Dashboard } from './pages/Dashboard';
import { BusinessOverview } from './pages/BusinessOverview';
import { AIPrediction } from './pages/AIPrediction';
import { ProductIntelligence } from './pages/ProductIntelligence';
import { InventoryIntelligence } from './pages/InventoryIntelligence';
import { BusinessAssistant } from './pages/BusinessAssistant';
import { Cameras } from './pages/Cameras';
import { Customers } from './pages/Customers';
import { Products } from './pages/Products';
import { Sales } from './pages/Sales';
import { Quotations } from './pages/Quotations';
import { Invoices } from './pages/Invoices';
import { Payments } from './pages/Payments';
import { Expenses } from './pages/Expenses';
import { HR } from './pages/HR';
import { Reports } from './pages/Reports';
import { PurchaseOrders } from './pages/PurchaseOrders';
import { Suppliers } from './pages/Suppliers';
import { Inventory } from './pages/Inventory';
import { Settings } from './pages/Settings';
import { Subscriptions } from './pages/Subscriptions';
import { Notifications } from './pages/Notifications';
import { AuditLogs } from './pages/AuditLogs';
import { CustomerShop } from './pages/CustomerShop';
import { StoreOrders } from './pages/StoreOrders';
import { PlatformAdmin } from './pages/PlatformAdmin';
import { PlatformLogin } from './pages/PlatformLogin';
import { POS } from './pages/POS';
import { Attendance } from './pages/Attendance';
import { PurchaseRequisitions } from './pages/PurchaseRequisitions';
import { Landing } from './pages/Landing';
import { Register } from './pages/Register';
import { VerifyEmail } from './pages/VerifyEmail';
import { SampleAnalysis } from './pages/SampleAnalysis';
import { SupportCenter } from './pages/SupportCenter';

function SampleAnalysisRoute() {
  const user = useAuthStore((state) => state.user);
  return user
    ? <DashboardLayout><SampleAnalysis /></DashboardLayout>
    : <SampleAnalysis />;
}

function SupportCenterRoute() {
  const user = useAuthStore((state) => state.user);
  return user
    ? <DashboardLayout><SupportCenter /></DashboardLayout>
    : <SupportCenter />;
}

function App() {
  const { initializeAuth } = useAuthStore();

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/sample-analysis" element={<SampleAnalysisRoute />} />
        <Route path="/help" element={<SupportCenterRoute />} />
        <Route path="/platform-admin/login" element={<PlatformLogin />} />
        <Route path="/platform-admin" element={localStorage.getItem('platformAccessToken')
          ? <PlatformAdmin />
          : <Navigate to="/platform-admin/login" replace />} />
        <Route path="/" element={<Landing />} />
        <Route path="/shop" element={<ProtectedRoute><CustomerShop /></ProtectedRoute>} />
        <Route path="/store-orders" element={<ProtectedRoute><StoreOrders /></ProtectedRoute>} />

        <Route path="/dashboard" element={<ProtectedRoute><DashboardLayout><Dashboard /></DashboardLayout></ProtectedRoute>} />
        <Route path="/business-overview" element={<ProtectedRoute><DashboardLayout><BusinessOverview /></DashboardLayout></ProtectedRoute>} />
        <Route path="/ai-prediction" element={<ProtectedRoute><DashboardLayout><AIPrediction /></DashboardLayout></ProtectedRoute>} />
        <Route path="/product-intelligence" element={<ProtectedRoute><DashboardLayout><ProductIntelligence /></DashboardLayout></ProtectedRoute>} />
        <Route path="/inventory-intelligence" element={<ProtectedRoute><DashboardLayout><InventoryIntelligence /></DashboardLayout></ProtectedRoute>} />
        <Route path="/assistant" element={<ProtectedRoute><DashboardLayout><BusinessAssistant /></DashboardLayout></ProtectedRoute>} />
        <Route path="/cameras" element={<ProtectedRoute><DashboardLayout><Cameras /></DashboardLayout></ProtectedRoute>} />
        <Route path="/customers" element={<ProtectedRoute><DashboardLayout><Customers /></DashboardLayout></ProtectedRoute>} />
        <Route path="/products" element={<ProtectedRoute><DashboardLayout><Products /></DashboardLayout></ProtectedRoute>} />
        <Route path="/sales" element={<ProtectedRoute><DashboardLayout><Sales /></DashboardLayout></ProtectedRoute>} />
        <Route path="/quotations" element={<ProtectedRoute><DashboardLayout><Quotations /></DashboardLayout></ProtectedRoute>} />
        <Route path="/invoices" element={<ProtectedRoute><DashboardLayout><Invoices /></DashboardLayout></ProtectedRoute>} />
        <Route path="/payments" element={<ProtectedRoute><DashboardLayout><Payments /></DashboardLayout></ProtectedRoute>} />
        <Route path="/expenses" element={<ProtectedRoute><DashboardLayout><Expenses /></DashboardLayout></ProtectedRoute>} />
        <Route path="/hr" element={<ProtectedRoute><DashboardLayout><HR /></DashboardLayout></ProtectedRoute>} />
        <Route path="/reports" element={<ProtectedRoute><DashboardLayout><Reports /></DashboardLayout></ProtectedRoute>} />
        <Route path="/purchases" element={<ProtectedRoute><DashboardLayout><PurchaseOrders /></DashboardLayout></ProtectedRoute>} />
        <Route path="/purchase-requisitions" element={<ProtectedRoute><DashboardLayout><PurchaseRequisitions /></DashboardLayout></ProtectedRoute>} />
        <Route path="/suppliers" element={<ProtectedRoute><DashboardLayout><Suppliers /></DashboardLayout></ProtectedRoute>} />
        <Route path="/inventory" element={<ProtectedRoute><DashboardLayout><Inventory /></DashboardLayout></ProtectedRoute>} />
        <Route path="/subscriptions" element={<ProtectedRoute><DashboardLayout><Subscriptions /></DashboardLayout></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><DashboardLayout><Settings /></DashboardLayout></ProtectedRoute>} />
        <Route path="/audit-logs" element={<ProtectedRoute><DashboardLayout><AuditLogs /></DashboardLayout></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><DashboardLayout><Notifications /></DashboardLayout></ProtectedRoute>} />
        <Route path="/pos" element={<ProtectedRoute><DashboardLayout><POS /></DashboardLayout></ProtectedRoute>} />
        <Route path="/attendance" element={<ProtectedRoute><DashboardLayout><Attendance /></DashboardLayout></ProtectedRoute>} />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
