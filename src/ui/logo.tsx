/** Lines on a page, the longest first: the most read. The first one is marked. */
export const Symbol = ({ size = 32 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <path d="M4 1H22L29 8V31H4Z" fill="var(--mark-page, #17224d)" />
    <path d="M1 11H26V17H1Z" fill="var(--mark-line, #ffd93b)" />
    <path d="M9 20.5H22V23.5H9ZM9 26H16V29H9Z" fill="var(--mark-text, #fff)" />
  </svg>
);
export const Logo = () => <span className="logo"><Symbol size={30} /><span>Mostread</span></span>;
