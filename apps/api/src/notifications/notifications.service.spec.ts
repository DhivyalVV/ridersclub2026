import { NotificationType } from '@ridersclub/types';
import { firstValueFrom, take } from 'rxjs';
import { NotificationsRealtimeService } from './notifications-realtime.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService & NotificationsRealtimeService', () => {
  it('creates a notification and emits a live SSE event for the recipient', async () => {
    const realtimeService = new NotificationsRealtimeService();
    const createdRecord = {
      id: 'notif-1',
      userId: 'user-1',
      type: NotificationType.COMMUNITY_ADDED,
      title: 'Added to community',
      body: 'You have joined Western Ghats ADV Tourers.',
      linkPath: '/communities',
      referenceId: 'comm-1',
      isRead: false,
      readAt: null,
      createdAt: new Date('2026-11-30T06:00:00.000Z'),
    };

    const mockPrisma = {
      notification: {
        create: jest.fn().mockResolvedValue(createdRecord),
      },
    };

    const service = new NotificationsService(
      mockPrisma as never,
      realtimeService,
    );

    const nextEventPromise = firstValueFrom(
      realtimeService.subscribeForUser('user-1').pipe(take(1)),
    );

    const result = await service.createNotification({
      userId: 'user-1',
      type: NotificationType.COMMUNITY_ADDED,
      title: 'Added to community',
      body: 'You have joined Western Ghats ADV Tourers.',
      linkPath: '/communities',
      referenceId: 'comm-1',
    });

    expect(result.id).toBe('notif-1');
    expect(result.isRead).toBe(false);

    const sseMessage = await nextEventPromise;
    expect(sseMessage.data).toEqual(
      expect.objectContaining({
        type: 'notification.created',
        recipientUserId: 'user-1',
        notification: expect.objectContaining({ id: 'notif-1' }),
      }),
    );
  });

  it('marks all notifications as read and emits notifications.marked_all_read', async () => {
    const realtimeService = new NotificationsRealtimeService();
    const mockPrisma = {
      notification: {
        updateMany: jest.fn().mockResolvedValue({ count: 3 }),
      },
    };

    const service = new NotificationsService(
      mockPrisma as never,
      realtimeService,
    );

    const nextEventPromise = firstValueFrom(
      realtimeService.subscribeForUser('user-1').pipe(take(1)),
    );

    const res = await service.markAllAsRead('user-1');
    expect(res.updatedCount).toBe(3);

    const sseMessage = await nextEventPromise;
    expect(sseMessage.data).toEqual({
      type: 'notifications.marked_all_read',
      recipientUserId: 'user-1',
    });
  });
});
