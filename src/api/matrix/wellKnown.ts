import type {
  DiscoveredServerInfo,
  LoginFlowsResponse,
  ServerVersionsResponse,
  WellKnownClientResponse,
} from '../../types';

export const DEFAULT_HOMESERVER = 'matrix1.ccwu.cc';

export function normalizeServerUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Homeserver URL cannot be empty.');
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error('Invalid homeserver URL format.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Homeserver URL must use http or https.');
  }
  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export function supportsAuthMediaFromVersions(versionsRes: ServerVersionsResponse): boolean {
  const hasV111Plus = (versionsRes.versions || []).some((v) => {
    const match = /^v(\d+)\.(\d+)/.exec(v);
    if (!match) return false;
    const major = Number(match[1]);
    const minor = Number(match[2]);
    return major > 1 || (major === 1 && minor >= 11);
  });
  return Boolean(
    hasV111Plus || versionsRes.unstable_features?.['org.matrix.msc3916.stable'],
  );
}

/**
 * Discovers a Continuwuity / Matrix homeserver via /.well-known/matrix/client
 * and probes /_matrix/client/versions + /_matrix/client/v3/login.
 */
export async function discoverHomeserver(rawInput: string): Promise<DiscoveredServerInfo> {
  const normalized = normalizeServerUrl(rawInput);
  const parsedInput = new URL(normalized);

  let resolvedBaseUrl = normalized;
  let viaWellKnown = false;

  try {
    const wellKnownUrl = `${parsedInput.origin}/.well-known/matrix/client`;
    const wellKnown = await fetchJsonWithTimeout<WellKnownClientResponse>(wellKnownUrl, 5000);
    const candidate = wellKnown?.['m.homeserver']?.base_url;
    if (typeof candidate === 'string' && candidate.trim()) {
      resolvedBaseUrl = normalizeServerUrl(candidate);
      viaWellKnown = true;
    }
  } catch {
    // .well-known is optional; fall back to direct URL
  }

  const versionsRes = await fetchJsonWithTimeout<ServerVersionsResponse>(
    `${resolvedBaseUrl}/_matrix/client/versions`,
    8000,
  );

  let loginFlows: string[] = [];
  try {
    const flowsRes = await fetchJsonWithTimeout<LoginFlowsResponse>(
      `${resolvedBaseUrl}/_matrix/client/v3/login`,
      6000,
    );
    loginFlows = (flowsRes.flows || []).map((f) => f.type);
  } catch {
    // Some servers restrict flows probe; continue gracefully
  }

  return {
    input: rawInput.trim(),
    baseUrl: resolvedBaseUrl,
    viaWellKnown,
    versions: versionsRes.versions || [],
    loginFlows,
    supportsAuthenticatedMedia: supportsAuthMediaFromVersions(versionsRes),
  };
}
