/**
 * Typed fetch wrapper. When EXPO_PUBLIC_USE_MOCKS=true, returns shared/mock JSON
 * bundled via require so screens work offline before the API is up.
 */

import type {
  AffordabilityResult,
  AgentChatResponse,
  AgentVoiceResponse,
  AnalyseOfferRequest,
  AnalyseOfferResponse,
  AssetOverview,
  CashShortfallResponse,
  FairPriceRequest,
  FairPriceResult,
  FarmerSummary,
  HarvestIncomeRequest,
  HarvestIncomeResponse,
  HarvestPrediction,
  HealthResponse,
  InsightsResponse,
  MarketPricesResponse,
} from '../types';

const USE_MOCKS =
  (process.env.EXPO_PUBLIC_USE_MOCKS ?? 'false').toLowerCase() === 'true';

/** Public Render API — used when EXPO_PUBLIC_API_URL is unset. */
const DEFAULT_API_URL = 'https://harvestlens-api-3rqn.onrender.com';

const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API_URL
).replace(/\/$/, '');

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

async function readErrorDetail(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (typeof body.detail === 'string') return body.detail;
    if (Array.isArray(body.detail)) {
      return body.detail
        .map((item) =>
          typeof item === 'object' && item && 'msg' in item
            ? String((item as { msg: unknown }).msg)
            : String(item),
        )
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

  async calcHarvestIncome(body: HarvestIncomeRequest): Promise<HarvestIncomeResponse> {
    return apiFetch('/harvest/income-calc', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async getAssets(farmerId = 'demo-somchai'): Promise<AssetOverview> {
    if (USE_MOCKS) return mocks.assets;
    return apiFetch(`/assets/${farmerId}`);
  },

  async getShortfall(farmerId = 'demo-somchai'): Promise<CashShortfallResponse> {
    return apiFetch(`/assets/${farmerId}/shortfall`);
  },

  async compareFairPrice(body: FairPriceRequest): Promise<FairPriceResult> {
    if (USE_MOCKS) return mocks.fairprice;
    return apiFetch('/fairprice/compare', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async getMarketPrices(opts?: {
    crop?: string;
    limit?: number;
    refresh?: boolean;
  }): Promise<MarketPricesResponse> {
    if (USE_MOCKS) {
      return {
        quotes: [],
        refreshed: false,
        disclaimer_th: 'ราคาอ้างอิงจาก NABC ไม่ใช่การรับประกันข้อเสนอจากผู้ซื้อรายใด',
        disclaimer_en: 'NABC reference prices are not a guaranteed buyer offer.',
      };
    }
    const q = new URLSearchParams();
    if (opts?.crop) q.set('crop', opts.crop);
    if (opts?.limit != null) q.set('limit', String(opts.limit));
    if (opts?.refresh) q.set('refresh', 'true');
    const qs = q.toString();
    return apiFetch(`/fairprice/market-prices${qs ? `?${qs}` : ''}`);
  },

  async analyseOffer(body: AnalyseOfferRequest): Promise<AnalyseOfferResponse> {
    return apiFetch('/fairprice/analyse-offer', {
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
};

export { USE_MOCKS, API_URL };
