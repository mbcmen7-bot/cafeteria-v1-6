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
    if (!isLoading) {
      if (!isLoggedIn) {
        toast.error("Please login to access this page");
        setLocation("/");
      } else if (role && !allowedRoles.includes(role)) {
        toast.error(`Access denied: ${role} cannot access this page`);
        setLocation("/");
      }
    }
  }, [isLoggedIn, role, isLoading, allowedRoles, setLocation]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!isLoggedIn || (role && !allowedRoles.includes(role))) {
    return null;
  }

  return (
    <Route path={path}>
      {(params) => <Component {...params} />}
    </Route>
  );
}
