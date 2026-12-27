/** The DeployCraft mark: a D with an arrow going up. The favicons are the same drawing. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#4f39f6" />
      <path fill="#fff" d="M8 6h8.5a10 10 0 0 1 0 20H8z" />
      <path
        fill="none"
        stroke="#4f39f6"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.5 21.5V11.5M11.4 15.4l4.1-4.1 4.1 4.1"
      />
    </svg>
  );
}
