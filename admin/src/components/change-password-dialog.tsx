import { ApiRequestError } from '@deploycraft/api-client';
import { adminPasswordSchema } from '@deploycraft/shared';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@deploycraft/ui';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useChangePassword } from '@/app/session';

type Field = 'currentPassword' | 'newPassword' | 'confirm';

/** The API's field errors, by field name. */
function fieldErrors(error: unknown): Partial<Record<Field, string>> {
  if (!(error instanceof ApiRequestError) || !Array.isArray(error.details)) return {};
  const errors: Partial<Record<Field, string>> = {};
  for (const detail of error.details as { path?: unknown; message?: string }[]) {
    const path = Array.isArray(detail.path)
      ? detail.path.join('.')
      : typeof detail.path === 'string'
        ? detail.path
        : '';
    if (path === 'currentPassword' || path === 'newPassword') errors[path] = detail.message;
  }
  return errors;
}

export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const change = useChangePassword();
  const [values, setValues] = useState<Record<Field, string>>({
    currentPassword: '',
    newPassword: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  const reset = () => {
    setValues({ currentPassword: '', newPassword: '', confirm: '' });
    setErrors({});
    change.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: Partial<Record<Field, string>> = {};
    if (!values.currentPassword) next.currentPassword = 'Enter your current password';
    const strength = adminPasswordSchema.safeParse(values.newPassword);
    if (!strength.success) next.newPassword = strength.error.issues[0]?.message;
    else if (values.newPassword === values.currentPassword) {
      next.newPassword = 'Choose a password you have not used here';
    }
    if (values.confirm !== values.newPassword) next.confirm = 'The passwords do not match';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    change.mutate(
      { currentPassword: values.currentPassword, newPassword: values.newPassword },
      {
        onSuccess: () => {
          toast.success('Password changed. Other sessions have been signed out.');
          reset();
          onOpenChange(false);
        },
        onError: (error) => setErrors(fieldErrors(error)),
      },
    );
  };

  const field = (name: Field, label: string, autoComplete: string) => (
    <div className="space-y-2">
      <Label htmlFor={`password-${name}`}>{label}</Label>
      <Input
        id={`password-${name}`}
        type="password"
        autoComplete={autoComplete}
        value={values[name]}
        onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
        aria-invalid={Boolean(errors[name]) || undefined}
        aria-describedby={errors[name] ? `password-${name}-error` : undefined}
      />
      {errors[name] && (
        <p id={`password-${name}-error`} className="text-xs text-destructive">
          {errors[name]}
        </p>
      )}
    </div>
  );

  const formError =
    change.error && Object.keys(fieldErrors(change.error)).length === 0
      ? change.error.message
      : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>
              Use at least 12 characters. Your other admin sessions will be signed out.
            </DialogDescription>
          </DialogHeader>
          {formError && (
            <p className="text-sm text-destructive" role="alert">
              {formError}
            </p>
          )}
          {field('currentPassword', 'Current password', 'current-password')}
          {field('newPassword', 'New password', 'new-password')}
          {field('confirm', 'Confirm new password', 'new-password')}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={change.isPending}>
              {change.isPending ? 'Saving…' : 'Change password'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
