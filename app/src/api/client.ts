/**
 * Typed fetch wrapper. When EXPO_PUBLIC_USE_MOCKS=true, returns shared/mock JSON
 * bundled via require so screens work offline before the API is up.
 */

import type {
  AffordabilityResult,
  AgentChatResponse,
  AgentVoiceResponse,
  Asset,
  AssetInput,
  AssetOverview,
  BuyerOffer,
  BuyerOfferInput,
  FairPriceRequest,
  FairPriceResult,
  FarmerSummary,
  HarvestPrediction,
  HealthResponse,
  InsightsResponse,
  OkResponse,
  Plot,
  PlotInput,
  SummaryPatch,
  Transaction,
  TransactionInput,
  UpcomingExpense,
  UpcomingExpenseInput,
} from '../types';

const USE_MOCKS =
  (process.env.EXPO_PUBLIC_USE_MOCKS ?? 'false').toLowerCase() === 'true';

const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000'
).replace(/\/$/, '');

const DEFAULT_FARMER = 'demo-somchai';

// Metro can require JSON from outside app/ if watched — keep copies under src/api/mocks
// that mirror shared/mock (synced by T1). Prefer shared path via relative require.
const mocks = {
  health: require('../../../shared/mock/health.json') as HealthResponse,
  summary: require('../../../shared/mock/farmers-summary.json') as FarmerSummary,
  harvest: require('../../../shared/mock/harvest.json') as HarvestPrediction[],
  assets: require('../../../shared/mock/assets.json') as AssetOverview,
  fairprice: require('../../../shared/mock/fairprice.json') as FairPriceResult,
  insights: require('../../../shared/mock/insights.json') as InsightsResponse,
  afford: require('../../../shared/mock/afford.json') as AffordabilityResult,
  chat: require('../../../shared/mock/agent-chat.json') as AgentChatResponse,
  voice: require('../../../shared/mock/agent-voice.json') as AgentVoiceResponse,
};

/** Small seed-like rows so My Farm renders in mock mode (read-only). */
const seedMeta = { farmer_id: DEFAULT_FARMER, source: 'seed' as const };
const mockRows = {
  plots: [
    { id: 'plot-rice-1', crop: 'jasmine_rice', area_rai: 15, planted_on: '2025-09-17', condition: 'good', ...seedMeta },
    { id: 'plot-cassava-1', crop: 'cassava', area_rai: 8, planted_on: '2025-08-24', condition: 'average', ...seedMeta },
  ] as Plot[],
  assets: [
    { id: 'asset-land-1', type: 'land', name: 'ที่นาข้าวหอมมะลิ', name_en: 'Jasmine rice paddy', quantity: 15, unit_value_thb: 40000, purchase_year: 2010, useful_life_years: 99, ...seedMeta },
    { id: 'asset-eq-1', type: 'equipment', name: 'รถไถเดินตาม', name_en: 'Walk-behind tractor', quantity: 1, unit_value_thb: 45000, purchase_year: 2020, useful_life_years: 10, ...seedMeta },
  ] as Asset[],
  transactions: [
    { id: 'txn-loan-5', date: '2025-11-20', kind: 'expense', category: 'loan_repayment', amount_thb: 2500, recurring: 'monthly', ...seedMeta },
    { id: 'txn-fuel-5', date: '2025-11-12', kind: 'expense', category: 'fuel', amount_thb: 1800, recurring: 'monthly', ...seedMeta },
    { id: 'txn-food-5', date: '2025-11-05', kind: 'expense', category: 'household', amount_thb: 4500, recurring: 'monthly', ...seedMeta },
  ] as Transaction[],
  expenses: [
    { id: 'exp-fert', due_date: '2026-01-10', label: 'ปุ๋ยรอบเก็บเกี่ยว', label_en: 'Harvest fertilizer', amount_thb: 4500, ...seedMeta },
    { id: 'exp-school', due_date: '2026-02-05', label: 'ค่าเทอมลูก (ภาคเรียนที่ 2)', label_en: 'School fees (term 2)', amount_thb: 18000, ...seedMeta },
  ] as UpcomingExpense[],
};

export class ApiError extends Error {
  status: number;
  path: string;

  constructor(status: number, path: string, detail?: string) {
    super(detail?.trim() || `API ${status}: ${path}`);
    this.name = 'ApiError';
    this.status = status;
    this.path = path;
  }
}

/** Thrown by every write in mock mode; the UI maps it to a localized message. */
export class ReadOnlyError extends Error {
  constructor() {
    super('Editing needs the live API');
    this.name = 'ReadOnlyError';
  }
}

async function readErrorDetail(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (typeof body.detail === 'string') return body.detail;
    if (Array.isArray(body.detail)) {
      return body.detail
        .map((item) => {
          if (typeof item === 'object' && item && 'msg' in item) {
            const { msg, loc } = item as { msg: unknown; loc?: unknown };
            const field = Array.isArray(loc) ? loc[loc.length - 1] : undefined;
            // FastAPI 422: prefix the offending field ("area_rai: …").
            return typeof field === 'string' && field !== 'body'
              ? `${field}: ${String(msg)}`
              : String(msg);
          }
          return String(item);
        })
        .join('; ');
    }
  } catch {
    // ignore non-JSON error bodies
  }
  return undefined;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new ApiError(res.status, path, await readErrorDetail(res));
  }
  return (await res.json()) as T;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

function readOnly(): Promise<never> {
  return Promise.reject(new ReadOnlyError());
}

/** list/add/update/remove for one /farmers/{id}/{segment} collection. */
function collection<Row, Input>(segment: string, mock: () => Row[]) {
  const base = (farmerId: string) => `/farmers/${farmerId}/${segment}`;
  const row = (farmerId: string, id: string) =>
    `${base(farmerId)}/${encodeURIComponent(id)}`;
  return {
    list(farmerId: string = DEFAULT_FARMER): Promise<Row[]> {
      if (USE_MOCKS) return Promise.resolve(mock());
      return apiFetch(base(farmerId));
    },
    add(input: Input, farmerId: string = DEFAULT_FARMER): Promise<Row> {
      if (USE_MOCKS) return readOnly();
      return apiFetch(base(farmerId), json('POST', input));
    },
    update(id: string, input: Input, farmerId: string = DEFAULT_FARMER): Promise<Row> {
      if (USE_MOCKS) return readOnly();
      return apiFetch(row(farmerId, id), json('PUT', input));
    },
    remove(id: string, farmerId: string = DEFAULT_FARMER): Promise<OkResponse> {
      if (USE_MOCKS) return readOnly();
      return apiFetch(row(farmerId, id), json('DELETE'));
    },
  };
}

const plots = collection<Plot, PlotInput>('plots', () => mockRows.plots);
const assetRows = collection<Asset, AssetInput>('assets', () => mockRows.assets);
const transactions = collection<Transaction, TransactionInput>(
  'transactions',
  () => mockRows.transactions,
);
const expenses = collection<UpcomingExpense, UpcomingExpenseInput>(
  'expenses',
  () => mockRows.expenses,
);

export const client = {
  useMocks: USE_MOCKS,
  apiUrl: API_URL,

  async health(): Promise<HealthResponse> {
    if (USE_MOCKS) return mocks.health;
    return apiFetch('/health');
  },

  async getSummary(farmerId = 'demo-somchai'): Promise<FarmerSummary> {
    if (USE_MOCKS) return mocks.summary;
    return apiFetch(`/farmers/${farmerId}/summary`);
  },

  async getHarvest(farmerId = 'demo-somchai'): Promise<HarvestPrediction[]> {
    if (USE_MOCKS) return mocks.harvest;
    return apiFetch(`/harvest/${farmerId}`);
  },

  async getAssets(farmerId = 'demo-somchai'): Promise<AssetOverview> {
    if (USE_MOCKS) return mocks.assets;
    return apiFetch(`/assets/${farmerId}`);
  },

  async compareFairPrice(body: FairPriceRequest): Promise<FairPriceResult> {
    if (USE_MOCKS) return mocks.fairprice;
    return apiFetch('/fairprice/compare', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async getInsights(farmerId = 'demo-somchai'): Promise<InsightsResponse> {
    if (USE_MOCKS) return mocks.insights;
    return apiFetch(`/insights/${farmerId}`);
  },

  async checkAfford(
    farmerId: string,
    item: string,
    cost_thb: number,
  ): Promise<AffordabilityResult> {
    if (USE_MOCKS) {
      return { ...mocks.afford, item, cost_thb };
    }
    return apiFetch(`/insights/${farmerId}/afford`, {
      method: 'POST',
      body: JSON.stringify({ item, cost_thb }),
    });
  },

  async agentChat(
    farmerId: string,
    message: string,
    preferLang?: 'en' | 'th',
  ): Promise<AgentChatResponse> {
    if (USE_MOCKS) return mocks.chat;
    return apiFetch('/agent/chat', {
      method: 'POST',
      body: JSON.stringify({
        farmer_id: farmerId,
        message,
        ...(preferLang ? { prefer_lang: preferLang } : {}),
      }),
    });
  },

  async agentVoice(
    audio: Blob | ArrayBuffer | { uri: string; name?: string; type?: string },
    farmerId = 'demo-somchai',
    preferLang?: 'en' | 'th',
  ): Promise<AgentVoiceResponse> {
    if (USE_MOCKS) return mocks.voice;
    const form = new FormData();
    form.append('farmer_id', farmerId);
    if (preferLang) {
      form.append('prefer_lang', preferLang);
    }
    if (audio && typeof audio === 'object' && 'uri' in audio) {
      // React Native / Expo file upload shape
      form.append('audio', {
        uri: audio.uri,
        name: audio.name ?? 'clip.m4a',
        type: audio.type ?? 'audio/mp4',
      } as unknown as Blob);
    } else {
      form.append('audio', new Blob([audio as BlobPart]), 'clip.m4a');
    }
    const res = await fetch(`${API_URL}/agent/voice`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      throw new ApiError(res.status, '/agent/voice', await readErrorDetail(res));
    }
    return (await res.json()) as AgentVoiceResponse;
  },

  // ---- User-entered data (see the user-data API contract) -------------------

  async updateSummary(
    patch: SummaryPatch,
    farmerId = DEFAULT_FARMER,
  ): Promise<FarmerSummary> {
    if (USE_MOCKS) return readOnly();
    return apiFetch(`/farmers/${farmerId}/summary`, json('PATCH', patch));
  },

  listPlots: plots.list,
  addPlot: plots.add,
  updatePlot: plots.update,
  deletePlot: plots.remove,

  /** Raw asset rows (editable). `getAssets` stays the computed overview. */
  listAssets: assetRows.list,
  addAsset: assetRows.add,
  updateAsset: assetRows.update,
  deleteAsset: assetRows.remove,

  listTransactions: transactions.list,
  addTransaction: transactions.add,
  updateTransaction: transactions.update,
  deleteTransaction: transactions.remove,

  listExpenses: expenses.list,
  addExpense: expenses.add,
  updateExpense: expenses.update,
  deleteExpense: expenses.remove,

  async listOffers(crop: string, farmerId = DEFAULT_FARMER): Promise<BuyerOffer[]> {
    if (USE_MOCKS) return [];
    return apiFetch(`/farmers/${farmerId}/offers?crop=${encodeURIComponent(crop)}`);
  },

  async addOffer(input: BuyerOfferInput, farmerId = DEFAULT_FARMER): Promise<BuyerOffer> {
    if (USE_MOCKS) return readOnly();
    return apiFetch(`/farmers/${farmerId}/offers`, json('POST', input));
  },

  async deleteOffer(offerId: string, farmerId = DEFAULT_FARMER): Promise<OkResponse> {
    if (USE_MOCKS) return readOnly();
    return apiFetch(
      `/farmers/${farmerId}/offers/${encodeURIComponent(offerId)}`,
      json('DELETE'),
    );
  },

  async resetDemoData(farmerId = DEFAULT_FARMER): Promise<OkResponse> {
    if (USE_MOCKS) return readOnly();
    return apiFetch(`/farmers/${farmerId}/reset`, json('POST'));
  },
};

/** True for offers the farmer entered (contract: `user-offer-` id prefix). */
export function isUserOfferId(id: string): boolean {
  return id.startsWith('user-offer-');
}

export { USE_MOCKS, API_URL };
