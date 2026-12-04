// Core utility functions
export {
  findDataLoaderForSource, getRegisteredDataLoaders, registerDataLoader
} from './dataLoaderRegistry';
export type {
  AdViewDataLoaderItem
} from './dataLoaderRegistry';
export { default as buildLoaderFromSources } from './buildLoaderFromSources';
export type { AdViewSourceFilters } from './buildLoaderFromSources';
export { default as executeImpressionsTracking } from './executeImpressionsTracking';
export { default as getAssetByName } from './getAssetByName';
export {
  getAdRequestUrl,
  getScrapedData,
  getSearchParams,
  pageScrapers
} from './getCollectPageData';
export {
  CLIENT_HINTS_TIMEOUT_MS,
  HIGH_ENTROPY_HINTS,
  clientHintsParams,
  getClientHintsParams,
} from './getClientHints';
export { default as getDataLoaderFromConfig } from './getDataLoaderFromConfig';
export { default as getPrepareURL } from './getPrepareURL';
export { default as getRandomString } from './getRandomString';
export { default as getResolveConfig } from './getResolveConfig';
export { default as getSrcSetCSSThumbs } from './getSrcSetCSSThumbs';
export { default as getSrcSetThumbs } from './getSrcSetThumbs';

export { default as DynamicFetcherDataLoader } from './dynamicFetcherDataLoader';
export { default as HardDataLoader } from './hardDataLoader';
export { LoaderItem, default as SmartDataLoader } from './smartDataLoader';
export type { LoaderItemIface } from './smartDataLoader';
export {
  dedupeById,
  isSelectionPlan,
  resolveSourceRef,
  weightedShuffle,
} from './selectionPlan';
export type { ResolvedSourceRef, WeightedItem } from './selectionPlan';

