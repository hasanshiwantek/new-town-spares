// Its own file so the middleware (pageExists.ts) can use it too.
// Relative to web/. `pathname` is the browser's: /my%20page/ → my page
export const webPagePath = (pathname: string): string =>
  `webpages/page-by-url?url=${encodeURIComponent(decodeURIComponent(pathname))}`;
