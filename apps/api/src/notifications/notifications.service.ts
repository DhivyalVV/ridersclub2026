import { Injectable, NotFoundException } from '@nestjs/common';
import {
  NotificationType,
  type NotificationItem,
} from '@ridersclub/types';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsRealtimeService } from './notifications-realtime.service';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath?: string | null;
  referenceId?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtimeService: NotificationsRealtimeService,
  ) {}

  async listMyNotifications(userId: string): Promise<NotificationItem[]> {
    const records = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return records.map((record) => this.mapToDto(record));
  }

  async createNotification(
    input: CreateNotificationInput,
  ): Promise<NotificationItem> {
    const created = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type as never,
        title: input.title,
        body: input.body,
        linkPath: input.linkPath ?? null,
        referenceId: input.referenceId ?? null,
      },
    });

    const dto = this.mapToDto(created);

    this.realtimeService.emitEvent({
      type: 'notification.created',
      recipientUserId: input.userId,
      notification: dto,
    });

    return dto;
  }

  async createNotificationsForUsers(
    inputs: CreateNotificationInput[],
  ): Promise<NotificationItem[]> {
    if (inputs.length === 0) {
      return [];
    }

    const createdItems = await Promise.all(
      inputs.map((input) => this.createNotification(input)),
    );

    return createdItems;
  }

  async markAsRead(
    userId: string,
    notificationId: string,
  ): Promise<NotificationItem> {
    const existing = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        userId,
      },
    });

    if (!existing) {
      throw new NotFoundException('Notification not found.');
    }

    const updated = existing.isRead
      ? existing
      : await this.prisma.notification.update({
          where: { id: notificationId },
          data: {
            isRead: true,
            readAt: new Date(),
          },
        });

    const dto = this.mapToDto(updated);

    this.realtimeService.emitEvent({
      type: 'notification.marked_read',
      recipientUserId: userId,
      notificationId: updated.id,
      notification: dto,
    });

    return dto;
  }

  async markAllAsRead(userId: string): Promise<{ updatedCount: number }> {
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    this.realtimeService.emitEvent({
      type: 'notifications.marked_all_read',
      recipientUserId: userId,
    });

    return { updatedCount: result.count };
  }

  private mapToDto(record: {
    id: string;
    userId: string;
    type: string;
    title: string;
    body: string;
    linkPath: string | null;
    referenceId: string | null;
    isRead: boolean;
    readAt: Date | null;
    createdAt: Date;
  }): NotificationItem {
    return {
      id: record.id,
      userId: record.userId,
      type: record.type as NotificationType,
      title: record.title,
      body: record.body,
      linkPath: record.linkPath,
      referenceId: record.referenceId,
      isRead: record.isRead,
      readAt: record.readAt ? record.readAt.toISOString() : null,
      createdAt: record.createdAt.toISOString(),
    };
  }
}
