// The id of each layout's content area: PageTransition and the checkout layout
export const MAIN_CONTENT_ID = "main-content";

// The first Tab stop on every page, hidden until it has focus: jumps past the
// banner, header and menus
const SkipLink = () => (
  <a
    href={`#${MAIN_CONTENT_ID}`}
    className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[10000] focus:flex focus:min-h-[44px] focus:items-center focus:rounded-sm focus:border-2 focus:border-white focus:bg-surface-charcoal focus:px-5 focus:text-[14px] focus:text-white focus:underline focus:outline-2 focus:outline-surface-charcoal"
  >
    Skip to main content
  </a>
);

export default SkipLink;
