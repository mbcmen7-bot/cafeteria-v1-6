import React, { createContext, useContext, useEffect, useState } from "react";
import { nanoid } from "nanoid";
import { supabase, type AppRole } from "@/lib/supabase";
import { toast } from "sonner";

// Staff row shape from the `staff` table (used for role resolution)
interface StaffRow {
  id: string;
  cafeteria_id: string;
  name: string;
  role: AppRole;
  email: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// Profile type exposed via context (mapped from staff row)
export interface Profile {
  id: string;
  email: string;
  role: AppRole;
  cafeteria_id?: string;
  created_at: string;
  updated_at: string;
}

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
   * Fetch the user's role from the `staff` table using their auth user ID.
   * The staff table uses the auth.users UUID as the primary key for the owner row.
   * Falls back to email lookup for non-owner staff.
   * This is the single authoritative source of role truth.
   */
  const fetchProfile = async (uid: string): Promise<void> => {
    try {
      // Primary lookup: staff table by id (UUID matches auth.users.id for owner)
      const { data, error } = await supabase
        .from('staff')
        .select('*')
        .eq('id', uid)
        .single();

      if (!error && data) {
        const staffRow = data as StaffRow;
        const mappedProfile: Profile = {
          id: staffRow.id,
          email: staffRow.email || '',
          role: staffRow.role,
          cafeteria_id: staffRow.cafeteria_id,
          created_at: staffRow.created_at,
          updated_at: staffRow.updated_at,
        };
        setProfile(mappedProfile);
        setRole(staffRow.role);
        console.log(`[AuthContext] Role resolved from staff table by id: ${staffRow.role}`);
        return;
      }

      // If not found by id, try email lookup (for non-owner staff)
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email) {
        const { data: staffByEmail, error: emailError } = await supabase
          .from('staff')
          .select('*')
          .eq('email', user.email)
          .eq('is_active', true)
          .single();

        if (!emailError && staffByEmail) {
          const staffRow = staffByEmail as StaffRow;
          const mappedProfile: Profile = {
            id: uid,
            email: staffRow.email || user.email,
            role: staffRow.role,
            cafeteria_id: staffRow.cafeteria_id,
            created_at: staffRow.created_at,
            updated_at: staffRow.updated_at,
          };
          setProfile(mappedProfile);
          setRole(staffRow.role);
          console.log(`[AuthContext] Role resolved from staff table by email: ${staffRow.role}`);
          return;
        }
      }

      // No staff row found — leave role as null (do NOT default to customer)
      console.warn(`[AuthContext] No staff row found for uid=${uid}. Role left as null.`);
      setProfile(null);
      setRole(null);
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
      // 1. Sign out from Supabase first
      const { error } = await supabase.auth.signOut();
      
      // 2. Clear local storage items that might hold session data
      localStorage.removeItem("supabase.auth.token");
      
      // 3. Clear state
      clearAuthState();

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
      // 4. Force full page reload to "/" to ensure all state and caches are cleared
      window.location.replace("/");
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
