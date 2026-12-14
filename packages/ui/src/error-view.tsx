interface ErrorViewProps {
  title: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorView({ title, message, onRetry }: ErrorViewProps) {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {message && <p className="mt-2 text-sm">{message}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-4 rounded border px-4 py-2">
          Try again
        </button>
      )}
    </main>
  );
}
