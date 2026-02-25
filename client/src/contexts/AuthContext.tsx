import React, { createContext, useContext, useEffect, useRef, useState } from "react";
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

/**
 * Role priority order: higher index = higher priority.
 * When multiple staff rows match the same auth user, the highest-priority role wins.
 */
const ROLE_PRIORITY: AppRole[] = [
  'customer',
  'kitchen',
  'waiter',
  'marketer',
  'manager',
  'cafe_admin',
  'owner',
];

function pickHighestRole(rows: StaffRow[]): StaffRow {
  return rows.reduce((best, current) => {
    const bestIdx = ROLE_PRIORITY.indexOf(best.role);
    const currIdx = ROLE_PRIORITY.indexOf(current.role);
    return currIdx > bestIdx ? current : best;
  });
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [guestSessionId, setGuestSessionId] = useState<string>("");
  // Start as true — only flip to false once initAuth has fully completed.
  const [isLoading, setIsLoading] = useState(true);

  /**
   * Guard: track whether the initial session check has completed.
   * The onAuthStateChange listener must NOT clear isLoading until after
   * initAuth has run (to avoid the race where the listener fires first
   * with an incomplete state and prematurely sets isLoading=false).
   */
  const initDoneRef = useRef(false);

  /**
   * Fetch the user's role from the `staff` table using their auth user ID.
   * Priority lookup order:
   *   1. All rows where staff.id = auth uid (owner row uses auth.users.id as PK)
   *   2. All active rows where staff.email = user email
   * If multiple rows match, the highest-priority role wins (owner > cafe_admin > … > customer).
   * This is the single authoritative source of role truth.
   */
  const fetchProfile = async (uid: string, email?: string | null): Promise<void> => {
    try {
      // Primary lookup: all staff rows by id (UUID matches auth.users.id for owner row)
      const { data: byId, error: idError } = await supabase
        .from('staff')
        .select('*')
        .eq('id', uid);

      const idRows: StaffRow[] = (!idError && Array.isArray(byId)) ? byId : [];

      // Secondary lookup: all active staff rows by email (for non-owner staff)
      let emailRows: StaffRow[] = [];
      const lookupEmail = email ?? null;
      if (lookupEmail) {
        const { data: byEmail, error: emailError } = await supabase
          .from('staff')
          .select('*')
          .eq('email', lookupEmail)
          .eq('is_active', true);

        emailRows = (!emailError && Array.isArray(byEmail)) ? byEmail : [];
      }

      // Merge, deduplicate by id, then pick highest-priority role
      const allRows = [...idRows];
      for (const row of emailRows) {
        if (!allRows.find(r => r.id === row.id)) {
          allRows.push(row);
        }
      }

      if (allRows.length === 0) {
        // No staff row found — leave role as null (do NOT default to customer)
        console.warn(`[AuthContext] No staff row found for uid=${uid}. Role left as null.`);
        setProfile(null);
        setRole(null);
        return;
      }

      const staffRow = pickHighestRole(allRows);
      const mappedProfile: Profile = {
        id: uid, // always use the auth uid as the profile id
        email: staffRow.email || lookupEmail || '',
        role: staffRow.role,
        cafeteria_id: staffRow.cafeteria_id,
        created_at: staffRow.created_at,
        updated_at: staffRow.updated_at,
      };
      setProfile(mappedProfile);
      setRole(staffRow.role);
      console.log(
        `[AuthContext] Role resolved from ${allRows.length} staff row(s): ${staffRow.role}`,
        allRows.map(r => `${r.role}(id=${r.id.slice(-6)})`)
      );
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

    /**
     * initAuth: checks the current session on mount.
     * This is the ONLY place that sets isLoading=false for the initial load.
     * The onAuthStateChange listener will NOT set isLoading=false until after
     * initAuth completes (guarded by initDoneRef).
     */
    const initAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          setAuthToken(session.access_token);
          setUserId(session.user.id);
          setUserEmail(session.user.email ?? null);
          // Await full profile resolution before clearing isLoading
          await fetchProfile(session.user.id, session.user.email);
        }
      } catch (err) {
        console.error("[AuthContext] Error initializing auth:", err);
      } finally {
        // Mark init as done and release the loading gate
        initDoneRef.current = true;
        setIsLoading(false);
      }
    };

    initAuth();

    /**
     * Listen for auth state changes (sign-in, sign-out, token refresh).
     * IMPORTANT: Do NOT set isLoading=false here during the initial SIGNED_IN
     * event that fires synchronously on mount — initAuth handles that.
     * Only update state for subsequent events (token refresh, sign-out, etc.).
     */
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session) {
        setAuthToken(session.access_token);
        setUserId(session.user.id);
        setUserEmail(session.user.email ?? null);

        if (initDoneRef.current) {
          // Subsequent sign-in / token refresh after initial load
          await fetchProfile(session.user.id, session.user.email);
        }
        // If initDoneRef is false, initAuth is still running — don't interfere
      } else {
        // Session removed — clear all state immediately
        clearAuthState();
        if (initDoneRef.current) {
          // Already past initial load; keep isLoading false
          setIsLoading(false);
        }
      }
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
      await fetchProfile(userId, userEmail);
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
