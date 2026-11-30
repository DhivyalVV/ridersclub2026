import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  MessageEvent,
  Param,
  Post,
  Query,
  Req,
  Sse,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import type { NotificationItem } from '@ridersclub/types';
import {
  CurrentUser,
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import { TokenService, type JwtAccessPayload } from '../auth/token.service';
import { NotificationsRealtimeService } from './notifications-realtime.service';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly realtimeService: NotificationsRealtimeService,
    private readonly tokenService: TokenService,
  ) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List notifications for current user' })
  async listMyNotifications(
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<NotificationItem[]> {
    return this.notificationsService.listMyNotifications(user.sub);
  }

  @Sse('stream')
  @ApiOperation({
    summary: 'Real-time Server-Sent Events stream for user notifications',
  })
  streamNotifications(
    @Query('token') queryToken: string | undefined,
    @Req() req: Request,
  ): Observable<MessageEvent> {
    const authHeader = req.headers.authorization;
    const rawToken =
      queryToken?.trim() ||
      (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');

    if (!rawToken) {
      throw new UnauthorizedException(
        'Missing access token for notifications SSE stream.',
      );
    }

    const payload = this.tokenService.verifyAccessToken(rawToken);
    return this.realtimeService.subscribeForUser(payload.sub);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mark all notifications as read for current user' })
  async markAllAsRead(
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<{ updatedCount: number }> {
    return this.notificationsService.markAllAsRead(user.sub);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mark a single notification as read' })
  async markAsRead(
    @CurrentUser() user: JwtAccessPayload,
    @Param('id') id: string,
  ): Promise<NotificationItem> {
    return this.notificationsService.markAsRead(user.sub, id);
  }
}
