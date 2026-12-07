import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AuthenticatedUserAccount,
  SplitGroupDetailItem,
  SplitGroupSummaryItem,
  SplitInvitePreviewItem,
} from '@ridersclub/types';
import {
  CurrentUser,
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import type { JwtAccessPayload } from '../auth/token.service';
import {
  CreateSplitExpenseDto,
  CreateSplitGroupDto,
  CreateSplitSettlementDto,
} from './dto/splits.dto';
import { SplitsService } from './splits.service';

type AuthUserOrPayload = AuthenticatedUserAccount | JwtAccessPayload;

function resolveUserId(user: AuthUserOrPayload): string {
  return 'id' in user ? user.id : user.sub;
}

@ApiTags('splits')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('splits')
export class SplitsController {
  constructor(private readonly splitsService: SplitsService) {}

  @Get('groups')
  @ApiOperation({ summary: 'List split groups where the authenticated rider is a member' })
  async listMyGroups(
    @CurrentUser() user: AuthUserOrPayload,
  ): Promise<SplitGroupSummaryItem[]> {
    return this.splitsService.listMyGroups(resolveUserId(user));
  }

  @Post('groups')
  @ApiOperation({ summary: 'Create a new split group and generate a shareable invite link' })
  async createGroup(
    @CurrentUser() user: AuthUserOrPayload,
    @Body() dto: CreateSplitGroupDto,
  ): Promise<SplitGroupDetailItem> {
    return this.splitsService.createGroup(resolveUserId(user), dto);
  }

  @Get('groups/:id')
  @ApiOperation({ summary: 'Get split group details, expenses, balances, and simplified debts' })
  async getGroupById(
    @Param('id') id: string,
    @CurrentUser() user: AuthUserOrPayload,
  ): Promise<SplitGroupDetailItem> {
    return this.splitsService.getGroupById(id, resolveUserId(user));
  }

  @Post('groups/:id/regenerate-invite')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Regenerate group invite code (group creator only)' })
  async regenerateInviteCode(
    @Param('id') id: string,
    @CurrentUser() user: AuthUserOrPayload,
  ): Promise<{ inviteCode: string }> {
    return this.splitsService.regenerateInviteCode(id, resolveUserId(user));
  }

  @Get('invites/:code')
  @ApiOperation({ summary: 'Preview a split group using its invite link code' })
  async previewInvite(
    @Param('code') code: string,
    @CurrentUser() user: AuthUserOrPayload,
  ): Promise<SplitInvitePreviewItem> {
    return this.splitsService.previewInvite(code, resolveUserId(user));
  }

  @Post('invites/:code/join')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Join a split group using its invite link code' })
  async joinByInviteCode(
    @Param('code') code: string,
    @CurrentUser() user: AuthUserOrPayload,
  ): Promise<SplitGroupDetailItem> {
    return this.splitsService.joinByInviteCode(code, resolveUserId(user));
  }

  @Post('groups/:id/expenses')
  @ApiOperation({ summary: 'Add an expense to a split group (EQUAL, EXACT, or PERCENTAGE)' })
  async addExpense(
    @Param('id') id: string,
    @CurrentUser() user: AuthUserOrPayload,
    @Body() dto: CreateSplitExpenseDto,
  ): Promise<SplitGroupDetailItem> {
    return this.splitsService.addExpense(id, resolveUserId(user), dto);
  }

  @Delete('groups/:id/expenses/:expenseId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete an expense from a split group (payer or group creator)' })
  async deleteExpense(
    @Param('id') id: string,
    @Param('expenseId') expenseId: string,
    @CurrentUser() user: AuthUserOrPayload,
  ): Promise<SplitGroupDetailItem> {
    return this.splitsService.deleteExpense(id, expenseId, resolveUserId(user));
  }

  @Post('groups/:id/settlements')
  @ApiOperation({ summary: 'Record a settlement payment between two group members' })
  async recordSettlement(
    @Param('id') id: string,
    @CurrentUser() user: AuthUserOrPayload,
    @Body() dto: CreateSplitSettlementDto,
  ): Promise<SplitGroupDetailItem> {
    return this.splitsService.recordSettlement(id, resolveUserId(user), dto);
  }
}
