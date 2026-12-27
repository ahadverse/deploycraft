import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@deploycraft/ui';
import { Suspense } from 'react';
import { LoginNotice } from './login-notice';

export type * from './types';

export function AuthPage() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md items-center px-4">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Sign in to DeployCraft</CardTitle>
          <CardDescription>Choose an account to continue.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Suspense>
            <LoginNotice />
          </Suspense>
          <Button className="w-full" render={<a href="/api/v1/auth/google" />}>
            Continue with Google
          </Button>
          <Button className="w-full" variant="outline" render={<a href="/api/v1/auth/github" />}>
            Continue with GitHub
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
