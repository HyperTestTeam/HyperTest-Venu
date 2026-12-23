export default function getRouteLoadingMessage(pathname = '') {
  return /^\/dashboard(?:-preview)?(?:\/|$)/i.test(pathname)
    ? 'Preparing your workspace\u2026'
    : 'Loading ZayloPe\u2026';
}
