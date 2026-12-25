import type { IconName } from '@/components/icons';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  /** The permission a sub-admin needs; 'super': super admins only; none: every admin. */
  area?: string;
}
