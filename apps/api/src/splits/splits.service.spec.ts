import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { SplitGroupRole, SplitType, UserRole, type PublicUserSummary } from '@ridersclub/types';
import {
  computeExpenseShares,
  computeGroupBalancesAndDebts,
  SplitsService,
} from './splits.service';

const makeUser = (id: string, name: string): PublicUserSummary => ({
  id,
  displayName: name,
  username: name.toLowerCase().replace(/\s+/g, '_'),
  avatarUrl: null,
  bio: null,
  city: 'Bengaluru',
  role: UserRole.USER,
  canReceiveDirectMessage: true,
});

describe('SplitsService & Split Calculations', () => {
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const userC = '33333333-3333-4333-8333-333333333333';
  const intruder = '99999999-9999-4999-8999-999999999999';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('splits EQUAL expenses into exact integer cents summing to total', () => {
    const shares = computeExpenseShares({
      amountCents: 10000,
      splitType: SplitType.EQUAL,
      groupMemberIds: new Set([userA, userB, userC]),
    });

    expect(shares).toHaveLength(3);
    expect(shares.map((s) => s.amountCents)).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((sum, s) => sum + s.amountCents, 0)).toBe(10000);
  });

  it('validates EXACT and PERCENTAGE splits', () => {
    expect(() =>
      computeExpenseShares({
        amountCents: 1000,
        splitType: SplitType.EXACT,
        groupMemberIds: new Set([userA, userB]),
        shares: [
          { userId: userA, amountCents: 600 },
          { userId: userB, amountCents: 300 },
        ],
      }),
    ).toThrow(BadRequestException);

    const pctShares = computeExpenseShares({
      amountCents: 1001,
      splitType: SplitType.PERCENTAGE,
      groupMemberIds: new Set([userA, userB]),
      shares: [
        { userId: userA, percentage: 50 },
        { userId: userB, percentage: 50 },
      ],
    });
    expect(pctShares.reduce((sum, s) => sum + s.amountCents, 0)).toBe(1001);
  });

  it('computes net balances and simplified debts accurately', () => {
    const members = [
      { userId: userA, user: makeUser(userA, 'Alice') },
      { userId: userB, user: makeUser(userB, 'Bob') },
      { userId: userC, user: makeUser(userC, 'Charlie') },
    ];

    // Alice paid 3000 split equally (1000 each); Bob paid 600 split equally (200 each)
    // Net: Alice = +3000 - 1200 = +1800; Bob = +600 - 1200 = -600; Charlie = -1200
    const { balances, simplifiedDebts } = computeGroupBalancesAndDebts({
      members,
      expenses: [
        {
          paidByUserId: userA,
          amountCents: 3000,
          shares: [
            { userId: userA, amountCents: 1000 },
            { userId: userB, amountCents: 1000 },
            { userId: userC, amountCents: 1000 },
          ],
        },
        {
          paidByUserId: userB,
          amountCents: 600,
          shares: [
            { userId: userA, amountCents: 200 },
            { userId: userB, amountCents: 200 },
            { userId: userC, amountCents: 200 },
          ],
        },
      ],
      settlements: [],
      currency: 'INR',
    });

    expect(balances.find((b) => b.userId === userA)?.netBalanceCents).toBe(1800);
    expect(balances.find((b) => b.userId === userB)?.netBalanceCents).toBe(-600);
    expect(balances.find((b) => b.userId === userC)?.netBalanceCents).toBe(-1200);
    expect(simplifiedDebts).toHaveLength(2);
    expect(simplifiedDebts[0]).toMatchObject({
      fromUserId: userC,
      toUserId: userA,
      amountCents: 1200,
    });
    expect(simplifiedDebts[1]).toMatchObject({
      fromUserId: userB,
      toUserId: userA,
      amountCents: 600,
    });
  });

  it('enforces group membership and creator-only invite regeneration', async () => {
    const mockPrisma = {
      splitGroup: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'grp-1',
          name: 'Coorg Ride',
          description: null,
          currency: 'INR',
          inviteCode: 'abc123',
          createdById: userA,
          createdAt: new Date(),
          updatedAt: new Date(),
          members: [
            {
              id: 'm-1',
              groupId: 'grp-1',
              userId: userA,
              role: SplitGroupRole.CREATOR,
              joinedAt: new Date(),
              user: { id: userA, role: 'USER', allowDirectMessages: 'EVERYONE', profile: null },
            },
            {
              id: 'm-2',
              groupId: 'grp-1',
              userId: userB,
              role: SplitGroupRole.MEMBER,
              joinedAt: new Date(),
              user: { id: userB, role: 'USER', allowDirectMessages: 'EVERYONE', profile: null },
            },
          ],
          expenses: [],
          settlements: [],
        }),
      },
    };

    const service = new SplitsService(mockPrisma as never);

    await expect(service.getGroupById('grp-1', intruder)).rejects.toThrow(ForbiddenException);
    await expect(service.regenerateInviteCode('grp-1', userB)).rejects.toThrow(ForbiddenException);
  });
});
