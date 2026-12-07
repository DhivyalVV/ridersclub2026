import * as React from 'react';
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  Bell,
  BookOpen,
  Car,
  ChevronLeft,
  Compass,
  Gauge,
  Info,
  Menu,
  MessageSquare,
  Receipt,
  Send,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  buildConversationPairKey,
  UserRole,
  type AuthenticatedUserAccount,
  type AuthSessionResponse,
  type DirectConversationItem,
  type DirectMessageItem,
  type DirectMessagingRealtimeEvent,
  type NotificationItem,
  type NotificationsRealtimeEvent,
  type PublicUserSummary,
} from '@ridersclub/types';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Loading,
  RemoteErrorBoundary,
  RemoteLoadingState,
  RIDERSCLUB_OPEN_CHAT_EVENT,
  RIDERSCLUB_VIEW_PROFILE_EVENT,
  UserProfileCard,
  type OpenDirectChatDetail,
  type ViewUserProfileDetail,
} from '@ridersclub/ui';
import { AdminModerationView } from './admin/AdminModerationView.js';
import { AuthAndProfileView } from './auth/AuthAndProfileView.js';
import { NotificationsView } from './notifications/NotificationsView.js';
import { useRouteSeo } from './seo/useRouteSeo.js';

const FederatedCommunityRemote = React.lazy(() => import('community/App'));
const FederatedRidesRemote = React.lazy(() => import('rides/App'));
const FederatedHelpRemote = React.lazy(() => import('help/App'));
const FederatedMechanicsRemote = React.lazy(() => import('mechanics/App'));
const FederatedGarageRemote = React.lazy(() => import('garage/App'));
const FederatedMarketplaceRemote = React.lazy(() => import('marketplace/App'));
const FederatedNewsRemote = React.lazy(() => import('news/App'));
const FederatedSplitsRemote = React.lazy(() => import('splits/App'));

const ACCESS_TOKEN_STORAGE_KEY = 'ridersclub:access_token';
const IS_TEST_MODE = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.MODE) === 'test';
const AUTH_USER_STORAGE_KEY = 'ridersclub:auth_user';
const LEGACY_TOKEN_STORAGE_KEY = 'ridersclub_auth_token';
const LEGACY_USER_STORAGE_KEY = 'ridersclub_auth_user';

const FALLBACK_GUEST_USER: PublicUserSummary = {
  id: 'user-current-dev',
  displayName: 'Dhivyal Rider',
  username: 'dhivyal_rc',
  avatarUrl: null,
  bio: 'RidersClub Member • Touring & Garage Enthusiast',
  city: 'Bengaluru',
  role: UserRole.USER,
  canReceiveDirectMessage: true,
};

interface DirectConversationThread {
  conversationId?: string;
  pairKey: string;
  peer: PublicUserSummary;
  contextLabel?: string;
  unreadCount: number;
  messages: Array<{
    id: string;
    senderId: string;
    body: string;
    sentAtLabel: string;
  }>;
}

function formatSentTimeLabel(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

function mapApiConversationToThread(item: DirectConversationItem): DirectConversationThread {
  return {
    conversationId: item.id,
    pairKey: item.participantPairKey,
    peer: item.peer,
    contextLabel: item.contextLabel ?? undefined,
    unreadCount: item.unreadCount,
    messages: item.messages.map((m) => ({
      id: m.id,
      senderId: m.senderId,
      body: m.body,
      sentAtLabel: formatSentTimeLabel(m.createdAt),
    })),
  };
}

export interface RemoteComponentOverrides {
  Community?: React.ComponentType<{ initialSection?: 'communities' | 'news' }>;
  News?: React.ComponentType;
  Rides?: React.ComponentType;
  Help?: React.ComponentType;
  Mechanics?: React.ComponentType;
  Garage?: React.ComponentType;
  Marketplace?: React.ComponentType;
  Splits?: React.ComponentType;
}

export interface ShellAppProps {
  /**
   * Optional override components used in tests for simulating specific remote states or failures.
   */
  CommunityComponentOverride?: React.ComponentType<{
    initialSection?: 'communities' | 'news';
  }>;
  remoteOverrides?: RemoteComponentOverrides;
  initialAuthenticatedUser?: AuthenticatedUserAccount | null;
}

export function ShellApp({
  CommunityComponentOverride,
  remoteOverrides,
  initialAuthenticatedUser,
}: ShellAppProps): React.JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  useRouteSeo(location.pathname);

  const apiBaseUrl =
    (import.meta.env?.VITE_API_BASE_URL as string | undefined) ||
    'http://localhost:4000/api/v1';

  const [accessToken, setAccessToken] = React.useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [authenticatedUser, setAuthenticatedUser] =
    React.useState<AuthenticatedUserAccount | null>(() => {
      if (initialAuthenticatedUser !== undefined) {
        return initialAuthenticatedUser;
      }
      try {
        const raw = window.localStorage.getItem(AUTH_USER_STORAGE_KEY);
        return raw ? (JSON.parse(raw) as AuthenticatedUserAccount) : null;
      } catch {
        return null;
      }
    });

  const [isChatDrawerOpen, setIsChatDrawerOpen] = React.useState(false);
  const [chatViewMode, setChatViewMode] = React.useState<'list' | 'conversation'>('list');
  const [isMobileMoreOpen, setIsMobileMoreOpen] = React.useState(false);
  const [inspectedUser, setInspectedUser] = React.useState<PublicUserSummary | null>(null);
  const [blockedUserIds, setBlockedUserIds] = React.useState<Set<string>>(new Set());
  const [draftMessage, setDraftMessage] = React.useState('');
  const [showWelcomeInfo, setShowWelcomeInfo] = React.useState(false);
  const [notifications, setNotifications] = React.useState<NotificationItem[]>([]);
  const [isNotificationsLoading, setIsNotificationsLoading] = React.useState(false);
  const [isRestoringSession, setIsRestoringSession] = React.useState(
    () => Boolean(accessToken && !accessToken.startsWith('local-session-') && !authenticatedUser),
  );

  const activeSelfId = authenticatedUser?.id ?? FALLBACK_GUEST_USER.id;
  const activeSelfDisplayName =
    authenticatedUser?.profile.displayName ?? FALLBACK_GUEST_USER.displayName;

  const [conversations, setConversations] = React.useState<DirectConversationThread[]>(
    IS_TEST_MODE
      ? [
          {
            pairKey: buildConversationPairKey(FALLBACK_GUEST_USER.id, 'user-founder-1'),
            peer: {
              id: 'user-founder-1',
              displayName: 'Vikramaditya Rao',
              username: 'vikram_adv',
              avatarUrl: null,
              bio: 'Lead ride marshal • Tiger 900 Rally Pro',
              city: 'Bengaluru',
              role: UserRole.MODERATOR,
              canReceiveDirectMessage: true,
            },
            contextLabel: 'Community: Western Ghats ADV Tourers',
            unreadCount: 1,
            messages: [
              {
                id: 'msg-seed-1',
                senderId: 'user-founder-1',
                body: 'Hey! Welcome to Western Ghats ADV Tourers. Let me know if you are joining Sunday’s Sakleshpur breakfast run.',
                sentAtLabel: '09:15 AM',
              },
            ],
          },
        ]
      : [],
  );

  const [activePairKey, setActivePairKey] = React.useState<string>(
    conversations[0]?.pairKey ?? '',
  );

  // Restore authenticated user session if token exists and load persisted 1:1 conversations
  React.useEffect(() => {
    if (!accessToken) {
      return;
    }
    if (accessToken.startsWith('local-session-')) {
      setAuthenticatedUser(null);
      setAccessToken(null);
      try {
        window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
        window.localStorage.removeItem(AUTH_USER_STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_USER_STORAGE_KEY);
        window.localStorage.removeItem('ridersclub.accessToken');
      } catch {
        // ignore
      }
      return;
    }

    let isMounted = true;
    setIsRestoringSession(true);
    fetch(`${apiBaseUrl}/auth/me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Invalid session'))))
      .then((user: AuthenticatedUserAccount) => {
        if (!isMounted) return;
        setAuthenticatedUser(user);
        try {
          const serialized = JSON.stringify(user);
          window.localStorage.setItem(AUTH_USER_STORAGE_KEY, serialized);
          window.localStorage.setItem(LEGACY_USER_STORAGE_KEY, serialized);
        } catch {
          // ignore
        }
        return fetch(`${apiBaseUrl}/conversations`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
          .then((res) => (res.ok ? res.json() : []))
          .then((items: DirectConversationItem[]) => {
            if (isMounted && Array.isArray(items)) {
              const mapped = items.map(mapApiConversationToThread);
              setConversations(mapped);
              setActivePairKey((prev) => prev || mapped[0]?.pairKey || '');
            }
          });
      })
      .catch(() => {
        if (isMounted) {
          setAuthenticatedUser(null);
          setAccessToken(null);
          try {
            window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
            window.localStorage.removeItem(AUTH_USER_STORAGE_KEY);
            window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
            window.localStorage.removeItem(LEGACY_USER_STORAGE_KEY);
          } catch {
            // ignore
          }
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsRestoringSession(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [accessToken, apiBaseUrl]);

  const isChatDrawerOpenRef = React.useRef(isChatDrawerOpen);
  React.useEffect(() => {
    isChatDrawerOpenRef.current = isChatDrawerOpen;
  }, [isChatDrawerOpen]);

  const chatViewModeRef = React.useRef(chatViewMode);
  React.useEffect(() => {
    chatViewModeRef.current = chatViewMode;
  }, [chatViewMode]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleChatPopState = () => {
      const state = window.history.state as {
        directChatOpen?: boolean;
        directChatMode?: 'list' | 'conversation';
      } | null;
      if (!state?.directChatOpen) {
        setIsChatDrawerOpen(false);
        setChatViewMode('list');
      } else if (state.directChatMode === 'list') {
        setChatViewMode('list');
      }
    };
    window.addEventListener('popstate', handleChatPopState);
    return () => window.removeEventListener('popstate', handleChatPopState);
  }, []);

  const activePairKeyRef = React.useRef(activePairKey);
  React.useEffect(() => {
    activePairKeyRef.current = activePairKey;
  }, [activePairKey]);

  const conversationsRef = React.useRef(conversations);
  React.useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  // Connect to real-time 1:1 messaging SSE stream when authenticated
  React.useEffect(() => {
    if (!accessToken || accessToken.startsWith('local-session-') || typeof window.EventSource === 'undefined') {
      return;
    }

    let source: EventSource | null = null;
    try {
      source = new window.EventSource(
        `${apiBaseUrl}/conversations/stream?token=${encodeURIComponent(accessToken)}`,
      );

      const handleSseMessage = (evt: MessageEvent) => {
        try {
          const payload = JSON.parse(evt.data as string) as DirectMessagingRealtimeEvent;
          if (payload.type === 'direct_message.created' && payload.message) {
            const incomingMsg = payload.message;
            const foundExistingThread = conversationsRef.current.some(
              (t) => t.pairKey === payload.participantPairKey,
            );

            if (foundExistingThread) {
              const isFromPeer = incomingMsg.senderId !== activeSelfId;
              const isActivelyViewingThread =
                isChatDrawerOpenRef.current &&
                chatViewModeRef.current === 'conversation' &&
                activePairKeyRef.current === payload.participantPairKey;

              setConversations((prev) =>
                prev.map((thread) => {
                  if (thread.pairKey !== payload.participantPairKey) {
                    return thread;
                  }
                  const alreadyExists = thread.messages.some((m) => m.id === incomingMsg.id);
                  if (alreadyExists) {
                    return thread;
                  }

                  const formattedIncoming = {
                    id: incomingMsg.id,
                    senderId: incomingMsg.senderId,
                    body: incomingMsg.body,
                    sentAtLabel: formatSentTimeLabel(incomingMsg.createdAt),
                  };

                  const optimisticIdx = !isFromPeer
                    ? thread.messages.findIndex(
                        (m) => m.id.startsWith('msg-') && m.body === incomingMsg.body,
                      )
                    : -1;

                  const nextMessages =
                    optimisticIdx !== -1
                      ? thread.messages.map((m, idx) =>
                          idx === optimisticIdx ? formattedIncoming : m,
                        )
                      : [...thread.messages, formattedIncoming];

                  return {
                    ...thread,
                    conversationId: payload.conversationId,
                    unreadCount:
                      isFromPeer && !isActivelyViewingThread
                        ? thread.unreadCount + 1
                        : thread.unreadCount,
                    messages: nextMessages,
                  };
                }),
              );

              if (isFromPeer && isActivelyViewingThread && payload.conversationId) {
                void fetch(`${apiBaseUrl}/conversations/${payload.conversationId}/read`, {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${accessToken}` },
                }).catch(() => {});
              }
            } else {
              void fetch(`${apiBaseUrl}/conversations`, {
                headers: { Authorization: `Bearer ${accessToken}` },
              })
                .then((res) => (res.ok ? res.json() : []))
                .then((items: DirectConversationItem[]) => {
                  if (Array.isArray(items) && items.length > 0) {
                    const mapped = items.map(mapApiConversationToThread);
                    setConversations(mapped);
                    setActivePairKey((prev) => prev || mapped[0]?.pairKey || '');
                  }
                })
                .catch(() => {});
            }
          }
        } catch {
          // ignore malformed SSE event
        }
      };

      source.onmessage = handleSseMessage;
      source.addEventListener('direct_message.created', handleSseMessage as EventListener);
    } catch {
      // ignore if EventSource fails to connect
    }

    return () => {
      source?.close();
    };
  }, [accessToken, apiBaseUrl, activeSelfId]);

  // Load persisted notifications and subscribe to live SSE stream when authenticated
  React.useEffect(() => {
    if (!accessToken || accessToken.startsWith('local-session-')) {
      setNotifications([]);
      return;
    }

    let cancelled = false;
    setIsNotificationsLoading(true);
    void fetch(`${apiBaseUrl}/notifications`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((items: NotificationItem[]) => {
        if (!cancelled && Array.isArray(items)) {
          setNotifications(items);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setIsNotificationsLoading(false);
        }
      });

    if (typeof window.EventSource === 'undefined') {
      return () => {
        cancelled = true;
      };
    }

    let source: EventSource | null = null;
    try {
      source = new window.EventSource(
        `${apiBaseUrl}/notifications/stream?token=${encodeURIComponent(accessToken)}`,
      );

      const handleNotificationSse = (evt: MessageEvent) => {
        try {
          const payload = JSON.parse(evt.data as string) as NotificationsRealtimeEvent;
          if (payload.type === 'notification.created' && payload.notification) {
            const incoming = payload.notification;
            setNotifications((prev) => {
              if (prev.some((item) => item.id === incoming.id)) {
                return prev;
              }
              return [incoming, ...prev];
            });
          } else if (payload.type === 'notifications.marked_all_read') {
            const readAt = new Date().toISOString();
            setNotifications((prev) =>
              prev.map((item) =>
                item.isRead ? item : { ...item, isRead: true, readAt },
              ),
            );
          } else if (
            payload.type === 'notification.marked_read' &&
            payload.notificationId
          ) {
            const targetId = payload.notificationId;
            const readAt =
              payload.notification?.readAt ?? new Date().toISOString();
            setNotifications((prev) =>
              prev.map((item) =>
                item.id === targetId ? { ...item, isRead: true, readAt } : item,
              ),
            );
          }
        } catch {
          // ignore malformed SSE event
        }
      };

      source.onmessage = handleNotificationSse;
      source.addEventListener(
        'notification.created',
        handleNotificationSse as EventListener,
      );
      source.addEventListener(
        'notification.marked_read',
        handleNotificationSse as EventListener,
      );
      source.addEventListener(
        'notifications.marked_all_read',
        handleNotificationSse as EventListener,
      );
    } catch {
      // ignore if EventSource fails to connect
    }

    return () => {
      cancelled = true;
      source?.close();
    };
  }, [accessToken, apiBaseUrl]);

  // Listen for cross-micro-frontend 1:1 Chat & Profile inspection events
  React.useEffect(() => {
    function handleOpenChat(event: Event): void {
      const customEvent = event as CustomEvent<OpenDirectChatDetail>;
      const { targetUser, contextLabel } = customEvent.detail;

      if (targetUser.id === activeSelfId) return;
      if (blockedUserIds.has(targetUser.id) || !targetUser.canReceiveDirectMessage) {
        return;
      }

      const pairKey = buildConversationPairKey(activeSelfId, targetUser.id);

      setConversations((prev) => {
        const existing = prev.find((c) => c.pairKey === pairKey);
        if (existing) {
          return prev.map((c) =>
            c.pairKey === pairKey
              ? {
                  ...c,
                  unreadCount: 0,
                  contextLabel: contextLabel ?? c.contextLabel,
                }
              : c,
          );
        }

        const newThread: DirectConversationThread = {
          pairKey,
          peer: targetUser,
          contextLabel,
          unreadCount: 0,
          messages: [],
        };
        return [newThread, ...prev];
      });

      setActivePairKey(pairKey);
      setChatViewMode('conversation');
      setIsChatDrawerOpen(true);
      if (
        typeof window !== 'undefined' &&
        window.history?.pushState &&
        !(window.history.state as { directChatOpen?: boolean } | null)?.directChatOpen
      ) {
        window.history.pushState(
          {
            ...((window.history.state as Record<string, unknown> | null) ?? {}),
            directChatOpen: true,
            directChatMode: 'conversation',
          },
          '',
          window.location.href,
        );
      }

      if (accessToken) {
        fetch(`${apiBaseUrl}/conversations/open`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            recipientUserId: targetUser.id,
            contextLabel,
          }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((conv: DirectConversationItem | null) => {
            if (!conv) return;
            const synced = mapApiConversationToThread(conv);
            setConversations((prev) =>
              prev.map((c) => (c.pairKey === synced.pairKey ? synced : c)),
            );
          })
          .catch(() => {
            // keep local thread state if offline
          });
      }
    }

    function handleViewProfile(event: Event): void {
      const customEvent = event as CustomEvent<ViewUserProfileDetail>;
      setInspectedUser(customEvent.detail.targetUser);
    }

    window.addEventListener(RIDERSCLUB_OPEN_CHAT_EVENT, handleOpenChat);
    window.addEventListener(RIDERSCLUB_VIEW_PROFILE_EVENT, handleViewProfile);

    return () => {
      window.removeEventListener(RIDERSCLUB_OPEN_CHAT_EVENT, handleOpenChat);
      window.removeEventListener(RIDERSCLUB_VIEW_PROFILE_EVENT, handleViewProfile);
    };
  }, [activeSelfId, blockedUserIds, accessToken, apiBaseUrl]);

  // WCAG AA Keyboard accessibility: Escape key dismisses active drawers or dialogs
  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setInspectedUser(null);
        setIsChatDrawerOpen(false);
        setIsMobileMoreOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const totalUnreadMessages = conversations.reduce((sum, c) => sum + c.unreadCount, 0);
  const totalUnreadNotifications = notifications.filter((n) => !n.isRead).length;

  function handleMarkAllNotificationsRead(): void {
    const readAt = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((item) =>
        item.isRead ? item : { ...item, isRead: true, readAt },
      ),
    );
    if (accessToken && !accessToken.startsWith('local-session-')) {
      void fetch(`${apiBaseUrl}/notifications/read-all`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => {});
    }
  }

  function handleMarkNotificationRead(notificationId: string): void {
    const readAt = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notificationId ? { ...item, isRead: true, readAt } : item,
      ),
    );
    if (accessToken && !accessToken.startsWith('local-session-')) {
      void fetch(`${apiBaseUrl}/notifications/${notificationId}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => {});
    }
  }
  const activeConversation = conversations.find((c) => c.pairKey === activePairKey) ?? null;
  const directMessagesContainerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (isChatDrawerOpen && chatViewMode === 'conversation') {
      const container = directMessagesContainerRef.current;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [
    isChatDrawerOpen,
    chatViewMode,
    activeConversation?.pairKey,
    activeConversation?.messages.length,
  ]);

  const isAdminOrModerator =
    authenticatedUser?.role === UserRole.ADMIN ||
    authenticatedUser?.role === UserRole.MODERATOR;

  function handleSessionEstablished(session: AuthSessionResponse): void {
    setAccessToken(session.accessToken);
    setAuthenticatedUser(session.user);
    try {
      const serializedUser = JSON.stringify(session.user);
      window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, session.accessToken);
      window.localStorage.setItem(AUTH_USER_STORAGE_KEY, serializedUser);
      window.localStorage.setItem(LEGACY_TOKEN_STORAGE_KEY, session.accessToken);
      window.localStorage.setItem(LEGACY_USER_STORAGE_KEY, serializedUser);
    } catch {
      // ignore
    }
    if (
      location.pathname === '/' ||
      location.pathname.startsWith('/profile') ||
      location.pathname.startsWith('/auth')
    ) {
      navigate('/communities');
    }
  }

  function handleUserUpdated(updated: AuthenticatedUserAccount): void {
    setAuthenticatedUser(updated);
    try {
      const serialized = JSON.stringify(updated);
      window.localStorage.setItem(AUTH_USER_STORAGE_KEY, serialized);
      window.localStorage.setItem(LEGACY_USER_STORAGE_KEY, serialized);
    } catch {
      // ignore
    }
  }

  async function handleSignOut(): Promise<void> {
    if (accessToken && !accessToken.startsWith('local-session-')) {
      try {
        await fetch(`${apiBaseUrl}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          credentials: 'include',
        });
      } catch {
        // ignore network error on logout
      }
    }
    setAccessToken(null);
    setAuthenticatedUser(null);
    if (!IS_TEST_MODE) {
      setConversations([]);
      setActivePairKey('');
      setNotifications([]);
    }
    try {
      window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(AUTH_USER_STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_USER_STORAGE_KEY);
    } catch {
      // ignore
    }
    navigate('/profile');
  }

  async function handleToggleBlockUser(targetUser: PublicUserSummary): Promise<void> {
    const isCurrentlyBlocked = blockedUserIds.has(targetUser.id);
    const nextBlocked = new Set(blockedUserIds);

    if (isCurrentlyBlocked) {
      nextBlocked.delete(targetUser.id);
    } else {
      nextBlocked.add(targetUser.id);
    }
    setBlockedUserIds(nextBlocked);

    if (accessToken) {
      try {
        await fetch(`${apiBaseUrl}/profiles/${targetUser.id}/block`, {
          method: isCurrentlyBlocked ? 'DELETE' : 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          credentials: 'include',
        });
      } catch {
        // ignore if offline
      }
    }

    setInspectedUser((prev) =>
      prev && prev.id === targetUser.id
        ? {
            ...prev,
            canReceiveDirectMessage: isCurrentlyBlocked,
            isBlockedByViewer: !isCurrentlyBlocked,
          }
        : prev,
    );
  }

  function handleSendMessage(e: React.FormEvent): void {
    e.preventDefault();
    const trimmed = draftMessage.trim();
    if (!trimmed || !activeConversation) return;

    const tempId = `msg-${Date.now()}`;
    const targetPairKey = activeConversation.pairKey;
    const targetConversationId = activeConversation.conversationId;
    const targetContextLabel = activeConversation.contextLabel;

    setConversations((prev) =>
      prev.map((c) =>
        c.pairKey === targetPairKey
          ? {
              ...c,
              messages: [
                ...c.messages,
                {
                  id: tempId,
                  senderId: activeSelfId,
                  body: trimmed,
                  sentAtLabel: 'Just now',
                },
              ],
            }
          : c,
      ),
    );
    setDraftMessage('');

    if (accessToken && !accessToken.startsWith('local-session-')) {
      const targetPeerId = activeConversation.peer.id;
      const ensureConvIdPromise = targetConversationId
        ? Promise.resolve(targetConversationId)
        : fetch(`${apiBaseUrl}/conversations/open`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              recipientUserId: targetPeerId,
              contextLabel: targetContextLabel,
            }),
          })
            .then((res) => (res.ok ? res.json() : null))
            .then((conv: DirectConversationItem | null) => conv?.id ?? null);

      void ensureConvIdPromise
        .then((convId) => {
          if (!convId) return null;
          return fetch(`${apiBaseUrl}/conversations/${convId}/messages`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              body: trimmed,
              contextLabel: targetContextLabel,
            }),
          }).then((res) => (res.ok ? res.json() : null));
        })
        .then((saved: DirectMessageItem | null) => {
          if (!saved) return;
          setConversations((prev) =>
            prev.map((c) => {
              if (c.pairKey !== targetPairKey) {
                return c;
              }
              const alreadyAddedBySse = c.messages.some((m) => m.id === saved.id);
              const nextMessages = alreadyAddedBySse
                ? c.messages.filter((m) => m.id !== tempId)
                : c.messages.map((m) =>
                    m.id === tempId
                      ? {
                          id: saved.id,
                          senderId: saved.senderId,
                          body: saved.body,
                          sentAtLabel: formatSentTimeLabel(saved.createdAt),
                        }
                      : m,
                  );
              return {
                ...c,
                conversationId: saved.conversationId,
                messages: nextMessages,
              };
            }),
          );
        })
        .catch(() => {
          // keep optimistic message if offline
        });
    }
  }

  const CommunityComponent =
    remoteOverrides?.Community ?? CommunityComponentOverride ?? FederatedCommunityRemote;
  const NewsComponent = remoteOverrides?.News ?? FederatedNewsRemote;
  const RidesComponent = remoteOverrides?.Rides ?? FederatedRidesRemote;
  const HelpComponent = remoteOverrides?.Help ?? FederatedHelpRemote;
  const MechanicsComponent = remoteOverrides?.Mechanics ?? FederatedMechanicsRemote;
  const GarageComponent = remoteOverrides?.Garage ?? FederatedGarageRemote;
  const MarketplaceComponent = remoteOverrides?.Marketplace ?? FederatedMarketplaceRemote;
  const SplitsComponent = remoteOverrides?.Splits ?? FederatedSplitsRemote;

  function renderFederatedModule(
    remoteName: string,
    remoteUrl: string,
    element: React.ReactNode,
  ): React.JSX.Element {
    return (
      <RemoteErrorBoundary
        key={location.pathname}
        remoteName={remoteName}
        remoteUrl={remoteUrl}
      >
        <React.Suspense fallback={<RemoteLoadingState remoteName={remoteName} />}>
          {element}
        </React.Suspense>
      </RemoteErrorBoundary>
    );
  }

  const isNotificationsRoute =
    Boolean(authenticatedUser) && location.pathname.startsWith('/notifications');

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {isRestoringSession && <Loading label="Restoring session..." />}
      {/* WCAG 2.1 AA Skip-to-Content Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Top Global Navigation Header (hidden on full-screen routes like /notifications) */}
      {!isNotificationsRoute && (
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
                <Gauge className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight text-slate-900">
                  Riders<span className="text-primary-600">Club</span>
                </span>
                <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                  Enterprise Mobility & Rider Network
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {authenticatedUser && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setChatViewMode('list');
                    setIsChatDrawerOpen(true);
                    if (
                      typeof window !== 'undefined' &&
                      window.history?.pushState &&
                      !(window.history.state as { directChatOpen?: boolean } | null)?.directChatOpen
                    ) {
                      window.history.pushState(
                        {
                          ...((window.history.state as Record<string, unknown> | null) ?? {}),
                          directChatOpen: true,
                          directChatMode: 'list',
                        },
                        '',
                        window.location.href,
                      );
                    }
                  }}
                  aria-label="Open 1:1 Direct Messages Drawer"
                  className="relative"
                >
                  <MessageSquare className="h-4 w-4 text-primary-600" aria-hidden="true" />
                  <span className="hidden sm:inline">Messages</span>
                  {totalUnreadMessages > 0 && (
                    <span
                      aria-label={`${totalUnreadMessages} unread messages`}
                      className="ml-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary-600 px-1.5 text-[11px] font-bold text-white"
                    >
                      {totalUnreadMessages}
                    </span>
                  )}
                </Button>

                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Notifications"
                  onClick={() => navigate('/notifications')}
                  title="Notifications"
                  className="relative"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {totalUnreadNotifications > 0 && (
                    <span
                      aria-label={`${totalUnreadNotifications} unread notifications`}
                      className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold text-white"
                    >
                      {totalUnreadNotifications}
                    </span>
                  )}
                </Button>

                <Link
                  to="/profile"
                  aria-label="My Profile and Account Settings"
                  className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 p-1 text-xs font-semibold text-slate-800 transition-colors hover:bg-primary-50 hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 md:pr-3"
                >
                  <Avatar
                    src={authenticatedUser.profile.avatarUrl}
                    alt={activeSelfDisplayName}
                    fallbackText={activeSelfDisplayName}
                    size="sm"
                  />
                  <span className="hidden md:inline">
                    {activeSelfDisplayName} ({authenticatedUser.role})
                  </span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      )}

      {/* Main Content Grid with Desktop Left Rail (Navigation visible only after sign-in, hidden on full-screen routes) */}
      <div
        className={
          isNotificationsRoute
            ? 'flex w-full flex-1 flex-col'
            : 'mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 pb-24 pt-6 sm:px-6 md:pb-12'
        }
      >
        {authenticatedUser && !isNotificationsRoute ? (
          <aside
            aria-label="Desktop Navigation"
            className="hidden w-60 shrink-0 flex-col justify-between md:flex"
          >
            <nav className="space-y-1">
              <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-800">
                Core Experience
              </p>
              {[
                { to: '/communities', label: 'Communities', icon: Compass },
                { to: '/news', label: 'News', icon: BookOpen },
                { to: '/rides', label: 'Group Rides', icon: Car },
                { to: '/splits', label: 'Splits', icon: Receipt },
                { to: '/help', label: 'Roadside Help', icon: AlertTriangle, highlight: true },
                { to: '/garage', label: 'My Garage', icon: Shield },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-primary-600 text-white shadow-sm'
                          : item.highlight
                            ? 'text-amber-950 hover:bg-black/10'
                            : 'text-slate-900 hover:bg-black/10'
                      }`
                    }
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {item.label}
                    </span>
                  </NavLink>
                );
              })}

              <p className="px-3 pb-2 pt-5 text-xs font-semibold uppercase tracking-wider text-slate-800">
                Directory & Commerce
              </p>
              {[
                { to: '/marketplace', label: 'Marketplace', icon: ShoppingBag },
                { to: '/mechanics', label: 'Mechanics', icon: Wrench },
                { to: '/profile', label: 'Profile & Auth', icon: User },
                ...(isAdminOrModerator
                  ? [{ to: '/admin', label: 'Admin & Safety', icon: ShieldAlert }]
                  : []),
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-primary-600 text-white shadow-sm'
                          : 'text-slate-900 hover:bg-black/10'
                      }`
                    }
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {item.label}
                    </span>
                  </NavLink>
                );
              })}
            </nav>

            <Card className="mt-6 bg-primary-950 text-white border-none">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-primary-200">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Signed In ({authenticatedUser.role})</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  All rider modules unlocked.{' '}
                  {isAdminOrModerator
                    ? 'Admin & Safety moderation console enabled.'
                    : 'Standard Rider access active.'}
                </p>
              </CardContent>
            </Card>
          </aside>
        ) : null}

        {/* Active Route Viewport */}
        <main id="main-content" key={accessToken ?? "guest"} tabIndex={-1} className="flex min-w-0 flex-1 flex-col focus:outline-none">
          {!authenticatedUser ? (
            <div className="space-y-6">
              <div className="relative rounded-2xl bg-gradient-to-r from-primary-950 via-primary-900 to-primary-700 px-5 py-4 pr-12 text-white shadow-md sm:px-6 sm:pr-14">
                <div className="absolute right-2.5 top-2.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Toggle page description"
                    aria-expanded={showWelcomeInfo}
                    title="Page information"
                    onClick={() => setShowWelcomeInfo((prev) => !prev)}
                    className="h-7 w-7 text-primary-100 hover:bg-white/15 hover:text-white"
                  >
                    <Info className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  {showWelcomeInfo && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        aria-hidden="true"
                        onClick={() => setShowWelcomeInfo(false)}
                      />
                      <div
                        role="dialog"
                        aria-label="Page information"
                        className="absolute right-0 top-full z-50 mt-1.5 w-72 rounded-xl border border-primary-200 bg-primary-50 p-3.5 text-xs leading-relaxed text-primary-950 shadow-lg sm:w-80"
                      >
                        <p>
                          Sign in with Phone OTP or Google below to unlock Communities, News, Group
                          Rides, Roadside Help, My Garage, Mechanics, and Marketplace.
                        </p>
                      </div>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                    Welcome to RidersClub
                  </h1>
                  <Badge className="border-white/25 bg-white/15 text-white">
                    Authentication Required
                  </Badge>
                </div>
              </div>
              <AuthAndProfileView
                apiBaseUrl={apiBaseUrl}
                currentUser={authenticatedUser}
                accessToken={accessToken}
                onSessionEstablished={handleSessionEstablished}
                onUserUpdated={handleUserUpdated}
                onSignOut={() => void handleSignOut()}
              />
            </div>
          ) : (
            <Routes>
              <Route
                path="/"
                element={renderFederatedModule(
                  'Communities',
                  'http://localhost:5001/remoteEntry.js',
                  <CommunityComponent initialSection="communities" />,
                )}
              />
              <Route
                path="/communities/*"
                element={renderFederatedModule(
                  'Communities',
                  'http://localhost:5001/remoteEntry.js',
                  <CommunityComponent initialSection="communities" />,
                )}
              />
              <Route
                path="/news/*"
                element={renderFederatedModule(
                  'News',
                  'http://localhost:5007/remoteEntry.js',
                  <NewsComponent />,
                )}
              />
              <Route
                path="/rides/*"
                element={renderFederatedModule(
                  'Group Rides',
                  'http://localhost:5002/remoteEntry.js',
                  <RidesComponent />,
                )}
              />
              <Route
                path="/help/*"
                element={renderFederatedModule(
                  'Roadside Help',
                  'http://localhost:5003/remoteEntry.js',
                  <HelpComponent />,
                )}
              />
              <Route
                path="/mechanics/*"
                element={renderFederatedModule(
                  'Mechanics',
                  'http://localhost:5004/remoteEntry.js',
                  <MechanicsComponent />,
                )}
              />
              <Route
                path="/garage/*"
                element={renderFederatedModule(
                  'My Garage',
                  'http://localhost:5005/remoteEntry.js',
                  <GarageComponent />,
                )}
              />
              <Route
                path="/marketplace/*"
                element={renderFederatedModule(
                  'Marketplace',
                  'http://localhost:5006/remoteEntry.js',
                  <MarketplaceComponent />,
                )}
              />
              <Route
                path="/splits/*"
                element={renderFederatedModule(
                  'Splits',
                  'http://localhost:5008/remoteEntry.js',
                  <SplitsComponent />,
                )}
              />
              <Route
                path="/profile/*"
                element={
                  <AuthAndProfileView
                    apiBaseUrl={apiBaseUrl}
                    currentUser={authenticatedUser}
                    accessToken={accessToken}
                    onSessionEstablished={handleSessionEstablished}
                    onUserUpdated={handleUserUpdated}
                    onSignOut={() => void handleSignOut()}
                  />
                }
              />
              <Route
                path="/auth/*"
                element={
                  <AuthAndProfileView
                    apiBaseUrl={apiBaseUrl}
                    currentUser={authenticatedUser}
                    accessToken={accessToken}
                    onSessionEstablished={handleSessionEstablished}
                    onUserUpdated={handleUserUpdated}
                    onSignOut={() => void handleSignOut()}
                  />
                }
              />
              <Route
                path="/admin/*"
                element={
                  <AdminModerationView
                    apiBaseUrl={apiBaseUrl}
                    currentUser={authenticatedUser}
                    accessToken={accessToken}
                  />
                }
              />
              <Route
                path="/notifications/*"
                element={
                  <NotificationsView
                    notifications={notifications}
                    isLoading={isNotificationsLoading}
                    onBack={() => navigate(-1)}
                    onMarkAllRead={handleMarkAllNotificationsRead}
                    onMarkAsRead={handleMarkNotificationRead}
                    onNavigateLink={(linkPath) => navigate(linkPath)}
                  />
                }
              />
              <Route path="*" element={<NotFoundRouteView />} />
            </Routes>
          )}
        </main>
      </div>

      {/* Mobile Bottom Priority Navigation Bar (Visible only after sign-in, hidden on full-screen routes) */}
      {authenticatedUser && !isNotificationsRoute ? (
        <nav
          aria-label="Mobile Primary Navigation"
          className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-slate-200 bg-white px-2 shadow-lg md:hidden"
        >
          <NavLink
            to="/communities"
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
                isActive || location.pathname === '/'
                  ? 'text-primary-600'
                  : 'text-slate-600'
              }`
            }
          >
            <Compass className="h-5 w-5" aria-hidden="true" />
            <span>Communities</span>
          </NavLink>

          <NavLink
            to="/rides"
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
                isActive ? 'text-primary-600' : 'text-slate-600'
              }`
            }
          >
            <Car className="h-5 w-5" aria-hidden="true" />
            <span>Rides</span>
          </NavLink>

          <NavLink
            to="/help"
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
                isActive ? 'text-primary-600' : 'text-slate-600'
              }`
            }
          >
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            <span>Help</span>
          </NavLink>

          <NavLink
            to="/garage"
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
                isActive ? 'text-primary-600' : 'text-slate-600'
              }`
            }
          >
            <Shield className="h-5 w-5" aria-hidden="true" />
            <span>Garage</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setIsMobileMoreOpen((v) => !v)}
            aria-expanded={isMobileMoreOpen}
            aria-label="More navigation destinations"
            className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium text-slate-600"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>
      ) : null}

      {/* Mobile Secondary Navigation Sheet */}
      {authenticatedUser && isMobileMoreOpen && (
        <div
          role="dialog"
          aria-label="Secondary Navigation Menu"
          onClick={() => setIsMobileMoreOpen(false)}
          className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/40 backdrop-blur-xs md:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="rounded-t-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-sm font-bold text-slate-900">More in RidersClub</span>
              <Button variant="ghost" size="icon" onClick={() => setIsMobileMoreOpen(false)}>
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {[
                { to: '/news', label: 'News', icon: BookOpen },
                { to: '/splits', label: 'Splits', icon: Receipt },
                { to: '/marketplace', label: 'Marketplace', icon: ShoppingBag },
                { to: '/mechanics', label: 'Mechanics', icon: Wrench },
                ...(isAdminOrModerator
                  ? [{ to: '/admin', label: 'Admin & Safety', icon: ShieldAlert }]
                  : []),
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setIsMobileMoreOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm font-medium text-slate-800 hover:bg-primary-50 hover:text-primary-700"
                  >
                    <Icon className="h-4 w-4 text-primary-600" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen 1:1 Direct Messaging View */}
      {isChatDrawerOpen && (
        <div
          role="dialog"
          aria-label="Individual Direct Chat Drawer"
          className="fixed inset-0 z-50 flex flex-col bg-background"
        >
          {/* Top Header Bar */}
          <div className="border-b border-slate-200 bg-primary-900 py-3 pl-2 pr-4 text-white shadow-sm sm:px-6 sm:py-3.5">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 sm:gap-3">
              {chatViewMode === 'conversation' && activeConversation ? (
                <div className="flex min-w-0 items-center gap-1 sm:gap-2.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setChatViewMode('list');
                      if (
                        typeof window !== 'undefined' &&
                        (window.history.state as { directChatFromList?: boolean } | null)
                          ?.directChatFromList
                      ) {
                        window.history.back();
                      }
                    }}
                    aria-label="Back to all chats"
                    className="h-8 w-7 shrink-0 px-0 text-white hover:bg-primary-800 hover:text-white sm:h-9 sm:w-9"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </Button>
                  <button
                    type="button"
                    aria-label={activeConversation.peer.displayName}
                    onClick={() => setInspectedUser(activeConversation.peer)}
                    className="flex min-w-0 items-center gap-2 rounded-lg px-1 py-1 text-left transition-colors hover:bg-primary-800 sm:gap-2.5 sm:px-2"
                  >
                    <Avatar
                      src={activeConversation.peer.avatarUrl}
                      alt={activeConversation.peer.displayName}
                      fallbackText={activeConversation.peer.displayName}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        Chatting with {activeConversation.peer.displayName}
                      </p>
                      {activeConversation.contextLabel && (
                        <p className="truncate text-[11px] text-primary-200">
                          Initiated from {activeConversation.contextLabel}
                        </p>
                      )}
                    </div>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <MessageSquare className="h-5 w-5 text-primary-200" aria-hidden="true" />
                  <h2 className="text-base font-bold sm:text-lg">
                    Private Messaging ({conversations.length})
                  </h2>
                </div>
              )}

              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setIsChatDrawerOpen(false);
                  if (typeof window !== 'undefined') {
                    const state = window.history.state as {
                      directChatOpen?: boolean;
                      directChatFromList?: boolean;
                    } | null;
                    if (state?.directChatFromList) {
                      window.history.go(-2);
                    } else if (state?.directChatOpen) {
                      window.history.back();
                    }
                  }
                }}
                aria-label="Close Direct Messages Drawer"
                className="shrink-0 text-white hover:bg-primary-800 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
          </div>

          {/* Full-Screen Body: Either Full-Screen All Chats List OR Full-Screen Conversation */}
          {chatViewMode === 'list' || !activeConversation ? (
            <div className="flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
                {conversations.length === 0 ? (
                  <EmptyState
                    fullHeight
                    title="No conversations yet"
                    description="Click on any rider profile across Communities, News, Rides, Help, Mechanics, or Marketplace to start a 1:1 chat."
                  />
                ) : (
                  <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    {conversations.map((thread) => {
                      const lastMessage = thread.messages[thread.messages.length - 1];
                      return (
                        <button
                          key={thread.pairKey}
                          type="button"
                          aria-label={thread.peer.displayName}
                          onClick={() => {
                            setActivePairKey(thread.pairKey);
                            setChatViewMode('conversation');
                            if (
                              typeof window !== 'undefined' &&
                              window.history?.pushState &&
                              !(window.history.state as { directChatFromList?: boolean } | null)
                                ?.directChatFromList
                            ) {
                              window.history.pushState(
                                {
                                  ...((window.history.state as Record<string, unknown> | null) ??
                                    {}),
                                  directChatOpen: true,
                                  directChatMode: 'conversation',
                                  directChatFromList: true,
                                },
                                '',
                                window.location.href,
                              );
                            }
                            setConversations((prev) =>
                              prev.map((c) =>
                                c.pairKey === thread.pairKey ? { ...c, unreadCount: 0 } : c,
                              ),
                            );
                            if (accessToken && thread.conversationId && thread.unreadCount > 0) {
                              void fetch(
                                `${apiBaseUrl}/conversations/${thread.conversationId}/read`,
                                {
                                  method: 'POST',
                                  headers: { Authorization: `Bearer ${accessToken}` },
                                },
                              ).catch(() => {});
                            }
                          }}
                          className="flex w-full items-center gap-4 px-4 py-4 text-left transition-colors hover:bg-slate-50 sm:px-6"
                        >
                          <Avatar
                            src={thread.peer.avatarUrl}
                            alt={thread.peer.displayName}
                            fallbackText={thread.peer.displayName}
                            size="md"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`truncate text-sm ${
                                  thread.unreadCount > 0
                                    ? 'font-bold text-slate-900'
                                    : 'font-semibold text-slate-800'
                                }`}
                              >
                                {thread.peer.displayName}
                              </span>
                              {lastMessage && (
                                <span className="shrink-0 text-xs text-slate-400">
                                  {lastMessage.sentAtLabel}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <p className="truncate text-xs text-slate-500">
                                {lastMessage
                                  ? `${lastMessage.senderId === activeSelfId ? 'You: ' : ''}${lastMessage.body}`
                                  : thread.contextLabel ?? 'Tap to open conversation'}
                              </p>
                              {thread.unreadCount > 0 ? (
                                <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold text-white">
                                  {thread.unreadCount}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-hidden bg-white shadow-sm sm:my-4 sm:rounded-2xl sm:border sm:border-slate-200">
              <div
                ref={directMessagesContainerRef}
                className="bg-mountain-chat flex-1 space-y-3 overflow-y-auto p-4 sm:p-6"
              >
                {activeConversation.messages.length === 0 ? (
                  <EmptyState
                    title={`Start chatting with ${activeConversation.peer.displayName}`}
                    description="Send a message below to start your conversation."
                  />
                ) : (
                  activeConversation.messages.map((msg) => {
                    const isMe = msg.senderId === activeSelfId;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                            isMe
                              ? 'bg-primary-600 text-white'
                              : 'border border-slate-200/80 bg-white/95 text-slate-900'
                          }`}
                        >
                          {msg.body}
                        </div>
                        <span className="mt-1 rounded bg-white/75 px-1.5 py-0.5 text-[10px] text-slate-500">
                          {msg.sentAtLabel}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSendMessage}
                className="flex items-center gap-2.5 border-t border-slate-200 p-4 sm:px-6"
              >
                <input
                  type="text"
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                  placeholder={`Message ${activeConversation.peer.displayName}...`}
                  aria-label={`Message ${activeConversation.peer.displayName}`}
                  className="h-11 flex-1 rounded-xl border border-slate-300 px-4 text-sm focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-600/20"
                />
                <Button type="submit" size="icon" aria-label="Send message">
                  <Send className="h-4 w-4" aria-hidden="true" />
                </Button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* User Profile Inspector Modal with Block/Unblock & Direct Chat */}
      {inspectedUser && (
        <div
          role="dialog"
          aria-label={`Profile details for ${inspectedUser.displayName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
        >
          <Card className="w-full max-w-md">
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle>{inspectedUser.displayName}</CardTitle>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setInspectedUser(null)}
                aria-label="Close profile dialog"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <UserProfileCard user={inspectedUser} contextLabel="Profile Modal" />

              {inspectedUser.publicPhoneNumber && (
                <p className="text-xs text-slate-600">
                  <strong>Public Phone:</strong> {inspectedUser.publicPhoneNumber}
                </p>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-500">
                  {blockedUserIds.has(inspectedUser.id)
                    ? 'You have blocked this user (messaging disabled)'
                    : 'Safety & privacy controls'}
                </span>
                <Button
                  size="sm"
                  variant={blockedUserIds.has(inspectedUser.id) ? 'outline' : 'destructive'}
                  onClick={() => void handleToggleBlockUser(inspectedUser)}
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  {blockedUserIds.has(inspectedUser.id) ? 'Unblock User' : 'Block User'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function NotFoundRouteView(): React.JSX.Element {
  return (
    <EmptyState
      title="Route Not Found"
      description="The requested RidersClub URL does not match any active micro-frontend route."
      action={
        <Link
          to="/communities"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          Return to Explore
        </Link>
      }
    />
  );
}

export default ShellApp;
