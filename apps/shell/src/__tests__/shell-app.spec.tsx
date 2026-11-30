import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  AccountStatus,
  DirectMessagePrivacy,
  UserRole,
  type AuthenticatedUserAccount,
} from '@ridersclub/types';
import { openDirectChatWithUser } from '@ridersclub/ui';
import { ShellApp } from '../ShellApp.js';

afterEach(() => {
  cleanup();
});

const MOCK_NORMAL_RIDER_USER: AuthenticatedUserAccount = {
  id: 'user-normal-rider-1',
  email: 'dhivyal@ridersclub.dev',
  phoneNumber: '+919845012345',
  hasGoogleLinked: true,
  role: UserRole.USER,
  accountStatus: AccountStatus.ACTIVE,
  allowDirectMessages: DirectMessagePrivacy.EVERYONE,
  profile: {
    id: 'prof-test-1',
    userId: 'user-normal-rider-1',
    username: 'dhivyal_rc',
    displayName: 'Dhivyal Rider',
    bio: 'RidersClub Member • Touring & Garage Enthusiast',
    avatarUrl: null,
    city: 'Bengaluru',
    showPhone: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
};

const MOCK_ADMIN_USER: AuthenticatedUserAccount = {
  ...MOCK_NORMAL_RIDER_USER,
  id: 'user-admin-1',
  email: 'admin@ridersclub.dev',
  role: UserRole.ADMIN,
  profile: {
    ...MOCK_NORMAL_RIDER_USER.profile,
    userId: 'user-admin-1',
    username: 'rc_admin',
    displayName: 'RidersClub Admin',
  },
};

function MockFederatedCommunity({
  initialSection = 'communities',
}: {
  initialSection?: 'communities' | 'news';
}): React.JSX.Element {
  return (
    <div>
      <h2>Mock Federated Community ({initialSection})</h2>
      <button
        type="button"
        onClick={() =>
          openDirectChatWithUser(
            {
              id: 'user-remote-author',
              displayName: 'Ananya Verma',
              username: 'ananya_gt',
              avatarUrl: null,
              bio: 'Continental GT 650 rider',
              city: 'Hyderabad',
              role: UserRole.USER,
              canReceiveDirectMessage: true,
            },
            'News: Valve Clearance Guide',
          )
        }
      >
        Trigger Chat From Remote
      </button>
    </div>
  );
}

describe('ShellApp host micro-frontend & Phase 4 multi-remote orchestration', () => {
  it('renders global navigation and mounts federated Community view for an authenticated normal rider (USER) while hiding Admin & Safety tab', () => {
    render(
      <MemoryRouter initialEntries={['/communities']}>
        <ShellApp
          CommunityComponentOverride={MockFederatedCommunity}
          initialAuthenticatedUser={MOCK_NORMAL_RIDER_USER}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Mock Federated Community \(communities\)/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Open 1:1 Direct Messages Drawer/i })).toBeTruthy();
    // Normal rider sees all core rider tabs, but NOT Admin & Safety
    expect(screen.queryByRole('link', { name: /Admin & Safety/i })).toBeNull();
  });

  it('opens global 1:1 Chat Drawer when a federated remote dispatches openDirectChatWithUser', () => {
    render(
      <MemoryRouter initialEntries={['/communities']}>
        <ShellApp
          CommunityComponentOverride={MockFederatedCommunity}
          initialAuthenticatedUser={MOCK_NORMAL_RIDER_USER}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('Trigger Chat From Remote'));

    expect(screen.getByRole('dialog', { name: /Individual Direct Chat Drawer/i })).toBeTruthy();
    expect(screen.getByText('Chatting with Ananya Verma')).toBeTruthy();
    expect(screen.getByText(/Initiated from News: Valve Clearance Guide/i)).toBeTruthy();
  });

  it('supports direct URL navigation across all 6 federated remotes (Rides, Help, Mechanics, Garage, Marketplace, News) once signed in', async () => {
    const routesToVerify: Array<{ path: string; expectedHeading: RegExp }> = [
      { path: '/news', expectedHeading: /^News$/i },
      { path: '/rides', expectedHeading: /Group Ride Organization/i },
      { path: '/help', expectedHeading: /Roadside Assistance & Peer Help/i },
      { path: '/mechanics', expectedHeading: /Mechanics & Service Providers/i },
      { path: '/garage', expectedHeading: /My Garage & Service Logbook/i },
      { path: '/marketplace', expectedHeading: /Secondhand Cars & Bikes Marketplace/i },
    ];

    for (const route of routesToVerify) {
      cleanup();
      render(
        <MemoryRouter initialEntries={[route.path]}>
          <ShellApp initialAuthenticatedUser={MOCK_NORMAL_RIDER_USER} />
        </MemoryRouter>,
      );

      expect(await screen.findByText(route.expectedHeading, {}, { timeout: 5000 })).toBeTruthy();
    }
  }, 20000);

  it('isolates remote loading failures in RemoteErrorBoundary and recovers when navigating to another route', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function OfflineRidesRemote(): React.JSX.Element {
      throw new Error('Failed to fetch http://localhost:5002/remoteEntry.js');
    }

    render(
      <MemoryRouter initialEntries={['/rides']}>
        <ShellApp
          initialAuthenticatedUser={MOCK_NORMAL_RIDER_USER}
          remoteOverrides={{
            Rides: OfflineRidesRemote,
            Community: MockFederatedCommunity,
          }}
        />
      </MemoryRouter>,
    );

    // Error boundary catches the broken Rides remote
    expect(
      screen.getByText(/Group Rides Micro-Frontend Unavailable/i),
    ).toBeTruthy();
    expect(
      screen.getByText(/Failed to fetch http:\/\/localhost:5002\/remoteEntry.js/i),
    ).toBeTruthy();

    // Navigating via the Shell sidebar to Communities recovers cleanly
    const communitiesLinks = screen.getAllByRole('link', { name: /Communities/i });
    fireEvent.click(communitiesLinks[0]!);

    expect(screen.getByText(/Mock Federated Community \(communities\)/i)).toBeTruthy();

    spy.mockRestore();
  });

  it('requires sign-in first and hides navigation tabs when signed out', () => {
    render(
      <MemoryRouter initialEntries={['/communities']}>
        <ShellApp initialAuthenticatedUser={null} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Welcome to RidersClub')).toBeTruthy();
    expect(screen.getByText('Sign In with Username & Password')).toBeTruthy();
    expect(screen.getByText('Continue with Google')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Sign In$/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Sign Up$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Sign In with Google/i })).toBeTruthy();
    expect(screen.queryByLabelText('Desktop Navigation')).toBeNull();
  });

  it('deduplicates 1:1 conversations when triggered multiple times for the same peer and sends messages', () => {
    render(
      <MemoryRouter initialEntries={['/communities']}>
        <ShellApp
          CommunityComponentOverride={MockFederatedCommunity}
          initialAuthenticatedUser={MOCK_NORMAL_RIDER_USER}
        />
      </MemoryRouter>,
    );

    const triggerBtn = screen.getByText('Trigger Chat From Remote');
    fireEvent.click(triggerBtn);
    fireEvent.click(triggerBtn);

    const ananyaTabs = screen.getAllByRole('button', { name: 'Ananya Verma' });
    expect(ananyaTabs).toHaveLength(1);

    const messageInput = screen.getByLabelText('Message Ananya Verma');
    fireEvent.change(messageInput, {
      target: { value: 'Hey Ananya, thanks for the 650 twin valve clearance specs!' },
    });
    fireEvent.submit(messageInput.closest('form')!);

    expect(
      screen.getByText('Hey Ananya, thanks for the 650 twin valve clearance specs!'),
    ).toBeTruthy();
  });

  it('renders Phase 13 Admin & Moderation Center on /admin for ADMIN users, actions a report, and logs an immutable audit entry', () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <ShellApp initialAuthenticatedUser={MOCK_ADMIN_USER} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /Admin & Safety/i })).toBeTruthy();
    expect(screen.getByText('Administrator & Moderation Center')).toBeTruthy();
    expect(screen.getByTestId('open-reports-count').textContent).toBe('2');

    // Action the first open report
    const actionBtn = screen.getByRole('button', {
      name: /Action report for 2022 Yamaha R15 V4/i,
    });
    fireEvent.click(actionBtn);

    // Open reports count drops to 1 and audit log records LISTING_MODERATED_ACTIONED
    expect(screen.getByTestId('open-reports-count').textContent).toBe('1');
    expect(screen.getByText('LISTING_MODERATED_ACTIONED')).toBeTruthy();
  });

  it('navigates from top Notification button to /notifications page with back button, Notification heading, 3-dot Mark all read menu, and live SSE updates', async () => {
    window.localStorage.setItem('ridersclub:access_token', 'test-jwt-token');
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/auth/me')) {
        return {
          ok: true,
          json: async () => MOCK_NORMAL_RIDER_USER,
        };
      }
      if (url.endsWith('/notifications')) {
        return {
          ok: true,
          json: async () => [],
        };
      }
      if (url.endsWith('/notifications/read-all')) {
        return {
          ok: true,
          json: async () => ({ updatedCount: 1 }),
        };
      }
      return {
        ok: true,
        json: async () => [],
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    let capturedOnMessage: ((evt: MessageEvent) => void) | null = null;
    class MockEventSource {
      onmessage: ((evt: MessageEvent) => void) | null = null;
      addEventListener(type: string, cb: (evt: MessageEvent) => void): void {
        if (type === 'notification.created') {
          capturedOnMessage = cb;
        }
      }
      close(): void {}
    }
    vi.stubGlobal('EventSource', MockEventSource);

    render(
      <MemoryRouter initialEntries={['/']}>
        <ShellApp initialAuthenticatedUser={MOCK_NORMAL_RIDER_USER} />
      </MemoryRouter>,
    );

    // Click top Notification button
    const bellButton = screen.getByRole('button', { name: 'Notifications' });
    fireEvent.click(bellButton);

    // Verify header has Back button, "Notifications" heading, and 3-dot menu
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeTruthy();
    const menuButton = screen.getByRole('button', { name: 'Notification options' });
    expect(menuButton).toBeTruthy();

    // Wait for initial notifications fetch to settle
    await screen.findByText('No notifications yet');

    // Simulate live SSE notification arriving without page refresh
    React.act(() => {
      capturedOnMessage?.(
        new MessageEvent('notification.created', {
          data: JSON.stringify({
            type: 'notification.created',
            recipientUserId: MOCK_NORMAL_RIDER_USER.id,
            notification: {
              id: 'notif-live-1',
              userId: MOCK_NORMAL_RIDER_USER.id,
              type: 'HELP_REQUEST_NEARBY',
              title: 'Roadside help requested nearby',
              body: 'Karthik Nair requested flat tire help near Indiranagar, Bengaluru.',
              linkPath: '/help',
              referenceId: 'help-1',
              isRead: false,
              readAt: null,
              createdAt: new Date().toISOString(),
            },
          }),
        }),
      );
    });

    // Verify app header, sidebar, and mobile footer are hidden for full-screen view
    expect(screen.queryByRole('navigation', { name: 'Desktop Navigation' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Mobile Primary Navigation' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull();

    expect(screen.getByText('Roadside help requested nearby')).toBeTruthy();
    expect(screen.getByText('1 unread notification')).toBeTruthy();

    // Open 3-dot menu and click "Mark all read"
    fireEvent.click(menuButton);
    const markAllReadItem = screen.getByRole('menuitem', { name: 'Mark all read' });
    fireEvent.click(markAllReadItem);

    expect(screen.queryByText('1 unread notification')).toBeNull();

    vi.unstubAllGlobals();
    window.localStorage.removeItem('ridersclub:access_token');
  });
});