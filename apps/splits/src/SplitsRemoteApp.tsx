import * as React from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Info,
  Link2,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  SplitExpenseCategory,
  SplitType,
  type CreateSplitExpensePayload,
  type SplitGroupDetailItem,
  type SplitGroupSummaryItem,
  type SplitInvitePreviewItem,
} from '@ridersclub/types';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Loading,
} from '@ridersclub/ui';

const API_BASE_URL =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL) ||
  'http://localhost:4000/api/v1';

function getStoredAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return (
      window.localStorage.getItem('ridersclub:access_token') ??
      window.localStorage.getItem('ridersclub_auth_token')
    );
  } catch {
    return null;
  }
}

function getCurrentUserIdFromStorage(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem('ridersclub:auth_user') ??
      window.localStorage.getItem('ridersclub_auth_user');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id?: string };
    return parsed?.id ?? null;
  } catch {
    return null;
  }
}

function formatMoney(amountCents: number, currency = 'INR'): string {
  const value = amountCents / 100;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function extractInviteCodeFromPathname(pathname: string): string | null {
  const match = pathname.match(/\/(?:splits\/)?join\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

const CATEGORY_LABELS: Record<SplitExpenseCategory, string> = {
  [SplitExpenseCategory.FUEL]: 'Fuel',
  [SplitExpenseCategory.FOOD]: 'Food & Drinks',
  [SplitExpenseCategory.LODGING]: 'Lodging',
  [SplitExpenseCategory.TOLLS]: 'Tolls & Permits',
  [SplitExpenseCategory.REPAIRS]: 'Repairs',
  [SplitExpenseCategory.OTHER]: 'Other',
};

export function SplitsRemoteApp(): React.JSX.Element {
  const [groups, setGroups] = React.useState<SplitGroupSummaryItem[]>([]);
  const [selectedGroupId, setSelectedGroupId] = React.useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = React.useState<SplitGroupDetailItem | null>(null);

  const [inviteCodeFromUrl, setInviteCodeFromUrl] = React.useState<string | null>(() =>
    typeof window !== 'undefined' ? extractInviteCodeFromPathname(window.location.pathname) : null,
  );
  const [invitePreview, setInvitePreview] = React.useState<SplitInvitePreviewItem | null>(null);
  const [isLoadingInvite, setIsLoadingInvite] = React.useState(false);

  const [isLoadingList, setIsLoadingList] = React.useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isUnauthenticated, setIsUnauthenticated] = React.useState(false);

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = React.useState(false);
  const [showHeaderInfo, setShowHeaderInfo] = React.useState(false);

  // Create Group form state
  const [isCreateGroupOpen, setIsCreateGroupOpen] = React.useState(false);
  const [newGroupName, setNewGroupName] = React.useState('');
  const [newGroupDescription, setNewGroupDescription] = React.useState('');
  const [newGroupCurrency, setNewGroupCurrency] = React.useState('INR');

  // Add Expense form state
  const [isAddExpenseOpen, setIsAddExpenseOpen] = React.useState(false);
  const [expenseDesc, setExpenseDesc] = React.useState('');
  const [expenseAmountInput, setExpenseAmountInput] = React.useState('');
  const [expensePaidBy, setExpensePaidBy] = React.useState('');
  const [expenseCategory, setExpenseCategory] = React.useState<SplitExpenseCategory>(
    SplitExpenseCategory.FUEL,
  );
  const [expenseSplitType, setExpenseSplitType] = React.useState<SplitType>(SplitType.EQUAL);
  const [expenseNotes, setExpenseNotes] = React.useState('');
  const [equalParticipantIds, setEqualParticipantIds] = React.useState<string[]>([]);
  const [customShareInputs, setCustomShareInputs] = React.useState<Record<string, string>>({});

  const currentUserId = getCurrentUserIdFromStorage();

  const authFetch = React.useCallback(async (path: string, init?: RequestInit) => {
    const token = getStoredAccessToken();
    if (!token) {
      setIsUnauthenticated(true);
      throw new Error('Please sign in to access Splits.');
    }

    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init?.headers ?? {}),
      },
    });

    if (res.status === 401) {
      setIsUnauthenticated(true);
      throw new Error('Your session expired. Please sign in again.');
    }

    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
      const msg = Array.isArray(payload?.message)
        ? payload.message.join(', ')
        : payload?.message || `Request failed (${res.status})`;
      throw new Error(msg);
    }

    return res.json();
  }, []);

  const loadGroupDetail = React.useCallback(
    async (groupId: string) => {
      setIsLoadingDetail(true);
      setErrorMessage(null);
      try {
        const detail = (await authFetch(`/splits/groups/${groupId}`)) as SplitGroupDetailItem;
        setSelectedGroup(detail);
        setSelectedGroupId(detail.id);
        setEqualParticipantIds(detail.members.map((m) => m.userId));
        setExpensePaidBy((prev) =>
          detail.members.some((m) => m.userId === prev)
            ? prev
            : currentUserId && detail.members.some((m) => m.userId === currentUserId)
              ? currentUserId
              : detail.members[0]?.userId ?? '',
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load group details.');
      } finally {
        setIsLoadingDetail(false);
      }
    },
    [authFetch, currentUserId],
  );

  const loadGroups = React.useCallback(
    async (preferredGroupId?: string) => {
      setIsLoadingList(true);
      setErrorMessage(null);
      try {
        const data = (await authFetch('/splits/groups')) as SplitGroupSummaryItem[];
        setIsUnauthenticated(false);
        setGroups(data);
        const targetId = preferredGroupId ?? selectedGroupId ?? data[0]?.id ?? null;
        if (targetId && data.some((g) => g.id === targetId)) {
          await loadGroupDetail(targetId);
        } else {
          setSelectedGroupId(null);
          setSelectedGroup(null);
        }
      } catch (err) {
        if (!getStoredAccessToken()) {
          setIsUnauthenticated(true);
        } else {
          setErrorMessage(err instanceof Error ? err.message : 'Failed to load split groups.');
        }
      } finally {
        setIsLoadingList(false);
      }
    },
    [authFetch, loadGroupDetail, selectedGroupId],
  );

  // Initial load + invite preview if URL contains /splits/join/:code
  React.useEffect(() => {
    void loadGroups();
  }, []);

  React.useEffect(() => {
    if (!inviteCodeFromUrl) return;
    let active = true;
    setIsLoadingInvite(true);
    authFetch(`/splits/invites/${encodeURIComponent(inviteCodeFromUrl)}`)
      .then((preview) => {
        if (active) setInvitePreview(preview as SplitInvitePreviewItem);
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Invite link is invalid or expired.',
          );
        }
      })
      .finally(() => {
        if (active) setIsLoadingInvite(false);
      });

    return () => {
      active = false;
    };
  }, [inviteCodeFromUrl, authFetch]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const created = (await authFetch('/splits/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: newGroupName.trim(),
          description: newGroupDescription.trim() || undefined,
          currency: newGroupCurrency,
        }),
      })) as SplitGroupDetailItem;
      setNewGroupName('');
      setNewGroupDescription('');
      setIsCreateGroupOpen(false);
      setSuccessMessage(`Group "${created.name}" created. Share the invite link to add riders!`);
      await loadGroups(created.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not create group.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinInvite = async () => {
    if (!inviteCodeFromUrl) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const joined = (await authFetch(
        `/splits/invites/${encodeURIComponent(inviteCodeFromUrl)}/join`,
        { method: 'POST' },
      )) as SplitGroupDetailItem;
      setInvitePreview(null);
      setInviteCodeFromUrl(null);
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState({}, '', '/splits');
      }
      setSuccessMessage(`Joined "${joined.name}"!`);
      await loadGroups(joined.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not join group.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!selectedGroup || typeof window === 'undefined') return;
    const inviteUrl = `${window.location.origin}/splits/join/${selectedGroup.inviteCode}`;
    try {
      await navigator.clipboard?.writeText(inviteUrl);
      setCopiedInvite(true);
      setSuccessMessage('Invite link copied to clipboard!');
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setSuccessMessage(`Share this invite link: ${inviteUrl}`);
    }
  };

  const handleRegenerateInvite = async () => {
    if (!selectedGroup) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await authFetch(`/splits/groups/${selectedGroup.id}/regenerate-invite`, {
        method: 'POST',
      });
      await loadGroupDetail(selectedGroup.id);
      setSuccessMessage('Invite link regenerated. Previous link is now invalid.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not regenerate invite link.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup) return;
    const parsedAmount = Number.parseFloat(expenseAmountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage('Enter a valid positive expense amount.');
      return;
    }
    const amountCents = Math.round(parsedAmount * 100);

    const payload: CreateSplitExpensePayload = {
      description: expenseDesc.trim(),
      amountCents,
      paidByUserId: expensePaidBy || undefined,
      category: expenseCategory,
      splitType: expenseSplitType,
      notes: expenseNotes.trim() || undefined,
    };

    if (expenseSplitType === SplitType.EQUAL) {
      if (equalParticipantIds.length === 0) {
        setErrorMessage('Select at least one member to split this expense with.');
        return;
      }
      payload.participantUserIds = equalParticipantIds;
    } else if (expenseSplitType === SplitType.EXACT) {
      payload.shares = selectedGroup.members.map((m) => {
        const val = Number.parseFloat(customShareInputs[m.userId] || '0');
        return {
          userId: m.userId,
          amountCents: Math.round((Number.isFinite(val) ? val : 0) * 100),
        };
      });
    } else {
      payload.shares = selectedGroup.members.map((m) => {
        const val = Number.parseFloat(customShareInputs[m.userId] || '0');
        return {
          userId: m.userId,
          percentage: Number.isFinite(val) ? val : 0,
        };
      });
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const updated = (await authFetch(`/splits/groups/${selectedGroup.id}/expenses`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })) as SplitGroupDetailItem;
      setSelectedGroup(updated);
      setExpenseDesc('');
      setExpenseAmountInput('');
      setExpenseNotes('');
      setCustomShareInputs({});
      setIsAddExpenseOpen(false);
      setSuccessMessage('Expense added and balances updated.');
      await loadGroups(updated.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to add expense.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!selectedGroup) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const updated = (await authFetch(
        `/splits/groups/${selectedGroup.id}/expenses/${expenseId}`,
        { method: 'DELETE' },
      )) as SplitGroupDetailItem;
      setSelectedGroup(updated);
      setSuccessMessage('Expense removed.');
      await loadGroups(updated.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not delete expense.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSettleDebt = async (
    fromUserId: string,
    toUserId: string,
    amountCents: number,
  ) => {
    if (!selectedGroup) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const updated = (await authFetch(`/splits/groups/${selectedGroup.id}/settlements`, {
        method: 'POST',
        body: JSON.stringify({
          fromUserId,
          toUserId,
          amountCents,
          note: 'Settled via RidersClub Splits',
        }),
      })) as SplitGroupDetailItem;
      setSelectedGroup(updated);
      setSuccessMessage('Settlement recorded!');
      await loadGroups(updated.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not record settlement.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingList && groups.length === 0 && !inviteCodeFromUrl) {
    return <Loading label="Loading Splits..." />;
  }

  if (isUnauthenticated) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-primary-600" aria-hidden="true" />
            Splits — Group Ride Expense Sharing
          </CardTitle>
          <CardDescription>
            Sign in to your RidersClub account to create split groups, invite riding buddies via link, and track shared expenses.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={<Wallet className="h-6 w-6 text-primary-600" />}
            title="Authentication Required"
            description="Please sign in from Profile & Auth to manage your Splits groups or accept an invite link."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative rounded-2xl bg-gradient-to-r from-primary-900 via-primary-800 to-primary-700 px-5 py-4 pr-12 text-white shadow-md sm:px-6 sm:pr-14">
        <div className="absolute right-2.5 top-2.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Toggle page description"
            aria-expanded={showHeaderInfo}
            title="Page information"
            onClick={() => setShowHeaderInfo((prev) => !prev)}
            className="h-7 w-7 text-primary-100 hover:bg-white/15 hover:text-white"
          >
            <Info className="h-4 w-4" aria-hidden="true" />
          </Button>
          {showHeaderInfo && (
            <>
              <div
                className="fixed inset-0 z-40"
                aria-hidden="true"
                onClick={() => setShowHeaderInfo(false)}
              />
              <div
                role="dialog"
                aria-label="Page information"
                className="absolute right-0 top-full z-50 mt-1.5 w-72 rounded-xl border border-primary-200 bg-primary-50 p-3.5 text-xs leading-relaxed text-primary-950 shadow-lg sm:w-80"
              >
                <p>
                  Create ride expense groups, invite fellow riders via shareable
                  link, log shared expenses, and see simplified balances for who
                  owes whom.
                </p>
              </div>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Splits &amp; Ride Expenses
          </h1>
          <Button
            variant="secondary"
            className="bg-white text-primary-900 hover:bg-primary-50"
            onClick={() => setIsCreateGroupOpen((v) => !v)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Group
          </Button>
        </div>
      </div>

      {/* Feedback Banners */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-700 underline hover:text-rose-950"
          >
            Dismiss
          </button>
        </div>
      )}
      {successMessage && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <span>{successMessage}</span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-700 underline hover:text-emerald-950"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Invite Link Join Banner */}
      {inviteCodeFromUrl && (
        <Card className="border-primary-200 bg-primary-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Link2 className="h-5 w-5 text-primary-600" aria-hidden="true" />
              Group Invite Link
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoadingInvite ? (
              <Loading label="Checking invite link..." />
            ) : invitePreview ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-slate-900">{invitePreview.name}</p>
                  {invitePreview.description && (
                    <p className="text-sm text-slate-600">{invitePreview.description}</p>
                  )}
                  <p className="mt-1 text-xs text-slate-500">
                    Created by {invitePreview.createdBy.displayName} • {invitePreview.memberCount}{' '}
                    member{invitePreview.memberCount === 1 ? '' : 's'} • {invitePreview.currency}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setInviteCodeFromUrl(null);
                      setInvitePreview(null);
                    }}
                  >
                    Dismiss
                  </Button>
                  <Button disabled={isSubmitting} onClick={() => void handleJoinInvite()}>
                    {invitePreview.alreadyMember ? 'Open Group' : 'Join Group'}
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      {/* Create Group Form */}
      {isCreateGroupOpen && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Create a Split Group</CardTitle>
            <CardDescription>
              Start a shared ledger for a weekend ride, tour, or club event.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreateGroup(e)} className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="split-group-name">
                  Group Name
                </label>
                <input
                  id="split-group-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g., Coorg Monsoon Ride"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="split-group-currency">
                  Currency
                </label>
                <select
                  id="split-group-currency"
                  value={newGroupCurrency}
                  onChange={(e) => setNewGroupCurrency(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="split-group-desc">
                  Description (optional)
                </label>
                <input
                  id="split-group-desc"
                  type="text"
                  maxLength={300}
                  value={newGroupDescription}
                  onChange={(e) => setNewGroupDescription(e.target.value)}
                  placeholder="Fuel, breakfast stops, and homestay"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 sm:col-span-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateGroupOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Creating...' : 'Create Group'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Main Content */}
      {groups.length === 0 ? (
        <EmptyState
          fullHeight
          icon={<Users className="h-7 w-7" aria-hidden="true" />}
          title="No split groups yet"
          description='No split groups yet. Click "New Group" above to create one and share an invite link with fellow riders.'
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Groups Sidebar */}
          <div className="space-y-3 lg:col-span-4">
            {groups.map((group) => {
              const isSelected = group.id === selectedGroupId;
              const bal = group.myNetBalanceCents;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => void loadGroupDetail(group.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-primary-500 bg-primary-50/60 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{group.name}</p>
                      <p className="text-xs text-slate-500">
                        {group.memberCount} member{group.memberCount === 1 ? '' : 's'} •{' '}
                        {group.expenseCount} expense{group.expenseCount === 1 ? '' : 's'}
                      </p>
                    </div>
                    <Badge
                      variant={bal > 0 ? 'default' : bal < 0 ? 'destructive' : 'secondary'}
                    >
                      {bal > 0
                        ? `Owed ${formatMoney(bal, group.currency)}`
                        : bal < 0
                          ? `Owe ${formatMoney(-bal, group.currency)}`
                          : 'Settled'}
                    </Badge>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Group Detail */}
          <div className="space-y-6 lg:col-span-8">
            {isLoadingDetail || !selectedGroup ? (
              <Card>
                <CardContent className="py-12">
                  <Loading label="Loading group ledger..." />
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Group Header & Invite Link */}
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <CardTitle>{selectedGroup.name}</CardTitle>
                        {selectedGroup.description && (
                          <CardDescription className="mt-1">
                            {selectedGroup.description}
                          </CardDescription>
                        )}
                      </div>
                      <Button onClick={() => setIsAddExpenseOpen((v) => !v)} className="gap-2">
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Add Expense
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs font-medium text-slate-500">Total Group Spend</p>
                        <p className="mt-1 text-xl font-bold text-slate-900">
                          {formatMoney(selectedGroup.totalSpentCents, selectedGroup.currency)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs font-medium text-slate-500">Your Net Balance</p>
                        <p
                          className={`mt-1 text-xl font-bold ${
                            selectedGroup.myNetBalanceCents > 0
                              ? 'text-emerald-700'
                              : selectedGroup.myNetBalanceCents < 0
                                ? 'text-rose-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {selectedGroup.myNetBalanceCents > 0
                            ? `+${formatMoney(selectedGroup.myNetBalanceCents, selectedGroup.currency)}`
                            : selectedGroup.myNetBalanceCents < 0
                              ? `-${formatMoney(-selectedGroup.myNetBalanceCents, selectedGroup.currency)}`
                              : 'Settled up'}
                        </p>
                      </div>
                    </div>

                    {/* Shareable Invite Link */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-200 bg-primary-50 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-primary-900">
                          Invite Riders via Link
                        </p>
                        <p className="truncate text-xs text-primary-700">
                          {typeof window !== 'undefined'
                            ? `${window.location.origin}/splits/join/${selectedGroup.inviteCode}`
                            : `/splits/join/${selectedGroup.inviteCode}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleCopyInviteLink()}
                          className="gap-1.5"
                        >
                          {copiedInvite ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedInvite ? 'Copied' : 'Copy Link'}
                        </Button>
                        {currentUserId === selectedGroup.createdById && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleRegenerateInvite()}
                            title="Regenerate invite link"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Add Expense Form */}
                {isAddExpenseOpen && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Add Group Expense</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <form onSubmit={(e) => void handleAddExpense(e)} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              className="mb-1 block text-xs font-semibold text-slate-700"
                              htmlFor="expense-desc"
                            >
                              Description
                            </label>
                            <input
                              id="expense-desc"
                              type="text"
                              required
                              minLength={2}
                              value={expenseDesc}
                              onChange={(e) => setExpenseDesc(e.target.value)}
                              placeholder="e.g., Fuel stop at Mysore"
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label
                              className="mb-1 block text-xs font-semibold text-slate-700"
                              htmlFor="expense-amount"
                            >
                              Amount ({selectedGroup.currency})
                            </label>
                            <input
                              id="expense-amount"
                              type="number"
                              step="0.01"
                              min="0.01"
                              required
                              value={expenseAmountInput}
                              onChange={(e) => setExpenseAmountInput(e.target.value)}
                              placeholder="1200.00"
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label
                              className="mb-1 block text-xs font-semibold text-slate-700"
                              htmlFor="expense-paid-by"
                            >
                              Paid By
                            </label>
                            <select
                              id="expense-paid-by"
                              value={expensePaidBy}
                              onChange={(e) => setExpensePaidBy(e.target.value)}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                            >
                              {selectedGroup.members.map((m) => (
                                <option key={m.userId} value={m.userId}>
                                  {m.user.displayName}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label
                              className="mb-1 block text-xs font-semibold text-slate-700"
                              htmlFor="expense-category"
                            >
                              Category
                            </label>
                            <select
                              id="expense-category"
                              value={expenseCategory}
                              onChange={(e) =>
                                setExpenseCategory(e.target.value as SplitExpenseCategory)
                              }
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                            >
                              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                                <option key={key} value={key}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Split Type Selector */}
                        <div>
                          <p className="mb-2 text-xs font-semibold text-slate-700">Split Method</p>
                          <div className="flex flex-wrap gap-2">
                            {([SplitType.EQUAL, SplitType.EXACT, SplitType.PERCENTAGE] as const).map(
                              (type) => (
                                <Button
                                  key={type}
                                  type="button"
                                  size="sm"
                                  variant={expenseSplitType === type ? 'default' : 'outline'}
                                  onClick={() => setExpenseSplitType(type)}
                                >
                                  {type === SplitType.EQUAL
                                    ? 'Equal Split'
                                    : type === SplitType.EXACT
                                      ? 'Exact Amounts'
                                      : 'Percentages (%)'}
                                </Button>
                              ),
                            )}
                          </div>
                        </div>

                        {/* Split Participants / Inputs */}
                        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          {selectedGroup.members.map((m) => (
                            <div
                              key={m.userId}
                              className="flex items-center justify-between gap-3 text-sm"
                            >
                              <span className="font-medium text-slate-800">
                                {m.user.displayName}
                              </span>
                              {expenseSplitType === SplitType.EQUAL ? (
                                <input
                                  type="checkbox"
                                  aria-label={`Include ${m.user.displayName}`}
                                  checked={equalParticipantIds.includes(m.userId)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setEqualParticipantIds((prev) => [...prev, m.userId]);
                                    } else {
                                      setEqualParticipantIds((prev) =>
                                        prev.filter((id) => id !== m.userId),
                                      );
                                    }
                                  }}
                                />
                              ) : (
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  placeholder={expenseSplitType === SplitType.EXACT ? '0.00' : '0%'}
                                  value={customShareInputs[m.userId] ?? ''}
                                  onChange={(e) =>
                                    setCustomShareInputs((prev) => ({
                                      ...prev,
                                      [m.userId]: e.target.value,
                                    }))
                                  }
                                  className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-right text-sm"
                                />
                              )}
                            </div>
                          ))}
                        </div>

                        <div>
                          <label
                            className="mb-1 block text-xs font-semibold text-slate-700"
                            htmlFor="expense-notes"
                          >
                            Notes (optional)
                          </label>
                          <input
                            id="expense-notes"
                            type="text"
                            value={expenseNotes}
                            onChange={(e) => setExpenseNotes(e.target.value)}
                            placeholder="Any extra details"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setIsAddExpenseOpen(false)}
                          >
                            Cancel
                          </Button>
                          <Button type="submit" disabled={isSubmitting}>
                            {isSubmitting ? 'Saving...' : 'Save Expense'}
                          </Button>
                        </div>
                      </form>
                    </CardContent>
                  </Card>
                )}

                {/* Who Owes Whom (Simplified Debts) & Balances */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Split Summary</CardTitle>
                    <CardDescription>
                      Minimal transfers needed to settle all group balances.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {selectedGroup.simplifiedDebts.length === 0 ? (
                      <p className="text-sm text-emerald-700">
                        Everyone is settled up in this group!
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {selectedGroup.simplifiedDebts.map((debt) => (
                          <div
                            key={`${debt.fromUserId}-${debt.toUserId}`}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                          >
                            <div className="flex items-center gap-2 text-sm">
                              <span className="font-semibold text-slate-900">
                                {debt.fromUser.displayName}
                              </span>
                              <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                              <span className="font-semibold text-slate-900">
                                {debt.toUser.displayName}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-bold text-primary-700">
                                {formatMoney(debt.amountCents, debt.currency)}
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isSubmitting}
                                onClick={() =>
                                  void handleSettleDebt(
                                    debt.fromUserId,
                                    debt.toUserId,
                                    debt.amountCents,
                                  )
                                }
                              >
                                Settle Up
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Member Balances */}
                    <div className="border-t border-slate-100 pt-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Group Members ({selectedGroup.members.length})
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {selectedGroup.balances.map((b) => (
                          <div
                            key={b.userId}
                            className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm"
                          >
                            <div className="flex items-center gap-2">
                              <Avatar src={b.user.avatarUrl} alt={b.user.displayName} size="sm" />
                              <span className="font-medium text-slate-800">
                                {b.user.displayName}
                              </span>
                            </div>
                            <span
                              className={`font-semibold ${
                                b.netBalanceCents > 0
                                  ? 'text-emerald-700'
                                  : b.netBalanceCents < 0
                                    ? 'text-rose-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {b.netBalanceCents > 0
                                ? `+${formatMoney(b.netBalanceCents, selectedGroup.currency)}`
                                : b.netBalanceCents < 0
                                  ? `-${formatMoney(-b.netBalanceCents, selectedGroup.currency)}`
                                  : 'Settled'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Expenses List */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Expenses</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedGroup.expenses.length === 0 ? (
                      <EmptyState
                        icon={<Receipt className="h-6 w-6 text-primary-600" />}
                        title="No Expenses Recorded"
                        description="Add the first fuel, food, or stay expense to calculate splits."
                      />
                    ) : (
                      <div className="space-y-3">
                        {selectedGroup.expenses.map((exp) => {
                          const canDelete =
                            currentUserId === exp.paidByUserId ||
                            currentUserId === selectedGroup.createdById;
                          return (
                            <div
                              key={exp.id}
                              className="rounded-xl border border-slate-200 p-4"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-semibold text-slate-900">
                                      {exp.description}
                                    </p>
                                    <Badge variant="secondary">
                                      {CATEGORY_LABELS[exp.category]}
                                    </Badge>
                                    <Badge variant="outline">{exp.splitType}</Badge>
                                  </div>
                                  <p className="mt-1 text-xs text-slate-500">
                                    Paid by{' '}
                                    <span className="font-medium text-slate-700">
                                      {exp.paidBy.displayName}
                                    </span>{' '}
                                    on {new Date(exp.expenseDate).toLocaleDateString()}
                                  </p>
                                  {exp.notes && (
                                    <p className="mt-1 text-xs text-slate-600">{exp.notes}</p>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-base font-bold text-slate-900">
                                    {formatMoney(exp.amountCents, exp.currency)}
                                  </span>
                                  {canDelete && (
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      aria-label={`Delete ${exp.description}`}
                                      onClick={() => void handleDeleteExpense(exp.id)}
                                    >
                                      <Trash2 className="h-4 w-4 text-rose-600" />
                                    </Button>
                                  )}
                                </div>
                              </div>
                              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2">
                                {exp.shares.map((share) => (
                                  <span
                                    key={share.id}
                                    className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700"
                                  >
                                    {share.user.displayName}:{' '}
                                    {formatMoney(share.amountCents, exp.currency)}
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Settlements History */}
                {selectedGroup.settlements.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Settlements History</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {selectedGroup.settlements.map((s) => (
                        <div
                          key={s.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50/60 px-3 py-2 text-sm"
                        >
                          <span>
                            <strong>{s.fromUser.displayName}</strong> paid{' '}
                            <strong>{s.toUser.displayName}</strong>
                            {s.note ? ` — ${s.note}` : ''}
                          </span>
                          <span className="font-semibold text-emerald-700">
                            {formatMoney(s.amountCents, s.currency)}
                          </span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SplitsRemoteApp;
