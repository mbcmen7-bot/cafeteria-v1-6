import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthProvider } from "./contexts/AuthContext";
import { MockStateProvider } from "./contexts/MockStateContext";
import Home from "./pages/Home";
import Orders from "./pages/Orders";
import OrderStatus from "./pages/OrderStatus";
import WaiterBoard from "./pages/WaiterBoard";
import KitchenKDS from "./pages/KitchenKDS";
import AdminDashboard from "./pages/AdminDashboard";
import OwnerDashboard from "./pages/OwnerDashboard";
import LedgerView from "./pages/LedgerView";
import PayoutManagement from "./pages/PayoutManagement";
import MarketerDashboard from "./pages/MarketerDashboard";
import ReportsPage from "./pages/ReportsPage";
import TrialControl from "./pages/TrialControl";
import { ProtectedRoute } from "./components/ProtectedRoute";

function Router() {
  return (
    <Switch>
      <Route path={"/"}>
        <ErrorBoundary><Home /></ErrorBoundary>
      </Route>
      <Route path={"/orders"}>
        <ErrorBoundary><Orders /></ErrorBoundary>
      </Route>
      <Route path={"/orders/:sessionId"}>
        <ErrorBoundary><Orders /></ErrorBoundary>
      </Route>
      <Route path={"/order-status/:orderId"}>
        <ErrorBoundary><OrderStatus /></ErrorBoundary>
      </Route>

      {/* Protected Routes */}
      <ProtectedRoute 
        path="/owner" 
        component={OwnerDashboard} 
        allowedRoles={['owner']} 
      />
      
      <ProtectedRoute 
        path="/admin" 
        component={AdminDashboard} 
        allowedRoles={['cafe_admin', 'manager']} 
      />

      <ProtectedRoute 
        path="/waiter" 
        component={WaiterBoard} 
        allowedRoles={['waiter']} 
      />

      <ProtectedRoute 
        path="/kitchen" 
        component={KitchenKDS} 
        allowedRoles={['kitchen']} 
      />

      <ProtectedRoute 
        path="/marketer" 
        component={MarketerDashboard} 
        allowedRoles={['marketer']} 
      />

      <ProtectedRoute 
        path="/ledger" 
        component={LedgerView} 
        allowedRoles={['owner', 'cafe_admin']} 
      />

      <ProtectedRoute 
        path="/payouts" 
        component={PayoutManagement} 
        allowedRoles={['owner']} 
      />

      <ProtectedRoute 
        path="/reports" 
        component={ReportsPage} 
        allowedRoles={['owner', 'cafe_admin', 'manager']} 
      />

      <ProtectedRoute 
        path="/trial-control" 
        component={TrialControl} 
        allowedRoles={['owner']} 
      />

      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="dark"
      >
        <AuthProvider>
          <MockStateProvider>
            <TooltipProvider>
              <Toaster />
              <Router />
            </TooltipProvider>
          </MockStateProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
