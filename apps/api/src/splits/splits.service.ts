import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DirectMessagePrivacy,
  SimplifiedDebtItem,
  SplitBalanceItem,
  SplitExpenseCategory,
  SplitExpenseItem,
  SplitGroupDetailItem,
  SplitGroupMemberItem,
  SplitGroupRole,
  SplitGroupSummaryItem,
  SplitInvitePreviewItem,
  SplitSettlementItem,
  SplitType,
  UserRole,
  type PublicUserSummary,
} from '@ridersclub/types';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateSplitExpenseDto,
  CreateSplitExpenseShareDto,
  CreateSplitGroupDto,
  CreateSplitSettlementDto,
} from './dto/splits.dto';

interface UserRecordForSummary {
  id: string;
  role: string;
  allowDirectMessages: string;
  profile: {
    username: string;
    displayName: string;
    bio: string | null;
    avatarUrl: string | null;
    city: string | null;
  } | null;
}

const USER_SUMMARY_SELECT = {
  id: true,
  role: true,
  allowDirectMessages: true,
  profile: {
    select: {
      username: true,
      displayName: true,
      bio: true,
      avatarUrl: true,
      city: true,
    },
  },
} as const;

function mapUserSummary(user: UserRecordForSummary): PublicUserSummary {
  return {
    id: user.id,
    displayName: user.profile?.displayName ?? 'RidersClub Member',
    username: user.profile?.username ?? `rider_${user.id.slice(0, 6)}`,
    avatarUrl: user.profile?.avatarUrl ?? null,
    bio: user.profile?.bio ?? null,
    city: user.profile?.city ?? null,
    role: user.role as UserRole,
    canReceiveDirectMessage: user.allowDirectMessages !== DirectMessagePrivacy.NONE,
  };
}

export function generateInviteCode(): string {
  return randomBytes(12).toString('base64url');
}

export interface ComputedShareInput {
  userId: string;
  amountCents: number;
  percentage: number | null;
}

export function computeExpenseShares(params: {
  amountCents: number;
  splitType: SplitType;
  groupMemberIds: Set<string>;
  participantUserIds?: string[];
  shares?: CreateSplitExpenseShareDto[];
}): ComputedShareInput[] {
  const { amountCents, splitType, groupMemberIds, participantUserIds, shares } = params;

  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new BadRequestException('Expense amountCents must be a positive integer.');
  }

  if (splitType === SplitType.EQUAL) {
    const rawIds =
      participantUserIds && participantUserIds.length > 0
        ? participantUserIds
        : Array.from(groupMemberIds);
    const uniqueIds = Array.from(new Set(rawIds));

    if (uniqueIds.length === 0) {
      throw new BadRequestException('At least one group member must be included in the split.');
    }

    for (const memberId of uniqueIds) {
      if (!groupMemberIds.has(memberId)) {
        throw new BadRequestException(`User ${memberId} is not a member of this group.`);
      }
    }

    const baseShare = Math.floor(amountCents / uniqueIds.length);
    let remainder = amountCents - baseShare * uniqueIds.length;

    return uniqueIds.map((userId) => {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      return {
        userId,
        amountCents: baseShare + extra,
        percentage: null,
      };
    });
  }

  if (!shares || shares.length === 0) {
    throw new BadRequestException(`Explicit shares are required for ${splitType} splits.`);
  }

  const seenUsers = new Set<string>();
  for (const share of shares) {
    if (!groupMemberIds.has(share.userId)) {
      throw new BadRequestException(`User ${share.userId} is not a member of this group.`);
    }
    if (seenUsers.has(share.userId)) {
      throw new BadRequestException(`Duplicate share entry for user ${share.userId}.`);
    }
    seenUsers.add(share.userId);
  }

  if (splitType === SplitType.EXACT) {
    let total = 0;
    const computed = shares.map((share) => {
      if (share.amountCents === undefined || !Number.isInteger(share.amountCents) || share.amountCents < 0) {
        throw new BadRequestException('Each EXACT share must specify a non-negative integer amountCents.');
      }
      total += share.amountCents;
      return {
        userId: share.userId,
        amountCents: share.amountCents,
        percentage: null,
      };
    });

    if (total !== amountCents) {
      throw new BadRequestException(
        `Sum of exact shares (${total}) must equal expense amount (${amountCents}).`,
      );
    }
    return computed;
  }

  // SplitType.PERCENTAGE
  let totalPercentage = 0;
  const rawCents = shares.map((share) => {
    if (share.percentage === undefined || share.percentage < 0 || share.percentage > 100) {
      throw new BadRequestException('Each PERCENTAGE share must specify a percentage between 0 and 100.');
    }
    totalPercentage += share.percentage;
    const exact = (amountCents * share.percentage) / 100;
    const floored = Math.floor(exact);
    return {
      userId: share.userId,
      percentage: share.percentage,
      floored,
      fraction: exact - floored,
    };
  });

  if (Math.abs(totalPercentage - 100) > 0.01) {
    throw new BadRequestException(
      `Sum of percentages (${totalPercentage.toFixed(2)}%) must equal 100%.`,
    );
  }

  let remainder = amountCents - rawCents.reduce((sum, item) => sum + item.floored, 0);
  // Distribute rounding remainder deterministically by largest fractional part
  const sortedIndices = rawCents
    .map((item, idx) => ({ idx, fraction: item.fraction }))
    .sort((a, b) => b.fraction - a.fraction);

  const extraByIndex = new Map<number, number>();
  for (const entry of sortedIndices) {
    if (remainder <= 0) break;
    extraByIndex.set(entry.idx, 1);
    remainder -= 1;
  }

  return rawCents.map((item, idx) => ({
    userId: item.userId,
    amountCents: item.floored + (extraByIndex.get(idx) ?? 0),
    percentage: item.percentage,
  }));
}

export function computeGroupBalancesAndDebts(params: {
  members: Array<{ userId: string; user: PublicUserSummary }>;
  expenses: Array<{
    paidByUserId: string;
    amountCents: number;
    shares: Array<{ userId: string; amountCents: number }>;
  }>;
  settlements: Array<{
    fromUserId: string;
    toUserId: string;
    amountCents: number;
  }>;
  currency: string;
}): { balances: SplitBalanceItem[]; simplifiedDebts: SimplifiedDebtItem[] } {
  const { members, expenses, settlements, currency } = params;
  const userMap = new Map<string, PublicUserSummary>();
  const netMap = new Map<string, number>();

  for (const member of members) {
    userMap.set(member.userId, member.user);
    netMap.set(member.userId, 0);
  }

  for (const expense of expenses) {
    netMap.set(expense.paidByUserId, (netMap.get(expense.paidByUserId) ?? 0) + expense.amountCents);
    for (const share of expense.shares) {
      netMap.set(share.userId, (netMap.get(share.userId) ?? 0) - share.amountCents);
    }
  }

  for (const settlement of settlements) {
    netMap.set(settlement.fromUserId, (netMap.get(settlement.fromUserId) ?? 0) + settlement.amountCents);
    netMap.set(settlement.toUserId, (netMap.get(settlement.toUserId) ?? 0) - settlement.amountCents);
  }

  const balances: SplitBalanceItem[] = Array.from(netMap.entries()).map(([userId, netBalanceCents]) => ({
    userId,
    user: userMap.get(userId) ?? {
      id: userId,
      displayName: 'RidersClub Member',
      username: `rider_${userId.slice(0, 6)}`,
      avatarUrl: null,
      bio: null,
      city: null,
      role: UserRole.USER,
      canReceiveDirectMessage: true,
    },
    netBalanceCents,
  }));

  const creditors = balances
    .filter((b) => b.netBalanceCents > 0)
    .map((b) => ({ userId: b.userId, user: b.user, remaining: b.netBalanceCents }))
    .sort((a, b) => b.remaining - a.remaining);

  const debtors = balances
    .filter((b) => b.netBalanceCents < 0)
    .map((b) => ({ userId: b.userId, user: b.user, remaining: -b.netBalanceCents }))
    .sort((a, b) => b.remaining - a.remaining);

  const simplifiedDebts: SimplifiedDebtItem[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settleAmount = Math.min(debtor.remaining, creditor.remaining);

    if (settleAmount > 0) {
      simplifiedDebts.push({
        fromUserId: debtor.userId,
        fromUser: debtor.user,
        toUserId: creditor.userId,
        toUser: creditor.user,
        amountCents: settleAmount,
        currency,
      });
    }

    debtor.remaining -= settleAmount;
    creditor.remaining -= settleAmount;

    if (debtor.remaining === 0) i += 1;
    if (creditor.remaining === 0) j += 1;
  }

  return { balances, simplifiedDebts };
}

@Injectable()
export class SplitsService {
  constructor(private readonly prisma: PrismaService) {}

  async listMyGroups(userId: string): Promise<SplitGroupSummaryItem[]> {
    const groups = await this.prisma.splitGroup.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        members: {
          include: {
            user: { select: USER_SUMMARY_SELECT },
          },
        },
        expenses: {
          include: {
            shares: true,
          },
        },
        settlements: true,
      },
    });

    return groups.map((group) => {
      const members = group.members.map((m) => ({
        userId: m.userId,
        user: mapUserSummary(m.user),
      }));
      const { balances } = computeGroupBalancesAndDebts({
        members,
        expenses: group.expenses,
        settlements: group.settlements,
        currency: group.currency,
      });
      const myBalance = balances.find((b) => b.userId === userId)?.netBalanceCents ?? 0;
      const totalSpentCents = group.expenses.reduce((sum, exp) => sum + exp.amountCents, 0);

      return {
        id: group.id,
        name: group.name,
        description: group.description,
        currency: group.currency,
        inviteCode: group.inviteCode,
        createdById: group.createdById,
        createdAt: group.createdAt.toISOString(),
        updatedAt: group.updatedAt.toISOString(),
        memberCount: group.members.length,
        expenseCount: group.expenses.length,
        totalSpentCents,
        myNetBalanceCents: myBalance,
      };
    });
  }

  async createGroup(userId: string, dto: CreateSplitGroupDto): Promise<SplitGroupDetailItem> {
    const currency = (dto.currency ?? 'INR').toUpperCase();
    const inviteCode = generateInviteCode();

    const created = await this.prisma.$transaction(async (tx) => {
      const group = await tx.splitGroup.create({
        data: {
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          currency,
          inviteCode,
          createdById: userId,
          members: {
            create: {
              userId,
              role: SplitGroupRole.CREATOR,
            },
          },
        },
      });
      return group;
    });

    return this.getGroupById(created.id, userId);
  }

  async getGroupById(groupId: string, userId: string): Promise<SplitGroupDetailItem> {
    const group = await this.prisma.splitGroup.findUnique({
      where: { id: groupId },
      include: {
        members: {
          orderBy: { joinedAt: 'asc' },
          include: {
            user: { select: USER_SUMMARY_SELECT },
          },
        },
        expenses: {
          orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
          include: {
            paidBy: { select: USER_SUMMARY_SELECT },
            shares: {
              include: {
                user: { select: USER_SUMMARY_SELECT },
              },
            },
          },
        },
        settlements: {
          orderBy: { settledAt: 'desc' },
          include: {
            fromUser: { select: USER_SUMMARY_SELECT },
            toUser: { select: USER_SUMMARY_SELECT },
          },
        },
      },
    });

    if (!group) {
      throw new NotFoundException('Split group not found.');
    }

    const isMember = group.members.some((m) => m.userId === userId);
    if (!isMember) {
      throw new ForbiddenException('You must be a member of this split group to view it.');
    }

    const members: SplitGroupMemberItem[] = group.members.map((m) => ({
      id: m.id,
      groupId: m.groupId,
      userId: m.userId,
      role: m.role as SplitGroupRole,
      joinedAt: m.joinedAt.toISOString(),
      user: mapUserSummary(m.user),
    }));

    const expenses: SplitExpenseItem[] = group.expenses.map((exp) => ({
      id: exp.id,
      groupId: exp.groupId,
      paidByUserId: exp.paidByUserId,
      paidBy: mapUserSummary(exp.paidBy),
      description: exp.description,
      amountCents: exp.amountCents,
      currency: exp.currency,
      category: exp.category as SplitExpenseCategory,
      splitType: exp.splitType as SplitType,
      expenseDate: exp.expenseDate.toISOString(),
      notes: exp.notes,
      createdAt: exp.createdAt.toISOString(),
      shares: exp.shares.map((s) => ({
        id: s.id,
        expenseId: s.expenseId,
        userId: s.userId,
        amountCents: s.amountCents,
        percentage: s.percentage,
        user: mapUserSummary(s.user),
      })),
    }));

    const settlements: SplitSettlementItem[] = group.settlements.map((s) => ({
      id: s.id,
      groupId: s.groupId,
      fromUserId: s.fromUserId,
      fromUser: mapUserSummary(s.fromUser),
      toUserId: s.toUserId,
      toUser: mapUserSummary(s.toUser),
      amountCents: s.amountCents,
      currency: s.currency,
      note: s.note,
      settledAt: s.settledAt.toISOString(),
    }));

    const { balances, simplifiedDebts } = computeGroupBalancesAndDebts({
      members: members.map((m) => ({ userId: m.userId, user: m.user })),
      expenses: group.expenses,
      settlements: group.settlements,
      currency: group.currency,
    });

    const totalSpentCents = expenses.reduce((sum, exp) => sum + exp.amountCents, 0);
    const myNetBalanceCents = balances.find((b) => b.userId === userId)?.netBalanceCents ?? 0;

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      currency: group.currency,
      inviteCode: group.inviteCode,
      createdById: group.createdById,
      createdAt: group.createdAt.toISOString(),
      updatedAt: group.updatedAt.toISOString(),
      memberCount: members.length,
      expenseCount: expenses.length,
      totalSpentCents,
      myNetBalanceCents,
      members,
      expenses,
      settlements,
      balances,
      simplifiedDebts,
    };
  }

  async regenerateInviteCode(groupId: string, userId: string): Promise<{ inviteCode: string }> {
    const group = await this.prisma.splitGroup.findUnique({
      where: { id: groupId },
      select: { id: true, createdById: true },
    });

    if (!group) {
      throw new NotFoundException('Split group not found.');
    }

    if (group.createdById !== userId) {
      throw new ForbiddenException('Only the group creator can regenerate the invite link.');
    }

    const updated = await this.prisma.splitGroup.update({
      where: { id: groupId },
      data: { inviteCode: generateInviteCode() },
      select: { inviteCode: true },
    });

    return updated;
  }

  async previewInvite(inviteCode: string, userId: string): Promise<SplitInvitePreviewItem> {
    const group = await this.prisma.splitGroup.findUnique({
      where: { inviteCode },
      include: {
        createdBy: { select: USER_SUMMARY_SELECT },
        members: { select: { userId: true } },
      },
    });

    if (!group) {
      throw new NotFoundException('Invite link is invalid or has expired.');
    }

    return {
      groupId: group.id,
      name: group.name,
      description: group.description,
      currency: group.currency,
      memberCount: group.members.length,
      alreadyMember: group.members.some((m) => m.userId === userId),
      createdBy: mapUserSummary(group.createdBy),
    };
  }

  async joinByInviteCode(inviteCode: string, userId: string): Promise<SplitGroupDetailItem> {
    const group = await this.prisma.splitGroup.findUnique({
      where: { inviteCode },
      include: {
        members: { select: { userId: true } },
      },
    });

    if (!group) {
      throw new NotFoundException('Invite link is invalid or has expired.');
    }

    const alreadyMember = group.members.some((m) => m.userId === userId);
    if (!alreadyMember) {
      await this.prisma.splitGroupMember.create({
        data: {
          groupId: group.id,
          userId,
          role: SplitGroupRole.MEMBER,
        },
      });
    }

    return this.getGroupById(group.id, userId);
  }

  async addExpense(
    groupId: string,
    userId: string,
    dto: CreateSplitExpenseDto,
  ): Promise<SplitGroupDetailItem> {
    const group = await this.prisma.splitGroup.findUnique({
      where: { id: groupId },
      include: {
        members: { select: { userId: true } },
      },
    });

    if (!group) {
      throw new NotFoundException('Split group not found.');
    }

    const memberIds = new Set(group.members.map((m) => m.userId));
    if (!memberIds.has(userId)) {
      throw new ForbiddenException('Only group members can add expenses.');
    }

    const paidByUserId = dto.paidByUserId ?? userId;
    if (!memberIds.has(paidByUserId)) {
      throw new BadRequestException('The payer must be a member of this group.');
    }

    const computedShares = computeExpenseShares({
      amountCents: dto.amountCents,
      splitType: dto.splitType,
      groupMemberIds: memberIds,
      participantUserIds: dto.participantUserIds,
      shares: dto.shares,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.splitExpense.create({
        data: {
          groupId,
          paidByUserId,
          description: dto.description.trim(),
          amountCents: dto.amountCents,
          currency: group.currency,
          category: dto.category ?? SplitExpenseCategory.OTHER,
          splitType: dto.splitType,
          expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : new Date(),
          notes: dto.notes?.trim() || null,
          shares: {
            create: computedShares.map((s) => ({
              userId: s.userId,
              amountCents: s.amountCents,
              percentage: s.percentage,
            })),
          },
        },
      });

      await tx.splitGroup.update({
        where: { id: groupId },
        data: { updatedAt: new Date() },
      });
    });

    return this.getGroupById(groupId, userId);
  }

  async deleteExpense(
    groupId: string,
    expenseId: string,
    userId: string,
  ): Promise<SplitGroupDetailItem> {
    const expense = await this.prisma.splitExpense.findUnique({
      where: { id: expenseId },
      include: {
        group: {
          select: {
            id: true,
            createdById: true,
            members: { select: { userId: true } },
          },
        },
      },
    });

    if (!expense || expense.groupId !== groupId) {
      throw new NotFoundException('Expense not found in this split group.');
    }

    const isMember = expense.group.members.some((m) => m.userId === userId);
    if (!isMember) {
      throw new ForbiddenException('You are not a member of this split group.');
    }

    const canDelete = expense.paidByUserId === userId || expense.group.createdById === userId;
    if (!canDelete) {
      throw new ForbiddenException('Only the expense payer or group creator can delete this expense.');
    }

    await this.prisma.splitExpense.delete({
      where: { id: expenseId },
    });

    return this.getGroupById(groupId, userId);
  }

  async recordSettlement(
    groupId: string,
    userId: string,
    dto: CreateSplitSettlementDto,
  ): Promise<SplitGroupDetailItem> {
    const group = await this.prisma.splitGroup.findUnique({
      where: { id: groupId },
      include: {
        members: { select: { userId: true } },
      },
    });

    if (!group) {
      throw new NotFoundException('Split group not found.');
    }

    const memberIds = new Set(group.members.map((m) => m.userId));
    if (!memberIds.has(userId)) {
      throw new ForbiddenException('Only group members can record settlements.');
    }

    if (dto.fromUserId === dto.toUserId) {
      throw new BadRequestException('Payer and recipient of a settlement cannot be the same user.');
    }

    if (!memberIds.has(dto.fromUserId) || !memberIds.has(dto.toUserId)) {
      throw new BadRequestException('Both settlement participants must be members of this group.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.splitSettlement.create({
        data: {
          groupId,
          fromUserId: dto.fromUserId,
          toUserId: dto.toUserId,
          amountCents: dto.amountCents,
          currency: group.currency,
          note: dto.note?.trim() || null,
        },
      });

      await tx.splitGroup.update({
        where: { id: groupId },
        data: { updatedAt: new Date() },
      });
    });

    return this.getGroupById(groupId, userId);
  }
}
