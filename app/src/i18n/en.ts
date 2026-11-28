/** English UI strings (secondary). */

export const en = {
  appName: 'HarvestLens',
  tabs: {
    home: 'Home',
    harvest: 'Harvest',
    fairprice: 'FairPrice',
    assets: 'Assets',
  },
  home: {
    greeting: 'Hello, Somchai',
    subtitle: 'Your farm money at a glance',
    netWorth: 'Net worth',
    cash: 'Cash on hand',
    insights: 'Insights',
    affordPlaceholder: 'Ask e.g. tractor ฿45,000',
  },
  harvest: {
    title: 'Harvest forecast',
    subtitle: 'Upcoming yield and income',
    yield: 'Yield',
    income: 'Expected income',
    harvestDate: 'Harvest date',
  },
  fairprice: {
    title: 'FairPrice Lens',
    subtitle: 'Highest sticker price ≠ best net',
    compare: 'Compare',
    quantity: 'Quantity (kg)',
    crop: 'Crop',
    bestDeal: 'Best deal',
  },
  assets: {
    title: 'Asset overview',
    subtitle: 'Land, equipment, livestock, and crops',
    total: 'Total value',
    netWorth: 'Net worth',
  },
  voice: {
    title: 'Voice assistant',
    holdToTalk: 'Hold to talk',
    typeFallback: 'Or type a question',
    send: 'Send',
    listening: 'Listening…',
  },
  common: {
    loading: 'Loading…',
    error: 'Something went wrong',
    retry: 'Retry',
    mockBadge: 'Mock mode',
  },
} as const;
