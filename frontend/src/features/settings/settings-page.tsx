'use client';

import { apiFetch } from '@deploycraft/api-client';
import { authUserSchema, type AuthUser } from '@deploycraft/shared';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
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
import { Link2, LogOut } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { toast } from 'sonner';

async function getMe(): Promise<AuthUser> {
  const parsed = authUserSchema.safeParse(await apiFetch<unknown>('/me'));
  if (!parsed.success) throw new Error('The server returned an invalid user profile');
  return parsed.data;
}

const initials = (user: AuthUser) =>
  (user.name ?? user.email ?? '?')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate font-medium">{children}</span>
    </div>
  );
}

function Connected({ on }: { on: boolean }) {
  return on ? <Badge>Connected</Badge> : <Badge variant="outline">Not connected</Badge>;
}

/** What came back from "Connect GitHub" (?github=connected or ?github_error=...). */
function GithubNotice() {
  const params = useSearchParams();
  const error = params.get('github_error');
  if (error) {
    return (
      <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
        {error}
      </p>
    );
  }
  if (params.get('github') === 'connected') {
    return (
      <p role="status" className="rounded-md border px-3 py-2 text-sm">
        GitHub is connected. You can import repositories now.
      </p>
    );
  }
  return null;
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
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Your profile and connected accounts.</p>
      </div>

      <Suspense>
        <GithubNotice />
      </Suspense>

      {me.isPending ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : me.isError ? (
        <EmptyState
          title="Could not load your profile"
          description={me.error.message}
          action={<Button onClick={() => void me.refetch()}>Try again</Button>}
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
              <CardDescription>From the account you signed in with</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex items-center gap-3">
                <Avatar className="size-12">
                  {me.data.avatar ? <AvatarImage src={me.data.avatar} alt="" /> : null}
                  <AvatarFallback>{initials(me.data)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate font-medium">{me.data.name ?? 'No name'}</p>
                  <p className="truncate text-muted-foreground">{me.data.email ?? 'No email'}</p>
                </div>
              </div>
              <Row label="Plan">
                <Badge variant="secondary">{me.data.plan.name}</Badge>
              </Row>
              <Row label="Projects allowed">{me.data.plan.maxProjects}</Row>
              <Row label="Build minutes">{me.data.plan.buildMinutes} / month</Row>
              <Row label="Member since">{new Date(me.data.createdAt).toLocaleDateString()}</Row>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Connected accounts</CardTitle>
              <CardDescription>Accounts you can sign in with</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <Row label="GitHub">
                {me.data.githubId === null && !me.data.impersonatedBy ? (
                  <Button
                    size="sm"
                    variant="outline"
                    render={<a href="/api/v1/auth/github?connect=1&next=%2Fsettings" />}
                  >
                    <Link2 />
                    Connect
                  </Button>
                ) : (
                  <Connected on={me.data.githubId !== null} />
                )}
              </Row>
              {me.data.githubId === null && (
                <p className="text-xs text-muted-foreground">
                  Importing a repository needs a connected GitHub account.
                </p>
              )}
              <Row label="Google">
                <Connected on={me.data.googleConnected} />
              </Row>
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
        </div>
      )}
    </div>
  );
}
