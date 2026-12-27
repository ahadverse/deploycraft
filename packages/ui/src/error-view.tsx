import { Button } from './components/button';
import { LogoMark } from './components/logo-mark';

interface ErrorViewProps {
  title: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorView({ title, message, onRetry }: ErrorViewProps) {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-6 p-8 text-center">
      <LogoMark className="size-12" />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {message && (
          <p className="mx-auto max-w-md text-sm wrap-break-word text-muted-foreground">
            {message}
          </p>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {onRetry && <Button onClick={onRetry}>Try again</Button>}
        <Button variant="outline" render={<a href="/" />}>
          Go to the home page
        </Button>
      </div>
    </main>
  );
}
