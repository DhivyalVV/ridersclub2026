import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable, Subject, filter, map } from 'rxjs';
import type { NotificationsRealtimeEvent } from '@ridersclub/types';

@Injectable()
export class NotificationsRealtimeService {
  private readonly eventSubject = new Subject<NotificationsRealtimeEvent>();

  emitEvent(event: NotificationsRealtimeEvent): void {
    this.eventSubject.next(event);
  }

  subscribeForUser(userId: string): Observable<MessageEvent> {
    return this.eventSubject.asObservable().pipe(
      filter((event) => event.recipientUserId === userId),
      map((event) => ({
        type: event.type,
        data: event,
      })),
    );
  }
}
