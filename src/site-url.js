export function siteUrl(value, {originOnly = false, allowLocal = false} = {}) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter a complete HTTPS website address.');
  }
  const local = allowLocal && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTPS address without credentials, query parameters, or a fragment.');
  }
  if (originOnly && url.pathname !== '/') throw new Error('Use only the service origin, without a path.');
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}
