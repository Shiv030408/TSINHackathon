/**
 * Typed fetch wrapper. When EXPO_PUBLIC_USE_MOCKS=true, returns shared/mock JSON
 * bundled via require so screens work offline before the API is up.
 */

import {
  demoDetectParcelsResponse,
  demoExtractRecordsResponse,
} from '../onboarding/demoFarm';
import type {
  AffordabilityResult,
  AgentChatResponse,
  AgentTtsResponse,
  AgentVoiceResponse,
  AnalyseOfferRequest,
  AnalyseOfferResponse,
  AssetOverview,
  CashShortfallResponse,
  DetectParcelsResponse,
  ExtractedRecordItem,
  ExtractRecordsResponse,
  FairPriceRequest,
  FairPriceResult,
  FarmerSummary,
  HarvestIncomeRequest,
  HarvestIncomeResponse,
  HarvestPrediction,
  HealthResponse,
  InsightsResponse,
  MarketPricesResponse,
  OrganiseHistoryResponse,
  Plot,
  PlotInput,
  Asset,
  AssetInput,
  SummaryPatch,
  Transaction,
  TransactionInput,
  UpcomingExpense,
  UpcomingExpenseInput,
} from '../types';

const USE_MOCKS =
  (process.env.EXPO_PUBLIC_USE_MOCKS ?? 'false').toLowerCase() === 'true';

/**
 * Demo extract theatre — satellite/records “AI” returns the Somchai fixture
 * (shared/mock/demo-farm-onboarding.json), not live OCR. Default on for demos.
 * Set EXPO_PUBLIC_DEMO_FIXTURE=false to call the real API endpoints.
 */
const USE_DEMO_FIXTURE =
  (process.env.EXPO_PUBLIC_DEMO_FIXTURE ?? 'true').toLowerCase() !== 'false';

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

/** Bundled demo seed — paint Home instantly; never wait on Render cold start. */
const seedShortfall: CashShortfallResponse = {
  cash_on_hand_thb: mocks.summary.cash_on_hand_thb,
  savings_thb: mocks.summary.savings_thb,
  debt_thb: mocks.summary.debt_thb,
  liquid_thb: mocks.summary.cash_on_hand_thb + mocks.summary.savings_thb,
  next_expense: {
    due_date: '2026-02-15',
    label_th: 'ค่าเทอม',
    label_en: 'School fees',
    amount_thb: 18000,
  },
  shortfall_vs_next_expense_thb: 0,
  lowest_balance_month: '2025-12',
  lowest_balance_thb: 5000,
  projected_shortfall_thb: 0,
  suggested_monthly_saving_thb: mocks.insights.suggested_monthly_saving_thb,
  summary_th: 'เงินสดสภาพคล่อง ฿23,200 — ค่าเทอม ก.พ. ฿18,000 ยังพอจ่ายได้',
  summary_en:
    'Liquid now ฿23,200 — February school fees ฿18,000 are covered from cash + savings.',
  source_note_th: 'จาก seed / mock',
  source_note_en: 'From local seed / mock',
};

export const seedData = {
  summary: mocks.summary,
  assets: mocks.assets,
  insights: { ...mocks.insights, source: 'cached' as const },
  shortfall: seedShortfall,
  harvest: mocks.harvest,
};

/** Home / dashboard fetches abort after this so a cold Render never hangs the UI. */
export const HOME_FETCH_TIMEOUT_MS = 6_000;

/** Agent chat: the API gives the LLM reply up to AGENT_LLM_TIMEOUT_S (32 s), so
 * the old 6 s default aborted slow but valid replies as "Request timed out". */
export const AGENT_CHAT_TIMEOUT_MS = 45_000;
/** Voice: speech-to-text plus one chat reply, each up to 32 s on the API. */
export const AGENT_VOICE_TIMEOUT_MS = 75_000;
/** ElevenLabs /agent/tts — must not use the 6 s home timeout or chat falls back to robot speech. */
export const AGENT_TTS_TIMEOUT_MS = 30_000;
/** Other user-triggered POSTs and uploads (calculators, photo reads). */
export const ACTION_TIMEOUT_MS = 30_000;

const fid = (farmerId: string) => encodeURIComponent(farmerId);

/** fetch() with an abort timer; aborts surface as ApiError 504 like apiFetch. */
async function fetchWithTimeout(
  path: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(`${API_URL}${path}`, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      throw new ApiError(504, path, 'Request timed out');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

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

type FetchOpts = RequestInit & { timeoutMs?: number };

async function apiFetch<T>(path: string, init?: FetchOpts): Promise<T> {
  const timeoutMs = init?.timeoutMs ?? HOME_FETCH_TIMEOUT_MS;
  const { timeoutMs: _drop, signal: outerSignal, ...rest } = init ?? {};
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onOuterAbort = () => ctrl.abort();
  outerSignal?.addEventListener('abort', onOuterAbort);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...rest,
      signal: ctrl.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(rest.headers ?? {}),
      },
    });
    if (!res.ok) {
      throw new ApiError(res.status, path, await readErrorDetail(res));
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof Error && e.name === 'AbortError') {
      throw new ApiError(504, path, 'Request timed out');
    }
    throw e;
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener('abort', onOuterAbort);
  }
}

/** Error detail used when a write is attempted in mock mode (UI maps it to friendly copy). */
export const MOCK_WRITE_ERROR = 'MOCK_MODE';

/** Writes can hit a cold Render instance — allow longer than dashboard reads. */
const WRITE_TIMEOUT_MS = 20_000;

function mockWriteGuard(path: string): void {
  if (USE_MOCKS) {
    throw new ApiError(0, path, MOCK_WRITE_ERROR);
  }
}

function writeJson<T>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  mockWriteGuard(path);
  return apiFetch<T>(path, {
    method,
    timeoutMs: WRITE_TIMEOUT_MS,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** GET a user-data collection; empty in mock mode (no rows to edit offline). */
function listRows<T>(path: string): Promise<T[]> {
  if (USE_MOCKS) return Promise.resolve([]);
  return apiFetch<T[]>(path, { timeoutMs: WRITE_TIMEOUT_MS });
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
    return apiFetch(`/farmers/${fid(farmerId)}/summary`);
  },

  async getHarvest(farmerId = 'demo-somchai'): Promise<HarvestPrediction[]> {
    if (USE_MOCKS) return mocks.harvest;
    return apiFetch(`/harvest/${fid(farmerId)}`);
  },

  async calcHarvestIncome(body: HarvestIncomeRequest): Promise<HarvestIncomeResponse> {
    return apiFetch('/harvest/income-calc', {
      method: 'POST',
      body: JSON.stringify(body),
      timeoutMs: ACTION_TIMEOUT_MS,
    });
  },

  async getAssets(farmerId = 'demo-somchai'): Promise<AssetOverview> {
    if (USE_MOCKS) return mocks.assets;
    return apiFetch(`/assets/${fid(farmerId)}`);
  },

  async getShortfall(farmerId = 'demo-somchai'): Promise<CashShortfallResponse> {
    if (USE_MOCKS) return seedData.shortfall;
    return apiFetch(`/assets/${fid(farmerId)}/shortfall`);
  },

  async compareFairPrice(body: FairPriceRequest): Promise<FairPriceResult> {
    if (USE_MOCKS) return mocks.fairprice;
    return apiFetch('/fairprice/compare', {
      method: 'POST',
      body: JSON.stringify(body),
      // LLM summary can need more than the 6s home read timeout.
      timeoutMs: ACTION_TIMEOUT_MS,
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
      timeoutMs: ACTION_TIMEOUT_MS,
    });
  },

  async getInsights(farmerId = 'demo-somchai'): Promise<InsightsResponse> {
    if (USE_MOCKS) return mocks.insights;
    return apiFetch(`/insights/${fid(farmerId)}`);
  },

  async checkAfford(
    farmerId: string,
    item: string,
    cost_thb: number,
  ): Promise<AffordabilityResult> {
    if (USE_MOCKS) {
      return { ...mocks.afford, item, cost_thb };
    }
    return apiFetch(`/insights/${fid(farmerId)}/afford`, {
      method: 'POST',
      body: JSON.stringify({ item, cost_thb }),
      timeoutMs: ACTION_TIMEOUT_MS,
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
      timeoutMs: AGENT_CHAT_TIMEOUT_MS,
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
    const res = await fetchWithTimeout(
      '/agent/voice',
      { method: 'POST', body: form },
      AGENT_VOICE_TIMEOUT_MS,
    );
    if (!res.ok) {
      throw new ApiError(res.status, '/agent/voice', await readErrorDetail(res));
    }
    return (await res.json()) as AgentVoiceResponse;
  },

  /** ElevenLabs TTS — always hits /agent/tts for typed + voice replies. */
  async agentTts(text: string, lang: 'en' | 'th' = 'th'): Promise<AgentTtsResponse> {
    if (USE_MOCKS) {
      return { audio_base64: '', content_type: 'audio/mpeg', source: 'none' };
    }
    return apiFetch('/agent/tts', {
      method: 'POST',
      body: JSON.stringify({ text, lang }),
      timeoutMs: AGENT_TTS_TIMEOUT_MS,
    });
  },

  /** Satellite field boxes — demo fixture by default (Somchai); optional live Gemini. */
  async detectParcels(file: {
    uri: string;
    name?: string;
    type?: string;
  }): Promise<DetectParcelsResponse> {
    if (USE_MOCKS || USE_DEMO_FIXTURE) {
      return demoDetectParcelsResponse();
    }
    try {
      const form = new FormData();
      form.append('file', {
        uri: file.uri,
        name: file.name ?? 'satellite.jpg',
        type: file.type ?? 'image/jpeg',
      } as unknown as Blob);
      const res = await fetchWithTimeout(
        '/onboarding/detect-parcels',
        { method: 'POST', body: form },
        ACTION_TIMEOUT_MS,
      );
      if (!res.ok) {
        // Never hard-fail the demo path — canned Somchai parcels.
        return demoDetectParcelsResponse();
      }
      return (await res.json()) as DetectParcelsResponse;
    } catch {
      return demoDetectParcelsResponse();
    }
  },

  /** Record extract — demo fixture by default; always verified:false until confirm. */
  async extractRecords(
    files: { uri: string; name?: string; type?: string }[],
    hint?: string,
  ): Promise<ExtractRecordsResponse> {
    if (USE_MOCKS || USE_DEMO_FIXTURE) {
      return demoExtractRecordsResponse();
    }
    try {
      const form = new FormData();
      if (hint) form.append('hint', hint);
      for (const f of files) {
        form.append('files', {
          uri: f.uri,
          name: f.name ?? 'record.jpg',
          type: f.type ?? 'image/jpeg',
        } as unknown as Blob);
      }
      const res = await fetchWithTimeout(
        '/onboarding/extract-records',
        { method: 'POST', body: form },
        ACTION_TIMEOUT_MS,
      );
      if (!res.ok) {
        // Never hard-fail the demo path — Somchai sales/expenses/loans fixture.
        return demoExtractRecordsResponse();
      }
      return (await res.json()) as ExtractRecordsResponse;
    } catch {
      return demoExtractRecordsResponse();
    }
  },

  async organiseHistory(
    records: ExtractedRecordItem[],
  ): Promise<OrganiseHistoryResponse> {
    return apiFetch('/onboarding/organise-history', {
      method: 'POST',
      body: JSON.stringify({ records }),
      timeoutMs: ACTION_TIMEOUT_MS,
    });
  },

  // --- Farmer-entered data (write endpoints, PR #68) -------------------------

  /** PATCH only the changed profile/money fields; returns the updated summary. */
  async updateSummary(patch: SummaryPatch, farmerId = 'demo-somchai'): Promise<FarmerSummary> {
    return writeJson(`/farmers/${farmerId}/summary`, 'PATCH', patch);
  },

  async listPlots(farmerId = 'demo-somchai'): Promise<Plot[]> {
    return listRows(`/farmers/${farmerId}/plots`);
  },
  async addPlot(body: PlotInput, farmerId = 'demo-somchai'): Promise<Plot> {
    return writeJson(`/farmers/${farmerId}/plots`, 'POST', body);
  },
  async updatePlot(id: string, body: PlotInput, farmerId = 'demo-somchai'): Promise<Plot> {
    return writeJson(`/farmers/${farmerId}/plots/${encodeURIComponent(id)}`, 'PUT', body);
  },
  async deletePlot(id: string, farmerId = 'demo-somchai'): Promise<{ ok: boolean }> {
    return writeJson(`/farmers/${farmerId}/plots/${encodeURIComponent(id)}`, 'DELETE');
  },

  /** Raw asset rows (the editable list) — `getAssets` is the valued overview. */
  async listAssets(farmerId = 'demo-somchai'): Promise<Asset[]> {
    return listRows(`/farmers/${farmerId}/assets`);
  },
  async addAsset(body: AssetInput, farmerId = 'demo-somchai'): Promise<Asset> {
    return writeJson(`/farmers/${farmerId}/assets`, 'POST', body);
  },
  async updateAsset(id: string, body: AssetInput, farmerId = 'demo-somchai'): Promise<Asset> {
    return writeJson(`/farmers/${farmerId}/assets/${encodeURIComponent(id)}`, 'PUT', body);
  },
  async deleteAsset(id: string, farmerId = 'demo-somchai'): Promise<{ ok: boolean }> {
    return writeJson(`/farmers/${farmerId}/assets/${encodeURIComponent(id)}`, 'DELETE');
  },

  async listTransactions(farmerId = 'demo-somchai'): Promise<Transaction[]> {
    return listRows(`/farmers/${farmerId}/transactions`);
  },
  async addTransaction(body: TransactionInput, farmerId = 'demo-somchai'): Promise<Transaction> {
    return writeJson(`/farmers/${farmerId}/transactions`, 'POST', body);
  },
  async updateTransaction(
    id: string,
    body: TransactionInput,
    farmerId = 'demo-somchai',
  ): Promise<Transaction> {
    return writeJson(
      `/farmers/${farmerId}/transactions/${encodeURIComponent(id)}`,
      'PUT',
      body,
    );
  },
  async deleteTransaction(id: string, farmerId = 'demo-somchai'): Promise<{ ok: boolean }> {
    return writeJson(`/farmers/${farmerId}/transactions/${encodeURIComponent(id)}`, 'DELETE');
  },

  async listExpenses(farmerId = 'demo-somchai'): Promise<UpcomingExpense[]> {
    return listRows(`/farmers/${farmerId}/expenses`);
  },
  async addExpense(body: UpcomingExpenseInput, farmerId = 'demo-somchai'): Promise<UpcomingExpense> {
    return writeJson(`/farmers/${farmerId}/expenses`, 'POST', body);
  },
  async updateExpense(
    id: string,
    body: UpcomingExpenseInput,
    farmerId = 'demo-somchai',
  ): Promise<UpcomingExpense> {
    return writeJson(`/farmers/${farmerId}/expenses/${encodeURIComponent(id)}`, 'PUT', body);
  },
  async deleteExpense(id: string, farmerId = 'demo-somchai'): Promise<{ ok: boolean }> {
    return writeJson(`/farmers/${farmerId}/expenses/${encodeURIComponent(id)}`, 'DELETE');
  },

  /** Clear every user edit — back to the pure Somchai demo. */
  async resetDemoData(farmerId = 'demo-somchai'): Promise<{ ok: boolean }> {
    return writeJson(`/farmers/${farmerId}/reset`, 'POST');
  },
};

export { USE_MOCKS, USE_DEMO_FIXTURE, API_URL };
