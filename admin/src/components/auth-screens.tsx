import { ApiRequestError } from '@deploycraft/api-client';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  LogoMark,
} from '@deploycraft/ui';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useSignIn } from '@/app/session';

function BrandMark() {
  return (
    <div className="flex items-center justify-center gap-2.5">
      <LogoMark className="size-9" />
      <span className="text-lg font-semibold tracking-tight">DeployCraft</span>
      <Badge variant="secondary">Admin</Badge>
    </div>
  );
}

/** Centered card layout shared by the sign-in, loading and error screens. */
function AuthLayout({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center gap-8 overflow-hidden bg-muted/40 px-4 py-12">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_center,black,transparent_70%)] bg-size-[3rem_3rem]"
      />
      <BrandMark />
      <div className="w-full max-w-md *:shadow-lg">{children}</div>
      {footer && <p className="max-w-md text-center text-xs text-muted-foreground">{footer}</p>}
    </main>
  );
}

export function SessionLoading() {
  return (
    <AuthLayout>
      <p className="text-center text-sm text-muted-foreground" role="status">
        <span className="mr-2 inline-block size-3 animate-spin rounded-full border-2 border-current border-t-transparent align-[-1px]" />
        Checking your session…
      </p>
    </AuthLayout>
  );
}

export function SignInScreen() {
  const signIn = useSignIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) return;
    signIn.mutate({ email: email.trim(), password });
  };

  const error = signIn.error;
  const message =
    error instanceof ApiRequestError && error.code === 'BAD_REQUEST'
      ? 'Enter a valid email address and your password.'
      : error?.message;

  return (
    <AuthLayout footer="Admin accounts are separate from DeployCraft user accounts. Lost your password? Ask a super admin to set a new one.">
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Sign in to Admin</CardTitle>
          <CardDescription>Use your admin email and password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={submit} noValidate>
            {message && (
              <p
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                role="alert"
              >
                {message}
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email</Label>
              <Input
                id="admin-email"
                type="email"
                autoComplete="username"
                autoFocus
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(message) || undefined}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">Password</Label>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  className="pr-16"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-invalid={Boolean(message) || undefined}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-pressed={showPassword}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={signIn.isPending || !email.trim() || !password}
            >
              {signIn.isPending ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </AuthLayout>
  );
}

export function SessionError({
  message,
  onRetry,
  retrying,
}: {
  message: string;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <AuthLayout>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Can't reach DeployCraft</CardTitle>
          <CardDescription>
            We could not check your session. Make sure the API is running, then try again.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="rounded-md bg-muted px-3 py-2 font-mono text-xs wrap-break-word text-muted-foreground">
            {message}
          </p>
          <Button className="w-full" disabled={retrying} onClick={onRetry}>
            {retrying ? 'Trying…' : 'Try again'}
          </Button>
        </CardContent>
      </Card>
    </AuthLayout>
  );
}
