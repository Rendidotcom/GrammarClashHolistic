function parseValidHttpOrigin(raw: string | undefined): string {
  const trimmed = raw?.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const cleanedPath = parsed.pathname.replace(/\/+$/, '').replace(/\/api$/, '');
    return `${parsed.origin}${cleanedPath}`;
  } catch {
    return '';
  }
}

function parseValidWsUrl(raw: string | undefined): string {
  const trimmed = raw?.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function backendOrigin(): string {
  const httpFromApi = parseValidHttpOrigin(import.meta.env.VITE_WORLD_API_URL);
  if (httpFromApi) return httpFromApi;

  const wsUrl = parseValidWsUrl(import.meta.env.VITE_WORLD_WS_URL);
  if (wsUrl) {
    const parsed = new URL(wsUrl);
    const httpProtocol = parsed.protocol === 'wss:' ? 'https:' : 'http:';
    const cleanedPath = parsed.pathname.replace(/\/+$/, '').replace(/\/ws$/, '');
    return `${httpProtocol}//${parsed.host}${cleanedPath}`;
  }

  return '';
}

export function serverApiUrl(path: string): string {
  return `${backendOrigin()}${path.startsWith('/') ? path : `/${path}`}`;
}

export function serverWsUrl(): string {
  const configuredWs = parseValidWsUrl(import.meta.env.VITE_WORLD_WS_URL);
  if (configuredWs) return configuredWs;
  const origin = backendOrigin();
  if (origin) {
    return `${origin.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:')}/ws`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}
