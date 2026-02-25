import React, { useEffect } from "react";
import { Route, useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { AppRole } from "@/lib/supabase";
import { toast } from "sonner";

interface ProtectedRouteProps {
  path: string;
  component: React.ComponentType<any>;
  allowedRoles: AppRole[];
}

/**
 * Map each role to its home dashboard path.
 * Used to redirect users who land on the wrong route.
 */
function roleDashboard(role: AppRole): string {
  switch (role) {
    case 'owner':     return '/owner';
    case 'marketer':  return '/marketer';
    case 'cafe_admin':
    case 'manager':   return '/admin';
    case 'waiter':    return '/waiter';
    case 'kitchen':   return '/kitchen';
    case 'customer':
    default:          return '/';
  }
}

export function ProtectedRoute({
  path,
  component: Component,
  allowedRoles,
}: ProtectedRouteProps) {
  const { isLoggedIn, role, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    // Only act once auth has fully resolved (isLoading=false AND role is determined)
    if (isLoading) return;

    if (!isLoggedIn) {
      toast.error("Please login to access this page");
      setLocation("/");
      return;
    }

    // role is null means logged in but no staff row found — redirect to home
    if (role === null) {
      toast.error("Your account has no assigned role. Please contact support.");
      setLocation("/");
      return;
    }

    if (!allowedRoles.includes(role)) {
      // Role is resolved and is NOT in the allowed list — redirect to correct dashboard
      toast.error(`Access denied: your role (${role}) cannot access this page`);
      setLocation(roleDashboard(role));
    }
  }, [isLoggedIn, role, isLoading, path]);

  // ── Render logic ──────────────────────────────────────────────────────────

  // Show spinner while auth is loading (prevents any flash of content)
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Not logged in — render nothing (redirect handled in useEffect)
  if (!isLoggedIn) {
    return null;
  }

  // Logged in but role not yet resolved — show spinner (prevents flash)
  if (role === null) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Role resolved but not allowed — render nothing (redirect handled in useEffect)
  if (!allowedRoles.includes(role)) {
    return null;
  }

  return (
    <Route path={path}>
      {(params) => <Component {...params} />}
    </Route>
  );
}
