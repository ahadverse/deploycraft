'use client';

import { apiFetch } from '@deploycraft/api-client';
import { authUserSchema, type AuthUser } from '@deploycraft/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, LogOut, Settings } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { UserAvatar } from '@/components/user-avatar';
import { AccountUsage } from '@/features/analytics';
import { dateOnly } from '@/lib/format';

async function getMe(): Promise<AuthUser> {
  const parsed = authUserSchema.safeParse(await apiFetch<unknown>('/me'));
  if (!parsed.success) throw new Error('The server returned an invalid user profile');
  return parsed.data;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate font-medium">{children}</span>
    </div>
  );
}

/** An account to sign in with: linked, or the button that links it to this one. */
function Account({ name, on, readOnly }: { name: string; on: boolean; readOnly: boolean }) {
  return (
    <Row label={name}>
      {on ? (
        <StatusBadge status="ACTIVE">Connected</StatusBadge>
      ) : readOnly ? (
        <StatusBadge status="IDLE">Not connected</StatusBadge>
      ) : (
        <Button
          size="sm"
          variant="outline"
          render={<a href={`/api/v1/auth/${name.toLowerCase()}?connect=1&next=%2Fsettings`} />}
        >
          <Link2 />
          Connect
        </Button>
      )}
    </Row>
  );
}

/** What came back from connecting an account (?google=connected or ?google_error=...). */
function ConnectNotice() {
  const params = useSearchParams();
  const error = params.get('github_error') ?? params.get('google_error');
  if (error) {
    return (
      <p
        role="alert"
        className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
      >
        {error}
      </p>
    );
  }
  const connected =
    params.get('github') === 'connected'
      ? 'GitHub is connected. You can import repositories now.'
      : params.get('google') === 'connected'
        ? 'Google is connected. You can sign in with it now.'
        : null;
  return connected ? (
    <p role="status" className="rounded-md border px-3 py-2 text-sm">
      {connected}
    </p>
  ) : null;
}

/** /settings: the signed-in user's profile, linked accounts and sign out. */
export function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: getMe });

  const logout = useMutation({
    mutationFn: () => apiFetch<void>('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      queryClient.clear();
      router.replace('/login');
      router.refresh();
    },
    onError: (error) => toast.error(error.message || 'Could not sign out'),
  });

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        icon={Settings}
        title="Settings"
        description="Your profile and connected accounts."
      />

      <Suspense>
        <ConnectNotice />
      </Suspense>

      {me.isPending ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : me.isError ? (
        <EmptyState
          tone="error"
          title="Could not load your profile"
          description={me.error.message}
          action={<Button onClick={() => void me.refetch()}>Try again</Button>}
        />
      ) : (
        <div className="stagger grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
              <CardDescription>From the account you signed in with</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex items-center gap-3">
                <UserAvatar user={me.data} className="size-12" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{me.data.name ?? 'No name'}</p>
                  <p className="truncate text-muted-foreground">{me.data.email ?? 'No email'}</p>
                </div>
              </div>
              <Row label="Plan">
                <Badge variant="secondary">{me.data.plan.name}</Badge>
              </Row>
              <Row label="Member since">{dateOnly(me.data.createdAt)}</Row>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Connected accounts</CardTitle>
              <CardDescription>Accounts you can sign in with</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <Account
                name="GitHub"
                on={me.data.githubId !== null}
                readOnly={Boolean(me.data.impersonatedBy)}
              />
              {me.data.githubId === null && (
                <p className="text-xs text-muted-foreground">
                  Importing a repository needs a connected GitHub account.
                </p>
              )}
              <Account
                name="Google"
                on={me.data.googleConnected}
                readOnly={Boolean(me.data.impersonatedBy)}
              />
              <div className="border-t pt-4">
                <Button
                  variant="outline"
                  disabled={logout.isPending}
                  onClick={() => logout.mutate()}
                >
                  <LogOut />
                  {logout.isPending ? 'Signing out…' : 'Sign out'}
                </Button>
              </div>
            </CardContent>
          </Card>
          <div className="md:col-span-2">
            <AccountUsage />
          </div>
        </div>
      )}
    </div>
  );
}
