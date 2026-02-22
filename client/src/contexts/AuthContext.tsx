import React, { createContext, useContext, useEffect, useState } from "react";
import { nanoid } from "nanoid";
import { supabase, type Profile, type AppRole } from "@/lib/supabase";
import { toast } from "sonner";

interface AuthContextType {
  authToken: string | null;
  userId: string | null;
  userEmail: string | null;
  role: AppRole | null;
  profile: Profile | null;
  guestSessionId: string;
  isLoggedIn: boolean;
  isLoading: boolean;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [guestSessionId, setGuestSessionId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);

  /**
   * Fetch the user's profile from Supabase and resolve their role.
   * This is the single authoritative source of role truth — no fallback
   * to 'customer' unless the DB explicitly returns that role.
   */
  const fetchProfile = async (uid: string): Promise<void> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .single();

      if (error) {
        console.error("[AuthContext] Error fetching profile:", error);
        // Do NOT set a fallback role — leave role as null if profile fetch fails.
        // This prevents owner from being routed to customer view.
        setProfile(null);
        setRole(null);
        return;
      }

      if (data) {
        const typedProfile = data as Profile;
        setProfile(typedProfile);
        // Only set role if it is explicitly present in the profile
        if (typedProfile.role) {
          setRole(typedProfile.role);
        } else {
          setRole(null);
        }
      }
    } catch (err) {
      console.error("[AuthContext] Unexpected error fetching profile:", err);
      setProfile(null);
      setRole(null);
    }
  };

  /**
   * Clear all authentication state. Used by both logout and the
   * onAuthStateChange handler when the session is removed.
   */
  const clearAuthState = () => {
    setAuthToken(null);
    setUserId(null);
    setUserEmail(null);
    setRole(null);
    setProfile(null);
  };

  useEffect(() => {
    // Initialize guest session ID
    const stored = localStorage.getItem("guestSessionId");
    if (stored) {
      setGuestSessionId(stored);
    } else {
      const newId = nanoid();
      localStorage.setItem("guestSessionId", newId);
      setGuestSessionId(newId);
    }

    // Check current session on mount
    const initAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          setAuthToken(session.access_token);
          setUserId(session.user.id);
          setUserEmail(session.user.email ?? null);
          await fetchProfile(session.user.id);
        }
      } catch (err) {
        console.error("[AuthContext] Error initializing auth:", err);
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();

    // Listen for auth state changes (sign-in, sign-out, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session) {
        setAuthToken(session.access_token);
        setUserId(session.user.id);
        setUserEmail(session.user.email ?? null);
        // Always re-fetch profile on auth state change to ensure role is current
        await fetchProfile(session.user.id);
      } else {
        // Session removed — clear all state immediately
        clearAuthState();
      }
      setIsLoading(false);
    });

    return () => { subscription.unsubscribe(); };
  }, []);

  /**
   * Logout: await signOut, clear all local state, then force a full page
   * redirect to "/" to ensure no stale state remains in memory.
   */
  const logout = async (): Promise<void> => {
    try {
      // Clear local state first to prevent any race conditions
      clearAuthState();
      // Then sign out from Supabase
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error("[AuthContext] Logout error:", error);
        toast.error("Error signing out: " + error.message);
      } else {
        toast.success("Logged out successfully");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("[AuthContext] Unexpected logout error:", err);
      toast.error("Error logging out: " + message);
    } finally {
      // Force full page reload to "/" to clear all in-memory state
      window.location.href = "/";
    }
  };

  const refreshProfile = async (): Promise<void> => {
    if (userId) {
      await fetchProfile(userId);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        authToken,
        userId,
        userEmail,
        role,
        profile,
        guestSessionId,
        isLoggedIn: !!authToken,
        isLoading,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
