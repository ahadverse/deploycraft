import { cn } from '@deploycraft/ui';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from '@/components/icons';
import { Spinner } from '@/components/loading';

const SHOW_DELAY_MS = 180;
const GAP = 8;

type Place = { x: number; y: number; below: boolean; edge: 'center' | 'left' | 'right' };

/**
 * A short label that floats above (or below, near the top of the screen) whatever it wraps.
 * It is drawn on the page body, so a table that scrolls or clips never cuts it off.
 */
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [place, setPlace] = useState<Place>();

  const show = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const box = anchor.current?.getBoundingClientRect();
      if (!box) return;
      const below = box.top < 48;
      const centre = box.left + box.width / 2;
      const edge = centre < 80 ? 'left' : centre > window.innerWidth - 80 ? 'right' : 'center';
      setPlace({
        x: edge === 'left' ? box.left : edge === 'right' ? box.right : centre,
        y: below ? box.bottom + GAP : box.top - GAP,
        below,
        edge,
      });
    }, SHOW_DELAY_MS);
  };
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setPlace(undefined);
  }, []);

  // A scroll or resize would leave the label behind, so it goes away instead.
  useEffect(() => {
    if (!place) return;
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [place, hide]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const shiftX = place?.edge === 'left' ? '0' : place?.edge === 'right' ? '-100%' : '-50%';
  const shiftY = place?.below ? '0' : '-100%';

  return (
    <span
      ref={anchor}
      className="inline-flex"
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={hide}
      onPointerDown={hide}
    >
      {children}
      {place &&
        createPortal(
          <span
            role="tooltip"
            className="tooltip-in pointer-events-none fixed z-[100] rounded-md bg-foreground px-2 py-1 text-xs font-medium whitespace-nowrap text-background shadow-lg"
            style={
              {
                left: place.x,
                top: place.y,
                '--tip-from': `translate(${shiftX}, calc(${shiftY} + ${place.below ? '-3px' : '3px'}))`,
                '--tip-to': `translate(${shiftX}, ${shiftY})`,
              } as CSSProperties
            }
          >
            {label}
            <span
              aria-hidden="true"
              className={cn(
                'absolute size-2 rotate-45 rounded-[1px] bg-foreground',
                place.below ? '-top-1' : '-bottom-1',
                place.edge === 'center' && 'left-1/2 -ml-1',
                place.edge === 'left' && 'left-3',
                place.edge === 'right' && 'right-3',
              )}
            />
          </span>,
          document.body,
        )}
    </span>
  );
}

const TONES = {
  default: 'text-muted-foreground hover:bg-muted hover:text-foreground',
  danger: 'text-muted-foreground hover:bg-red-50 hover:text-red-600',
  success: 'text-muted-foreground hover:bg-emerald-50 hover:text-emerald-600',
  primary: 'text-primary hover:bg-secondary',
};

/** A row action shown as an icon; its name is the tooltip and the accessible label. */
export function IconAction({
  icon,
  label,
  onClick,
  tone = 'default',
  pending,
  disabled,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  tone?: keyof typeof TONES;
  pending?: boolean;
  disabled?: boolean;
}) {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled || pending}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        className={cn(
          'grid size-8 place-items-center rounded-lg transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50',
          TONES[tone],
        )}
      >
        {pending ? <Spinner /> : <Icon name={icon} className="size-4" />}
      </button>
    </Tooltip>
  );
}

/** Row actions, kept to the right edge of the row. */
export function RowActions({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-end gap-0.5">{children}</div>;
}
