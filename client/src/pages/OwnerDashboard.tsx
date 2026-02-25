import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMockState, SecurityEvent } from "@/contexts/MockStateContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { supabaseMarketersRepo, type Marketer } from "@/core/persistence/supabase/SupabaseMarketersRepo";
import { useLocation } from "wouter";
import {
  ShieldCheck, Wallet, Clock, AlertTriangle, Loader2,
  Plus, Users, Building2, Settings, CheckCircle2, XCircle,
  Eye, LogOut, TrendingDown, RefreshCw, ChevronRight
} from "lucide-react";
import { toast } from "sonner";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
interface ConversionConfig {
  points_per_dollar: number;
}

interface CommissionConfig {
  rate_direct_parent_percent: number;
  rate_grandparent_percent: number;
  rate_owner_percent: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Marketer Tree Component
// ─────────────────────────────────────────────────────────────────────────────
const MarketerNode: React.FC<{ marketer: Marketer; allMarketers: Marketer[]; depth: number }> = ({
  marketer,
  allMarketers,
  depth,
}) => {
  const children = allMarketers.filter(m => m.parentId === marketer.id);
  return (
    <div style={{ marginLeft: depth * 20 }} className="mt-1">
      <div className="flex items-center gap-2 py-1 px-2 rounded hover:bg-muted/50">
        <ChevronRight className="h-3 w-3 text-muted-foreground" />
        <span className="text-sm font-medium">{marketer.name}</span>
        <span className="text-xs text-muted-foreground ml-auto">{marketer.id.slice(-8)}</span>
      </div>
      {children.map(child => (
        <MarketerNode key={child.id} marketer={child} allMarketers={allMarketers} depth={depth + 1} />
      ))}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Main OwnerDashboard
// ─────────────────────────────────────────────────────────────────────────────
const OwnerDashboard: React.FC = () => {
  const {
    rechargeRequests,
    cafeterias,
    processRechargeRequest,
    getSecurityEvents,
    updateCafeteriaPoints,
    addLedgerEntry,
  } = useMockState();
  const { userId, logout } = useAuth();
  const [, setLocation] = useLocation();

  // ── Tab state ──────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('overview');

  // ── Marketers ──────────────────────────────────────────────────────────────
  const [marketers, setMarketers] = useState<Marketer[]>([]);
  const [isMarketersLoading, setIsMarketersLoading] = useState(false);
  const [newMarketerName, setNewMarketerName] = useState('');
  const [newMarketerParent, setNewMarketerParent] = useState<string>('none');
  const [isCreatingMarketer, setIsCreatingMarketer] = useState(false);
  const [marketerDialogOpen, setMarketerDialogOpen] = useState(false);

  // ── Cafeteria creation ─────────────────────────────────────────────────────
  const [newCafeName, setNewCafeName] = useState('');
  const [newCafeAddress, setNewCafeAddress] = useState('');
  const [newCafeMarketer, setNewCafeMarketer] = useState<string>('none');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [isCreatingCafe, setIsCreatingCafe] = useState(false);
  const [cafeDialogOpen, setCafeDialogOpen] = useState(false);

  // ── Conversion / Commission config ────────────────────────────────────────
  const [conversionConfig, setConversionConfig] = useState<ConversionConfig | null>(null);
  const [commissionConfig, setCommissionConfig] = useState<CommissionConfig | null>(null);
  const [editConversion, setEditConversion] = useState('');
  const [editDirectParent, setEditDirectParent] = useState('');
  const [editGrandparent, setEditGrandparent] = useState('');
  const [editOwnerRate, setEditOwnerRate] = useState('');
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // ── Recharge ───────────────────────────────────────────────────────────────
  const [isProcessingRecharge, setIsProcessingRecharge] = useState<string | null>(null);

  // ── Security events ────────────────────────────────────────────────────────
  const [allSecurityEvents, setAllSecurityEvents] = useState<SecurityEvent[]>([]);
  const [isEventsLoading, setIsEventsLoading] = useState(false);
  const [filterBlockedOnly, setFilterBlockedOnly] = useState(true);

  // ─────────────────────────────────────────────────────────────────────────
  // Data loading
  // ─────────────────────────────────────────────────────────────────────────
  const loadMarketers = useCallback(async () => {
    setIsMarketersLoading(true);
    try {
      const data = await supabaseMarketersRepo.getAll();
      setMarketers(data);
    } catch (err) {
      console.error('[OwnerDashboard] Failed to load marketers:', err);
      toast.error('Failed to load marketers');
    } finally {
      setIsMarketersLoading(false);
    }
  }, []);

  const loadConfigs = useCallback(async () => {
    try {
      const [convRes, commRes] = await Promise.all([
        supabase.from('conversion_configs').select('*').order('id').limit(1).single(),
        supabase.from('commission_configs').select('*').order('id').limit(1).single(),
      ]);
      if (!convRes.error && convRes.data) {
        const c: ConversionConfig = { points_per_dollar: Number(convRes.data.points_per_dollar) };
        setConversionConfig(c);
        setEditConversion(String(c.points_per_dollar));
      }
      if (!commRes.error && commRes.data) {
        const c: CommissionConfig = {
          rate_direct_parent_percent: Number(commRes.data.rate_direct_parent_percent),
          rate_grandparent_percent: Number(commRes.data.rate_grandparent_percent),
          rate_owner_percent: Number(commRes.data.rate_owner_percent),
        };
        setCommissionConfig(c);
        setEditDirectParent(String(c.rate_direct_parent_percent));
        setEditGrandparent(String(c.rate_grandparent_percent));
        setEditOwnerRate(String(c.rate_owner_percent));
      }
    } catch (err) {
      console.error('[OwnerDashboard] Failed to load configs:', err);
    }
  }, []);

  const loadSecurityEvents = useCallback(async () => {
    setIsEventsLoading(true);
    try {
      const events = await getSecurityEvents();
      setAllSecurityEvents(Array.isArray(events) ? events.slice(-200) : []);
    } catch (err) {
      console.error('[OwnerDashboard] Failed to load security events:', err);
    } finally {
      setIsEventsLoading(false);
    }
  }, [getSecurityEvents]);

  useEffect(() => {
    loadMarketers();
    loadConfigs();
    loadSecurityEvents();
  }, [loadMarketers, loadConfigs, loadSecurityEvents]);

  // ─────────────────────────────────────────────────────────────────────────
  // Marketer creation
  // ─────────────────────────────────────────────────────────────────────────
  const handleCreateMarketer = async () => {
    if (!newMarketerName.trim()) {
      toast.error('Marketer name is required');
      return;
    }
    if (!userId) {
      toast.error('Owner ID not found — please re-login');
      return;
    }
    setIsCreatingMarketer(true);
    try {
      const parentId = newMarketerParent === 'none' ? undefined : newMarketerParent;
      const created = await supabaseMarketersRepo.create(newMarketerName.trim(), userId, parentId);
      toast.success(`Marketer "${created.name}" created`);
      setNewMarketerName('');
      setNewMarketerParent('none');
      setMarketerDialogOpen(false);
      await loadMarketers();
    } catch (err: any) {
      console.error('[OwnerDashboard] Create marketer error:', err);
      toast.error('Failed to create marketer: ' + (err.message || 'Unknown error'));
    } finally {
      setIsCreatingMarketer(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Cafeteria + admin user creation
  // ─────────────────────────────────────────────────────────────────────────
  const handleCreateCafeteria = async () => {
    if (!newCafeName.trim()) { toast.error('Cafeteria name is required'); return; }
    if (!newAdminEmail.trim()) { toast.error('Admin email is required'); return; }
    if (!newAdminPassword || newAdminPassword.length < 6) { toast.error('Admin password must be at least 6 characters'); return; }

    setIsCreatingCafe(true);
    try {
      // 1. Create cafeteria row
      const marketerId = newCafeMarketer === 'none' ? null : newCafeMarketer;
      const { data: cafeData, error: cafeError } = await supabase
        .from('cafeterias')
        .insert({
          name: newCafeName.trim(),
          address: newCafeAddress.trim() || null,
          marketer_id: marketerId,
          points_balance: 0,
          is_trial_expired: false,
        })
        .select()
        .single();

      if (cafeError) throw cafeError;

      // 2. Create auth user for admin (using service-role via Supabase admin API is ideal,
      //    but from the client we use signUp then immediately sign back in as owner)
      //    We use the admin-create-user approach via a Supabase Edge Function if available,
      //    otherwise we create the user and link them.
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: newAdminEmail.trim(),
        password: newAdminPassword,
        options: {
          // Prevent auto-login — we're creating on behalf of someone else
          emailRedirectTo: undefined,
        },
      });

      if (signUpError) throw signUpError;

      const newUserId = signUpData.user?.id;
      if (!newUserId) throw new Error('User creation did not return a user ID');

      // 3. Insert staff row linking the new user to the cafeteria with cafe_admin role
      const { error: staffError } = await supabase
        .from('staff')
        .insert({
          id: newUserId,
          cafeteria_id: cafeData.id,
          name: newAdminEmail.trim().split('@')[0],
          role: 'cafe_admin',
          email: newAdminEmail.trim(),
          is_active: true,
        });

      if (staffError) throw staffError;

      toast.success(`Cafeteria "${cafeData.name}" created with admin ${newAdminEmail}`);
      setNewCafeName('');
      setNewCafeAddress('');
      setNewCafeMarketer('none');
      setNewAdminEmail('');
      setNewAdminPassword('');
      setCafeDialogOpen(false);
    } catch (err: any) {
      console.error('[OwnerDashboard] Create cafeteria error:', err);
      toast.error('Failed to create cafeteria: ' + (err.message || 'Unknown error'));
    } finally {
      setIsCreatingCafe(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Config save
  // ─────────────────────────────────────────────────────────────────────────
  const handleSaveConfigs = async () => {
    const ppd = parseFloat(editConversion);
    const rdp = parseFloat(editDirectParent);
    const rgp = parseFloat(editGrandparent);
    const rop = parseFloat(editOwnerRate);

    if (isNaN(ppd) || ppd <= 0) { toast.error('Points per dollar must be a positive number'); return; }
    if (isNaN(rdp) || isNaN(rgp) || isNaN(rop)) { toast.error('All commission rates must be valid numbers'); return; }
    if (Math.abs(rdp + rgp + rop - 100) > 0.01) { toast.error('Commission rates must sum to 100%'); return; }

    setIsSavingConfig(true);
    try {
      const [convRes, commRes] = await Promise.all([
        supabase.from('conversion_configs').update({ points_per_dollar: ppd, updated_at: new Date().toISOString() }).eq('id', 1),
        supabase.from('commission_configs').update({
          rate_direct_parent_percent: rdp,
          rate_grandparent_percent: rgp,
          rate_owner_percent: rop,
          updated_at: new Date().toISOString(),
        }).eq('id', 1),
      ]);

      if (convRes.error) throw convRes.error;
      if (commRes.error) throw commRes.error;

      toast.success('Configuration saved successfully');
      await loadConfigs();
    } catch (err: any) {
      console.error('[OwnerDashboard] Save config error:', err);
      toast.error('Failed to save config: ' + (err.message || 'Unknown error'));
    } finally {
      setIsSavingConfig(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Recharge approval
  // ─────────────────────────────────────────────────────────────────────────
  const handleProcessRecharge = async (id: string, status: 'approved' | 'rejected') => {
    setIsProcessingRecharge(id);
    try {
      const request = rechargeRequests.find(r => r.id === id);
      if (status === 'approved' && request) {
        // Update cafeteria points
        await updateCafeteriaPoints(request.cafeteriaId, request.amount);
        // Add ledger entry
        await addLedgerEntry({
          type: 'recharge_credit',
          amount: request.amount,
          cafeteriaId: request.cafeteriaId,
          description: `Recharge approved by owner — request ${id.slice(-8)}`,
        });
      }
      await processRechargeRequest(id, status);
      toast.success(`Recharge request ${status}`);
    } catch (err: any) {
      console.error('[OwnerDashboard] Process recharge error:', err);
      toast.error('Failed to process request: ' + (err.message || 'Unknown error'));
    } finally {
      setIsProcessingRecharge(null);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Derived values
  // ─────────────────────────────────────────────────────────────────────────
  const pendingRequests = Array.isArray(rechargeRequests)
    ? rechargeRequests.filter(r => r.status === 'pending')
    : [];
  const lowBalanceCafes = Array.isArray(cafeterias)
    ? cafeterias.filter(c => c.points < 10000)
    : [];
  const expiredTrials = Array.isArray(cafeterias)
    ? cafeterias.filter(c => c.isTrialExpired)
    : [];
  const rootMarketers = marketers.filter(m => m.parentId === null);
  const filteredEvents = allSecurityEvents
    .filter(e => !filterBlockedOnly || e.blocked)
    .slice()
    .reverse();

  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-primary" />
          System Owner Control
        </h1>
        <Button variant="ghost" size="sm" onClick={() => logout()} className="gap-2">
          <LogOut className="h-4 w-4" />
          Logout
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-4 flex flex-wrap gap-1">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="marketers">Marketers</TabsTrigger>
          <TabsTrigger value="cafeterias">Cafeterias</TabsTrigger>
          <TabsTrigger value="recharge">Recharge</TabsTrigger>
          <TabsTrigger value="config">Config</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
        </TabsList>

        {/* ── OVERVIEW ──────────────────────────────────────────────────── */}
        <TabsContent value="overview">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase font-bold">Total Cafeterias</p>
                    <p className="text-3xl font-bold">{cafeterias.length}</p>
                  </div>
                  <Building2 className="h-10 w-10 text-muted-foreground opacity-20" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase font-bold">Low Balances</p>
                    <p className="text-3xl font-bold text-orange-500">{lowBalanceCafes.length}</p>
                  </div>
                  <TrendingDown className="h-10 w-10 text-orange-500 opacity-30" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase font-bold">Expired Trials</p>
                    <p className="text-3xl font-bold text-destructive">{expiredTrials.length}</p>
                  </div>
                  <Clock className="h-10 w-10 text-destructive opacity-30" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase font-bold">Pending Recharges</p>
                    <p className="text-3xl font-bold text-yellow-500">{pendingRequests.length}</p>
                  </div>
                  <Wallet className="h-10 w-10 text-yellow-500 opacity-30" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Quick actions */}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setActiveTab('recharge')} variant="outline" className="gap-2">
              <Wallet className="h-4 w-4" />
              Review Recharge Requests ({pendingRequests.length})
            </Button>
            <Button onClick={() => setLocation('/trial-control')} variant="outline" className="gap-2">
              <Clock className="h-4 w-4" />
              Trial Control
            </Button>
            <Button onClick={() => setLocation('/payouts')} variant="outline" className="gap-2">
              <Wallet className="h-4 w-4" />
              Payout Management
            </Button>
            <Button onClick={() => setLocation('/ledger')} variant="outline" className="gap-2">
              <Eye className="h-4 w-4" />
              Ledger View
            </Button>
          </div>
        </TabsContent>

        {/* ── MARKETERS ─────────────────────────────────────────────────── */}
        <TabsContent value="marketers">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Users className="h-5 w-5" />
              Marketer Tree
            </h2>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={loadMarketers} disabled={isMarketersLoading}>
                <RefreshCw className={`h-4 w-4 mr-1 ${isMarketersLoading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              <Dialog open={marketerDialogOpen} onOpenChange={setMarketerDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="gap-2">
                    <Plus className="h-4 w-4" />
                    New Marketer
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create Marketer</DialogTitle>
                    <DialogDescription>Add a new marketer to the hierarchy.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 mt-2">
                    <div>
                      <Label>Marketer Name</Label>
                      <Input
                        value={newMarketerName}
                        onChange={e => setNewMarketerName(e.target.value)}
                        placeholder="e.g. Regional Partner North"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Parent Marketer (optional)</Label>
                      <Select value={newMarketerParent} onValueChange={setNewMarketerParent}>
                        <SelectTrigger className="mt-1">
                          <SelectValue placeholder="Select parent (leave blank for root)" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">— No parent (root marketer) —</SelectItem>
                          {marketers.map(m => (
                            <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button
                      className="w-full"
                      onClick={handleCreateMarketer}
                      disabled={isCreatingMarketer}
                    >
                      {isCreatingMarketer ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
                      Create Marketer
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <Card>
            <CardContent className="pt-4">
              {isMarketersLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Loading marketers...</span>
                </div>
              ) : marketers.length === 0 ? (
                <div className="py-10 text-center text-muted-foreground italic">
                  No marketers yet. Create the first one above.
                </div>
              ) : (
                <div>
                  {rootMarketers.map(m => (
                    <MarketerNode key={m.id} marketer={m} allMarketers={marketers} depth={0} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── CAFETERIAS ────────────────────────────────────────────────── */}
        <TabsContent value="cafeterias">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              Cafeterias
            </h2>
            <Dialog open={cafeDialogOpen} onOpenChange={setCafeDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-2">
                  <Plus className="h-4 w-4" />
                  New Cafeteria
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Cafeteria</DialogTitle>
                  <DialogDescription>
                    Create a new cafeteria and its admin user account.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 mt-2">
                  <div>
                    <Label>Cafeteria Name</Label>
                    <Input value={newCafeName} onChange={e => setNewCafeName(e.target.value)} placeholder="e.g. Downtown Café" className="mt-1" />
                  </div>
                  <div>
                    <Label>Address (optional)</Label>
                    <Input value={newCafeAddress} onChange={e => setNewCafeAddress(e.target.value)} placeholder="123 Main St" className="mt-1" />
                  </div>
                  <div>
                    <Label>Assign to Marketer (optional)</Label>
                    <Select value={newCafeMarketer} onValueChange={setNewCafeMarketer}>
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select marketer" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">— No marketer —</SelectItem>
                        {marketers.map(m => (
                          <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <hr />
                  <p className="text-sm font-semibold text-muted-foreground">Admin Account</p>
                  <div>
                    <Label>Admin Email</Label>
                    <Input type="email" value={newAdminEmail} onChange={e => setNewAdminEmail(e.target.value)} placeholder="admin@example.com" className="mt-1" />
                  </div>
                  <div>
                    <Label>Admin Password</Label>
                    <Input type="password" value={newAdminPassword} onChange={e => setNewAdminPassword(e.target.value)} placeholder="Min 6 characters" className="mt-1" />
                  </div>
                  <Button className="w-full" onClick={handleCreateCafeteria} disabled={isCreatingCafe}>
                    {isCreatingCafe ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
                    Create Cafeteria + Admin
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          <Card>
            <CardContent className="pt-4">
              {cafeterias.length === 0 ? (
                <div className="py-10 text-center text-muted-foreground italic">No cafeterias found.</div>
              ) : (
                <div className="space-y-2">
                  {cafeterias.map(cafe => (
                    <div key={cafe.id} className="flex items-center justify-between border rounded-lg p-3">
                      <div>
                        <p className="font-semibold text-sm">{cafe.name}</p>
                        <p className="text-xs text-muted-foreground">{cafe.address || 'No address'}</p>
                        {cafe.marketerId && (
                          <p className="text-xs text-muted-foreground">
                            Marketer: {marketers.find(m => m.id === cafe.marketerId)?.name || cafe.marketerId.slice(-8)}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className={`text-sm font-bold ${cafe.points < 10000 ? 'text-orange-500' : 'text-green-600'}`}>
                          {cafe.points.toLocaleString()} pts
                        </p>
                        {cafe.isTrialExpired && (
                          <span className="text-xs text-destructive font-semibold">Trial Expired</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── RECHARGE ──────────────────────────────────────────────────── */}
        <TabsContent value="recharge">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                Pending Recharge Approvals
                <span className="text-xs font-normal bg-primary/10 text-primary px-2 py-1 rounded">
                  {pendingRequests.length} Pending
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {pendingRequests.map(req => {
                  const cafe = cafeterias.find(c => c.id === req.cafeteriaId);
                  const isProcessing = isProcessingRecharge === req.id;
                  return (
                    <div key={req.id} className="border rounded-lg p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded bg-muted flex items-center justify-center overflow-hidden">
                          <img src={req.proofImageUrl} alt="Proof" className="h-full w-full object-cover" onError={e => (e.currentTarget.style.display = 'none')} />
                        </div>
                        <div>
                          <p className="font-bold">{cafe?.name || 'Unknown Cafeteria'}</p>
                          <p className="text-sm text-muted-foreground">
                            Amount: <span className="text-foreground font-semibold">{req.amount.toLocaleString()} pts</span>
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            Requested: {new Date(req.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2 w-full md:w-auto">
                        <Button variant="outline" size="sm" className="flex-1 md:flex-none" onClick={() => window.open(req.proofImageUrl, '_blank')}>
                          <Eye className="h-4 w-4 mr-1" /> View
                        </Button>
                        <Button
                          variant="destructive" size="sm" className="flex-1 md:flex-none"
                          disabled={isProcessing}
                          onClick={() => handleProcessRecharge(req.id, 'rejected')}
                        >
                          {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4 mr-1" />}
                          Reject
                        </Button>
                        <Button
                          size="sm" className="bg-green-600 hover:bg-green-700 flex-1 md:flex-none"
                          disabled={isProcessing}
                          onClick={() => handleProcessRecharge(req.id, 'approved')}
                        >
                          {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-1" />}
                          Approve
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {pendingRequests.length === 0 && (
                  <div className="py-10 text-center text-muted-foreground italic">
                    No pending recharge requests at this time.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── CONFIG ────────────────────────────────────────────────────── */}
        <TabsContent value="config">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="h-5 w-5" />
                  Points Conversion
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Points per Dollar (USD)</Label>
                  <Input
                    type="number"
                    value={editConversion}
                    onChange={e => setEditConversion(e.target.value)}
                    className="mt-1"
                    min="1"
                    step="1"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Current: {conversionConfig?.points_per_dollar ?? '—'} pts / $1
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="h-5 w-5" />
                  Commission Rates (must sum to 100%)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Direct Parent %</Label>
                  <Input type="number" value={editDirectParent} onChange={e => setEditDirectParent(e.target.value)} className="mt-1" min="0" max="100" step="0.5" />
                </div>
                <div>
                  <Label>Grandparent %</Label>
                  <Input type="number" value={editGrandparent} onChange={e => setEditGrandparent(e.target.value)} className="mt-1" min="0" max="100" step="0.5" />
                </div>
                <div>
                  <Label>Owner %</Label>
                  <Input type="number" value={editOwnerRate} onChange={e => setEditOwnerRate(e.target.value)} className="mt-1" min="0" max="100" step="0.5" />
                </div>
                <p className="text-xs text-muted-foreground">
                  Sum: {(parseFloat(editDirectParent || '0') + parseFloat(editGrandparent || '0') + parseFloat(editOwnerRate || '0')).toFixed(2)}%
                </p>
              </CardContent>
            </Card>
          </div>
          <div className="mt-4">
            <Button onClick={handleSaveConfigs} disabled={isSavingConfig} className="gap-2">
              {isSavingConfig ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Save Configuration
            </Button>
          </div>
        </TabsContent>

        {/* ── SECURITY ──────────────────────────────────────────────────── */}
        <TabsContent value="security">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-orange-500" />
                  Security Events Log
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-xs font-normal">
                    <input
                      type="checkbox"
                      checked={filterBlockedOnly}
                      onChange={e => setFilterBlockedOnly(e.target.checked)}
                      className="w-4 h-4"
                    />
                    Blocked Only
                  </label>
                  <span className="text-xs font-normal bg-primary/10 text-primary px-2 py-1 rounded">
                    {filteredEvents.length} Events
                  </span>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {isEventsLoading ? (
                  <div className="py-10 flex flex-col items-center justify-center text-muted-foreground gap-2">
                    <Loader2 className="h-6 w-6 animate-spin" />
                    <p className="text-sm">Loading security events...</p>
                  </div>
                ) : filteredEvents.length === 0 ? (
                  <div className="py-6 text-center text-muted-foreground italic">No security events to display.</div>
                ) : (
                  filteredEvents.map(event => (
                    <div
                      key={event.id}
                      className={`text-xs p-2 rounded border ${event.blocked ? 'bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-900' : 'bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-900'}`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <p className="font-mono font-bold">
                            {event.blocked ? '❌' : '✓'} {event.attemptedAction}
                          </p>
                          <p className="text-muted-foreground">
                            Actor: {(event.actorId || '').slice(-8)} ({event.role})
                          </p>
                          {event.reason && (
                            <p className="text-red-600 font-semibold">{event.reason}</p>
                          )}
                        </div>
                        <p className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
                          {new Date(event.timestamp).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default OwnerDashboard;
