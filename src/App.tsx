import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAuthStore } from "@/stores/auth-store";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Sites from "./pages/Sites";
import AIInsights from "./pages/AIInsights";
import Projects from "./pages/Projects";
import Teams from "./pages/Teams";
import Safety from "./pages/Safety";
import Materials from "./pages/Materials";
import Planning from "./pages/Planning";
import Reports from "./pages/Reports";
import Finance from "./pages/Finance";
import Alerts from "./pages/Alerts";
import Incidents from "./pages/Incidents";
import Settings from "./pages/Settings";
import SubcontractorPortal from "./pages/portal/SubcontractorPortal";
import ClientPortal from "./pages/portal/ClientPortal";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/sites" element={<ProtectedRoute><Sites /></ProtectedRoute>} />
          <Route path="/ai-insights" element={<ProtectedRoute><AIInsights /></ProtectedRoute>} />
          <Route path="/projects" element={<ProtectedRoute><Projects /></ProtectedRoute>} />
          <Route path="/teams" element={<ProtectedRoute><Teams /></ProtectedRoute>} />
          <Route path="/safety" element={<ProtectedRoute><Safety /></ProtectedRoute>} />
          <Route path="/materials" element={<ProtectedRoute><Materials /></ProtectedRoute>} />
          <Route path="/planning" element={<ProtectedRoute><Planning /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
          <Route path="/finance" element={<ProtectedRoute><Finance /></ProtectedRoute>} />
          <Route path="/alerts" element={<ProtectedRoute><Alerts /></ProtectedRoute>} />
          <Route path="/incidents" element={<ProtectedRoute><Incidents /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          {/* Subcontractor Portal */}
          <Route path="/portal/projects" element={<ProtectedRoute><SubcontractorPortal /></ProtectedRoute>} />
          <Route path="/portal/tasks" element={<ProtectedRoute><SubcontractorPortal /></ProtectedRoute>} />
          <Route path="/portal/documents" element={<ProtectedRoute><SubcontractorPortal /></ProtectedRoute>} />
          <Route path="/portal/attendance" element={<ProtectedRoute><SubcontractorPortal /></ProtectedRoute>} />
          <Route path="/portal/messages" element={<ProtectedRoute><SubcontractorPortal /></ProtectedRoute>} />
          <Route path="/portal/notifications" element={<ProtectedRoute><SubcontractorPortal /></ProtectedRoute>} />
          <Route path="/portal/profile" element={<ProtectedRoute><SubcontractorPortal /></ProtectedRoute>} />
          {/* Client Portal */}
          <Route path="/client/overview" element={<ProtectedRoute><ClientPortal /></ProtectedRoute>} />
          <Route path="/client/progress" element={<ProtectedRoute><ClientPortal /></ProtectedRoute>} />
          <Route path="/client/milestones" element={<ProtectedRoute><ClientPortal /></ProtectedRoute>} />
          <Route path="/client/media" element={<ProtectedRoute><ClientPortal /></ProtectedRoute>} />
          <Route path="/client/reports" element={<ProtectedRoute><ClientPortal /></ProtectedRoute>} />
          <Route path="/client/documents" element={<ProtectedRoute><ClientPortal /></ProtectedRoute>} />
          <Route path="/client/messages" element={<ProtectedRoute><ClientPortal /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
