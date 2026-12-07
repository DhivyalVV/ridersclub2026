import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  SplitExpenseCategory,
  SplitGroupRole,
  SplitType,
  UserRole,
  type SplitGroupDetailItem,
  type SplitGroupSummaryItem,
} from '@ridersclub/types';
import { SplitsRemoteApp } from '../SplitsRemoteApp.js';

const USER_1 = '11111111-1111-4111-8111-111111111111';
const USER_2 = '22222222-2222-4222-8222-222222222222';

const MOCK_SUMMARY: SplitGroupSummaryItem = {
  id: 'grp-1',
  name: 'Coorg Monsoon Ride',
  description: 'Fuel and coffee splits',
  currency: 'INR',
  inviteCode: 'coorg-invite-123',
  createdById: USER_1,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  memberCount: 2,
  expenseCount: 1,
  totalSpentCents: 100000,
  myNetBalanceCents: 50000,
};

const MOCK_DETAIL: SplitGroupDetailItem = {
  ...MOCK_SUMMARY,
  members: [
    {
      id: 'm-1',
      groupId: 'grp-1',
      userId: USER_1,
      role: SplitGroupRole.CREATOR,
      joinedAt: '2026-12-01T00:00:00.000Z',
      user: {
        id: USER_1,
        displayName: 'Dhivyal Rider',
        username: 'dhivyal_rc',
        avatarUrl: null,
        bio: null,
        city: 'Bengaluru',
        role: UserRole.USER,
        canReceiveDirectMessage: true,
      },
    },
    {
      id: 'm-2',
      groupId: 'grp-1',
      userId: USER_2,
      role: SplitGroupRole.MEMBER,
      joinedAt: '2026-12-01T00:00:00.000Z',
      user: {
        id: USER_2,
        displayName: 'Aarav Moto',
        username: 'aarav_moto',
        avatarUrl: null,
        bio: null,
        city: 'Mysuru',
        role: UserRole.USER,
        canReceiveDirectMessage: true,
      },
    },
  ],
  expenses: [
    {
      id: 'exp-1',
      groupId: 'grp-1',
      paidByUserId: USER_1,
      paidBy: {
        id: USER_1,
        displayName: 'Dhivyal Rider',
        username: 'dhivyal_rc',
        avatarUrl: null,
        bio: null,
        city: 'Bengaluru',
        role: UserRole.USER,
        canReceiveDirectMessage: true,
      },
      description: 'HPCL Highway Fuel',
      amountCents: 100000,
      currency: 'INR',
      category: SplitExpenseCategory.FUEL,
      splitType: SplitType.EQUAL,
      expenseDate: '2026-12-01T10:00:00.000Z',
      notes: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      shares: [
        {
          id: 'sh-1',
          expenseId: 'exp-1',
          userId: USER_1,
          amountCents: 50000,
          percentage: null,
          user: {
            id: USER_1,
            displayName: 'Dhivyal Rider',
            username: 'dhivyal_rc',
            avatarUrl: null,
            bio: null,
            city: 'Bengaluru',
            role: UserRole.USER,
            canReceiveDirectMessage: true,
          },
        },
        {
          id: 'sh-2',
          expenseId: 'exp-1',
          userId: USER_2,
          amountCents: 50000,
          percentage: null,
          user: {
            id: USER_2,
            displayName: 'Aarav Moto',
            username: 'aarav_moto',
            avatarUrl: null,
            bio: null,
            city: 'Mysuru',
            role: UserRole.USER,
            canReceiveDirectMessage: true,
          },
        },
      ],
    },
  ],
  settlements: [],
  balances: [
    {
      userId: USER_1,
      user: {
        id: USER_1,
        displayName: 'Dhivyal Rider',
        username: 'dhivyal_rc',
        avatarUrl: null,
        bio: null,
        city: 'Bengaluru',
        role: UserRole.USER,
        canReceiveDirectMessage: true,
      },
      netBalanceCents: 50000,
    },
    {
      userId: USER_2,
      user: {
        id: USER_2,
        displayName: 'Aarav Moto',
        username: 'aarav_moto',
        avatarUrl: null,
        bio: null,
        city: 'Mysuru',
        role: UserRole.USER,
        canReceiveDirectMessage: true,
      },
      netBalanceCents: -50000,
    },
  ],
  simplifiedDebts: [
    {
      fromUserId: USER_2,
      fromUser: {
        id: USER_2,
        displayName: 'Aarav Moto',
        username: 'aarav_moto',
        avatarUrl: null,
        bio: null,
        city: 'Mysuru',
        role: UserRole.USER,
        canReceiveDirectMessage: true,
      },
      toUserId: USER_1,
      toUser: {
        id: USER_1,
        displayName: 'Dhivyal Rider',
        username: 'dhivyal_rc',
        avatarUrl: null,
        bio: null,
        city: 'Bengaluru',
        role: UserRole.USER,
        canReceiveDirectMessage: true,
      },
      amountCents: 50000,
      currency: 'INR',
    },
  ],
};

describe('SplitsRemoteApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('prompts for sign-in when no access token is present', async () => {
    render(<SplitsRemoteApp />);
    await waitFor(() => {
      expect(screen.getByText('Authentication Required')).toBeInTheDocument();
    });
  });

  it('renders groups, invite link, expenses, and simplified split summary', async () => {
    window.localStorage.setItem('ridersclub:access_token', 'test-jwt-token');
    window.localStorage.setItem('ridersclub:auth_user', JSON.stringify({ id: USER_1 }));

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/splits/groups')) {
        return new Response(JSON.stringify([MOCK_SUMMARY]), { status: 200 });
      }
      if (url.endsWith('/splits/groups/grp-1')) {
        return new Response(JSON.stringify(MOCK_DETAIL), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<SplitsRemoteApp />);

    await waitFor(() => {
      expect(screen.getAllByText('Coorg Monsoon Ride').length).toBeGreaterThan(0);
    });

    expect(screen.getByText('HPCL Highway Fuel')).toBeInTheDocument();
    expect(screen.getByText(/coorg-invite-123/)).toBeInTheDocument();
    expect(screen.getByText('Settle Up')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Add Expense'));
    expect(screen.getByText('Add Group Expense')).toBeInTheDocument();
  });
});
