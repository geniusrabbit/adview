/**
 * User-Agent Client Hints for ad requests.
 *
 * An ad request from a publisher page is a cross-origin request. Browsers
 * send only the low-entropy hints (Sec-CH-UA, Sec-CH-UA-Mobile,
 * Sec-CH-UA-Platform) to third parties; the OS version (Windows 11 vs 10),
 * the device model and the full browser versions arrive only when the page
 * delegates them. The JavaScript API has them, so they are read once per
 * page with navigator.userAgentData.getHighEntropyValues() and sent as
 * `ch-ua-*` query parameters, which the ad server reads like the headers.
 *
 * Values use the header syntax (structured fields): strings are quoted,
 * mobile is `?1` / `?0`.
 */

type BrandVersion = { brand: string; version: string };

type UADataValues = {
  brands?: BrandVersion[];
  mobile?: boolean;
  platform?: string;
  platformVersion?: string;
  model?: string;
  fullVersionList?: BrandVersion[];
};

type NavigatorUAData = UADataValues & {
  getHighEntropyValues?: (hints: string[]) => Promise<UADataValues>;
};

/** High-entropy hints the ad server's detector uses. */
export const HIGH_ENTROPY_HINTS = ['platformVersion', 'model', 'fullVersionList'];

/** Default time to wait for getHighEntropyValues before sending the request. */
export const CLIENT_HINTS_TIMEOUT_MS = 100;

// The high-entropy request is made once per page; every ad request waits
// for it at most its own timeout, so a slow first answer does not stick.
let highEntropy: Promise<UADataValues | undefined> | undefined;

function getUAData(): NavigatorUAData | undefined {
  try {
    const nav = (globalThis as { navigator?: { userAgentData?: NavigatorUAData } }).navigator;
    return nav?.userAgentData;
  } catch {
    return undefined;
  }
}

/** Quotes a structured-field string: `"value"` with `\` and `"` escaped. */
export function sfString(value: string): string {
  return '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

/** Formats a brand list like Sec-CH-UA-Full-Version-List. */
export function sfBrandList(brands: BrandVersion[]): string {
  return brands
    .filter(b => b && b.brand)
    .map(b => `${sfString(b.brand)};v=${sfString(b.version || '')}`)
    .join(', ');
}

/**
 * Converts userAgentData values into `ch-ua-*` query parameters. Empty
 * values are left out (desktop browsers report an empty model).
 */
export function clientHintsParams(values: UADataValues): Record<string, string> {
  const params: Record<string, string> = {};
  const brands = values.fullVersionList?.length ? values.fullVersionList : values.brands;
  if (values.fullVersionList?.length) {
    params['ch-ua-full-version-list'] = sfBrandList(values.fullVersionList);
  } else if (brands?.length) {
    params['ch-ua'] = sfBrandList(brands);
  }
  if (values.platform) {
    params['ch-ua-platform'] = sfString(values.platform);
  }
  if (values.platformVersion) {
    params['ch-ua-platform-version'] = sfString(values.platformVersion);
  }
  if (values.model) {
    params['ch-ua-model'] = sfString(values.model);
  }
  if (typeof values.mobile === 'boolean') {
    params['ch-ua-mobile'] = values.mobile ? '?1' : '?0';
  }
  return params;
}

function highEntropyValues(uaData: NavigatorUAData): Promise<UADataValues | undefined> {
  if (!highEntropy) {
    highEntropy =
      typeof uaData.getHighEntropyValues === 'function'
        ? uaData.getHighEntropyValues(HIGH_ENTROPY_HINTS).catch(() => undefined)
        : Promise.resolve(undefined);
  }
  return highEntropy;
}

/**
 * Returns the `ch-ua-*` query parameters for this page. It waits for the
 * high-entropy values at most timeoutMs, then sends what it has. It never
 * rejects: without the API (server-side rendering, Safari, Firefox) it
 * resolves to an empty object.
 */
export async function getClientHintsParams(
  timeoutMs: number = CLIENT_HINTS_TIMEOUT_MS,
): Promise<Record<string, string>> {
  const uaData = getUAData();
  if (!uaData) {
    return {};
  }
  const low: UADataValues = { brands: uaData.brands, mobile: uaData.mobile, platform: uaData.platform };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const high = await Promise.race([
      highEntropyValues(uaData),
      new Promise<undefined>(resolve => {
        timer = setTimeout(() => resolve(undefined), timeoutMs);
      }),
    ]);
    return clientHintsParams({ ...low, ...(high || {}) });
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/** Forgets the cached values. For tests. */
export function resetClientHintsCache(): void {
  highEntropy = undefined;
}

export default getClientHintsParams;
