import * as React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCheck,
  MoreVertical,
  Users,
} from 'lucide-react';
import {
  NotificationType,
  type NotificationItem,
} from '@ridersclub/types';
import { Button, Card, CardContent } from '@ridersclub/ui';

export interface NotificationsViewProps {
  notifications: NotificationItem[];
  isLoading: boolean;
  onBack: () => void;
  onMarkAllRead: () => void;
  onMarkAsRead: (notificationId: string) => void;
  onNavigateLink: (linkPath: string) => void;
}

function formatNotificationTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 1) {
    return 'Just now';
  }
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function NotificationsView({
  notifications,
  isLoading,
  onBack,
  onMarkAllRead,
  onMarkAsRead,
  onNavigateLink,
}: NotificationsViewProps): React.JSX.Element {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const menuContainerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!menuOpen) {
      return;
    }

    function handleClickOutside(event: MouseEvent): void {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const unreadCount = notifications.filter((item) => !item.isRead).length;

  return (
    <div className="flex min-h-screen w-full flex-col bg-slate-50">
      {/* Full-Screen Header Section: Back button left, "Notification" center, 3-dot menu right */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-3 shadow-sm sm:px-4">
        <div className="flex w-10 items-center justify-start">
          <Button
            variant="ghost"
            size="icon"
            onClick={onBack}
            aria-label="Back"
            title="Back"
          >
            <ArrowLeft className="h-5 w-5 text-slate-700" aria-hidden="true" />
          </Button>
        </div>

        <h1 className="text-center text-base font-bold tracking-tight text-slate-900 sm:text-lg">
          Notifications
        </h1>

        <div
          ref={menuContainerRef}
          className="relative flex w-10 items-center justify-end"
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Notification options"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            title="Notification options"
          >
            <MoreVertical
              className="h-5 w-5 text-slate-700"
              aria-hidden="true"
            />
          </Button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Notification actions"
              className="absolute right-0 top-full z-30 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onMarkAllRead();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
              >
                <CheckCheck
                  className="h-4 w-4 text-primary-600"
                  aria-hidden="true"
                />
                <span>Mark all read</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Notifications List */}
      <div className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6">
      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-600">
            Loading notifications...
          </CardContent>
        </Card>
      ) : notifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Bell className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            No notifications yet
          </h2>
        </div>
      ) : (
        <div className="space-y-2.5">
          {unreadCount > 0 && (
            <p className="px-1 text-xs font-medium text-slate-600">
              {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
            </p>
          )}
          {notifications.map((item) => {
            const isHelp = item.type === NotificationType.HELP_REQUEST_NEARBY;
            const Icon = isHelp ? AlertTriangle : Users;

            return (
              <Card
                key={item.id}
                className={`cursor-pointer transition-colors hover:border-primary-300 ${
                  item.isRead
                    ? 'bg-white'
                    : 'border-primary-200 bg-primary-50/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!item.isRead) {
                      onMarkAsRead(item.id);
                    }
                    if (item.linkPath) {
                      onNavigateLink(item.linkPath);
                    }
                  }}
                  className="flex w-full items-start gap-3 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      isHelp
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-primary-100 text-primary-700'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <span className="shrink-0 text-xs text-slate-500">
                        {formatNotificationTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">{item.body}</p>
                  </div>

                  {!item.isRead && (
                    <span
                      aria-label="Unread"
                      className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary-600"
                    />
                  )}
                </button>
              </Card>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}
