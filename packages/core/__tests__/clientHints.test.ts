import DynamicFetcherDataLoader from '../utils/dynamicFetcherDataLoader';
import {
  clientHintsParams,
  getClientHintsParams,
  resetClientHintsCache,
  sfBrandList,
  sfString,
} from '../utils/getClientHints';

const chromeWin11 = {
  brands: [
    { brand: 'Chromium', version: '131' },
    { brand: 'Microsoft Edge', version: '131' },
    { brand: 'Not_A Brand', version: '24' },
  ],
  mobile: false,
  platform: 'Windows',
};

const chromeWin11High = {
  platformVersion: '15.0.0',
  model: '',
  fullVersionList: [
    { brand: 'Chromium', version: '131.0.6778.86' },
    { brand: 'Microsoft Edge', version: '131.0.2903.70' },
    { brand: 'Not_A Brand', version: '24.0.0.0' },
  ],
};

function setUAData(value: unknown) {
  Object.defineProperty(globalThis, 'navigator', {
    value: value === undefined ? undefined : { userAgentData: value },
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  resetClientHintsCache();
  setUAData(undefined);
});

describe('client hints formatting', () => {
  it('quotes structured-field strings', () => {
    expect(sfString('Windows')).toBe('"Windows"');
    expect(sfString('a"b\\c')).toBe('"a\\"b\\\\c"');
  });

  it('formats a brand list like the header', () => {
    expect(sfBrandList([{ brand: 'Chromium', version: '131' }, { brand: 'Not;A=Brand', version: '8' }])).toBe(
      '"Chromium";v="131", "Not;A=Brand";v="8"',
    );
  });

  it('maps userAgentData values onto ch-ua-* parameters', () => {
    expect(clientHintsParams({ ...chromeWin11, ...chromeWin11High })).toEqual({
      'ch-ua-full-version-list':
        '"Chromium";v="131.0.6778.86", "Microsoft Edge";v="131.0.2903.70", "Not_A Brand";v="24.0.0.0"',
      'ch-ua-platform': '"Windows"',
      'ch-ua-platform-version': '"15.0.0"',
      'ch-ua-mobile': '?0',
    });
  });

  it('falls back to the low-entropy brands and keeps a phone model', () => {
    expect(
      clientHintsParams({ brands: [{ brand: 'Chromium', version: '131' }], mobile: true, platform: 'Android', model: 'Pixel 8' }),
    ).toEqual({
      'ch-ua': '"Chromium";v="131"',
      'ch-ua-platform': '"Android"',
      'ch-ua-model': '"Pixel 8"',
      'ch-ua-mobile': '?1',
    });
  });
});

describe('getClientHintsParams', () => {
  it('is empty without the API (server-side rendering, Safari, Firefox)', async () => {
    setUAData(undefined);
    expect(await getClientHintsParams()).toEqual({});
  });

  it('reads the high-entropy values once per page', async () => {
    const getHighEntropyValues = jest.fn().mockResolvedValue(chromeWin11High);
    setUAData({ ...chromeWin11, getHighEntropyValues });

    const first = await getClientHintsParams();
    const second = await getClientHintsParams();
    expect(first['ch-ua-platform-version']).toBe('"15.0.0"');
    expect(second).toEqual(first);
    expect(getHighEntropyValues).toHaveBeenCalledTimes(1);
    expect(getHighEntropyValues).toHaveBeenCalledWith(['platformVersion', 'model', 'fullVersionList']);
  });

  it('sends the low-entropy hints when the high-entropy ones are slow, and the full ones later', async () => {
    let resolveHigh: (v: unknown) => void = () => {};
    const getHighEntropyValues = jest.fn().mockReturnValue(new Promise(r => (resolveHigh = r)));
    setUAData({ ...chromeWin11, getHighEntropyValues });

    const early = await getClientHintsParams(5);
    expect(early['ch-ua-platform']).toBe('"Windows"');
    expect(early['ch-ua-platform-version']).toBeUndefined();

    resolveHigh(chromeWin11High);
    const later = await getClientHintsParams(5);
    expect(later['ch-ua-platform-version']).toBe('"15.0.0"');
    expect(getHighEntropyValues).toHaveBeenCalledTimes(1);
  });

  it('keeps the low-entropy hints when the browser rejects the request', async () => {
    setUAData({ ...chromeWin11, getHighEntropyValues: jest.fn().mockRejectedValue(new Error('NotAllowedError')) });
    const params = await getClientHintsParams();
    expect(params['ch-ua']).toContain('Microsoft Edge');
    expect(params['ch-ua-platform-version']).toBeUndefined();
  });
});

describe('DynamicFetcherDataLoader client hints', () => {
  const realFetch = globalThis.fetch;
  let requested: string[] = [];

  beforeEach(() => {
    requested = [];
    globalThis.fetch = jest.fn(async (url: string | URL | Request) => {
      requested.push(String(url));
      return new Response(JSON.stringify({ version: '1', groups: [] }), { status: 200 });
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('adds ch-ua-* parameters to the ad request', async () => {
    setUAData({ ...chromeWin11, getHighEntropyValues: jest.fn().mockResolvedValue(chromeWin11High) });
    const loader = new DynamicFetcherDataLoader({
      name: 'ad',
      driver: 'fetch',
      params: { url: 'https://ads.example/b/{<id>}?format=json', fillWithDefaults: false },
    });
    await loader.fetchAdData('zone1', 1, 'banner', { subid: 's1' });

    const url = new URL(requested[0]);
    expect(url.pathname).toBe('/b/zone1');
    expect(url.searchParams.get('ch-ua-platform')).toBe('"Windows"');
    expect(url.searchParams.get('ch-ua-platform-version')).toBe('"15.0.0"');
    expect(url.searchParams.get('ch-ua-mobile')).toBe('?0');
    expect(url.searchParams.get('subid')).toBe('s1');
  });

  it('can be turned off per source', async () => {
    setUAData({ ...chromeWin11, getHighEntropyValues: jest.fn().mockResolvedValue(chromeWin11High) });
    const loader = new DynamicFetcherDataLoader({
      name: 'ad',
      driver: 'fetch',
      params: { url: 'https://ads.example/b/{<id>}', clientHints: false, fillWithDefaults: false },
    });
    await loader.fetchAdData('zone1', 1);
    expect(requested[0]).not.toContain('ch-ua');
  });
});
