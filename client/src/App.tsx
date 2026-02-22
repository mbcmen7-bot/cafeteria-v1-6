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
      <Route path={"/waiter"}>
        <ErrorBoundary><WaiterBoard /></ErrorBoundary>
      </Route>
      <Route path={"/kitchen"}>
        <ErrorBoundary><KitchenKDS /></ErrorBoundary>
      </Route>
      <Route path={"/admin"}>
        <ErrorBoundary><AdminDashboard /></ErrorBoundary>
      </Route>
      <Route path={"/owner"}>
        <ErrorBoundary><OwnerDashboard /></ErrorBoundary>
      </Route>
      <Route path={"/ledger"}>
        <ErrorBoundary><LedgerView /></ErrorBoundary>
      </Route>
      <Route path={"/payouts"}>
        <ErrorBoundary><PayoutManagement /></ErrorBoundary>
      </Route>
      <Route path={"/marketer"}>
        <ErrorBoundary><MarketerDashboard /></ErrorBoundary>
      </Route>
      <Route path={"/reports"}>
        <ErrorBoundary><ReportsPage /></ErrorBoundary>
      </Route>
      <Route path={"/trial-control"}>
        <ErrorBoundary><TrialControl /></ErrorBoundary>
      </Route>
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
