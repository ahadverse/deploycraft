const BASE_PATH = '/api/v1';

export function subscribeToEvents(
  path: string,
  handlers: Record<string, (data: unknown) => void>,
  onError?: () => void,
): () => void {
  const source = new EventSource(`${BASE_PATH}${path}`);

  for (const [event, handler] of Object.entries(handlers)) {
    source.addEventListener(event, (message) => {
      handler(JSON.parse((message as MessageEvent<string>).data));
    });
  }
  if (onError) source.onerror = onError;

  return () => source.close();
}
