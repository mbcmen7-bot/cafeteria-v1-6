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

export function ProtectedRoute({
  path,
  component: Component,
  allowedRoles,
}: ProtectedRouteProps) {
  const { isLoggedIn, role, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    // Only redirect once auth has fully resolved (not loading, role is determined)
    if (!isLoading) {
      if (!isLoggedIn) {
        toast.error("Please login to access this page");
        setLocation("/");
      } else if (role !== null && !allowedRoles.includes(role)) {
        // Role is resolved and is NOT in the allowed list — block access
        toast.error(`Access denied: your role (${role}) cannot access this page`);
        setLocation("/");
      }
      // If role is null but user is logged in: still loading profile — wait
    }
  }, [isLoggedIn, role, isLoading, allowedRoles, setLocation]);

  // Show spinner while auth is loading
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
