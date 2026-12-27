import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  Label,
} from '@deploycraft/ui';
import { subdomainSchema } from '@deploycraft/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Pencil } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { changeAddress } from './api';

/** The address every project gets by itself. Its first part can be changed. */
export function AddressCard({
  projectId,
  url,
  live,
}: {
  projectId: number;
  url: string;
  live: boolean;
}) {
  const queryClient = useQueryClient();
  const host = url.replace(/^https?:\/\//, '');
  const name = host.split('.')[0]!;
  const suffix = host.slice(name.length);

  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const parsed = subdomainSchema.safeParse(value);

  const save = useMutation({
    mutationFn: (slug: string) => changeAddress(projectId, slug),
    meta: { inlineError: true },
    onSuccess: async () => {
      await Promise.all(
        [
          ['project-envs', projectId],
          ['project', projectId],
          ['domains', projectId],
          ['projects'],
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
      setEditing(false);
      toast.success(
        live ? 'Address changed. It is ready in about 10 seconds.' : 'Address changed.',
      );
    },
  });
  const problem =
    save.error?.message ?? (value && !parsed.success ? parsed.error.issues[0]?.message : undefined);

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>Your address</CardTitle>
          <CardDescription>Every project gets one by itself, with HTTPS.</CardDescription>
        </div>
        {!editing && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setValue(name);
              save.reset();
              setEditing(true);
            }}
          >
            <Pencil />
            Change
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {editing ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (parsed.success && parsed.data !== name) save.mutate(parsed.data);
            }}
          >
            <Label htmlFor="site-address">Name</Label>
            <InputGroup className="h-9 max-w-xl bg-card">
              <InputGroupInput
                id="site-address"
                autoFocus
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={50}
                className="min-w-24 font-mono"
                value={value}
                aria-invalid={Boolean(problem) || undefined}
                aria-describedby="site-address-help"
                onChange={(event) => {
                  save.reset();
                  setValue(event.target.value.toLowerCase());
                }}
              />
              <InputGroupAddon align="inline-end" className="min-w-0">
                <InputGroupText className="block truncate font-mono" title={suffix}>
                  {suffix}
                </InputGroupText>
              </InputGroupAddon>
            </InputGroup>
            <p
              id="site-address-help"
              className={problem ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}
              role={problem ? 'alert' : undefined}
            >
              {problem ?? 'No two projects can have the same name. The old address stops working.'}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="submit"
                disabled={save.isPending || !parsed.success || parsed.data === name}
              >
                {save.isPending ? 'Checking…' : 'Save'}
              </Button>
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <>
            <a
              className="inline-flex items-center gap-1.5 font-mono text-sm break-all text-brand hover:underline"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              {host}
              <ExternalLink className="size-3.5 shrink-0" aria-hidden />
            </a>
            {!live && (
              <p className="mt-1 text-sm text-muted-foreground">
                It works after the first deployment.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
