import type { AuthUser } from '@deploycraft/shared';
import { Avatar, AvatarFallback, AvatarImage } from '@deploycraft/ui';

const initials = (user: AuthUser) =>
  (user.name ?? user.email ?? '?')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export function UserAvatar({ user, className }: { user: AuthUser; className?: string }) {
  return (
    <Avatar className={className}>
      {user.avatar ? <AvatarImage src={user.avatar} alt="" /> : null}
      <AvatarFallback className="bg-brand/10 text-xs font-semibold text-brand">
        {initials(user)}
      </AvatarFallback>
    </Avatar>
  );
}
