function backendOrigin(): string {
  const apiUrl = import.meta.env.VITE_WORLD_API_URL?.trim();
  const wsUrl = import.meta.env.VITE_WORLD_WS_URL?.trim();
  const origin = apiUrl || (wsUrl
    ? wsUrl.replace(/^ws:/, 'http:').replace(/^wss:/, 'https:').replace(/\/ws\/?$/, '')
    : '');
  return origin.replace(/\/$/, '');
}

export function serverApiUrl(path: string): string {
  return `${backendOrigin()}${path.startsWith('/') ? path : `/${path}`}`;
}
