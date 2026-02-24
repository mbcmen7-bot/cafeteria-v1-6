# Role System Audit Findings

## Issues Found

### 1. Cross-Dashboard Navigation Bugs
- `MarketerDashboard.tsx` line 76: Back button navigates to `/admin` — WRONG (marketer is not admin)
- `LedgerView.tsx` line 16: Back button navigates to `/admin` — WRONG for owner role (owner can also access /ledger)

### 2. Missing Owner Modules (Task 2)
- No Marketer Tree creation UI
- No Cafeteria Creation flow with admin user creation
- No Conversion/Commission Settings UI (only mock data)
- Recharge workflow exists but uses MockState, not real Supabase data
- Monitoring dashboard is basic (no low-balance alerts, expired trials count, pending recharge count)

### 3. Missing Database Tables (Task 3)
- `marketers` table does not exist
- `conversion_config` table does not exist (currently stored in `configs` key-value)
- `commission_config` table does not exist (currently stored in `configs` key-value)
- `support_tickets` table does not exist

### 4. RLS Gaps
- No RLS on `marketers` table (doesn't exist yet)
- Owner needs to see all cafeterias, marketers, ledger entries
- Marketer needs to see only their subtree

### 5. ProtectedRoute Bug
- When `role` is null (still loading), the condition `role && !allowedRoles.includes(role)` is falsy
  so the component renders briefly before redirect — this can cause a flash of unauthorized content

### 6. Vercel env var `VITE_USE_SUPABASE` not in vercel.json
- The `vercel.json` only has `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
- Missing `VITE_USE_SUPABASE=true` which means Supabase repos won't be used in production

### 7. MarketerDashboard uses hardcoded CURRENT_MARKETER_ID
- `const CURRENT_MARKETER_ID = 'marketer-001'` — should use auth context
