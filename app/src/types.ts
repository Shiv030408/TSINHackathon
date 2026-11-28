/** TypeScript types mirroring shared/contracts.md */

export type HarvestPrediction = {
  plot_id: string;
  crop: string;
  area_rai: number;
  expected_harvest_date: string;
  yield_kg: { low: number; expected: number; high: number };
  forecast_price_thb_per_kg: number;
  income_thb: { low: number; expected: number; high: number };
  explanation_th: string;
  explanation_en?: string;
};

export type HarvestIncomeRequest = {
  crop: string;
  quantity_kg: number;
  price_thb_per_kg?: number;
};

export type HarvestIncomeResponse = {
  crop: string;
  quantity_kg: number;
  price_thb_per_kg: number;
  income_thb: number;
  price_source: 'farmer' | 'nabc';
  price_date?: string;
  reference_low_thb_per_kg?: number;
  reference_high_thb_per_kg?: number;
  disclaimer_th: string;
  disclaimer_en: string;
};

export type AssetOverview = {
  total_value_thb: number;
  by_type: {
    type: 'land' | 'equipment' | 'livestock' | 'crop';
    value_thb: number;
  }[];
  items: {
    id: string;
    name: string;
    name_en?: string;
    type: string;
    quantity: number;
    value_thb: number;
    note_th?: string;
    note_en?: string;
  }[];
  net_worth_thb: number;
};

export type CashShortfallResponse = {
  cash_on_hand_thb: number;
  savings_thb: number;
  debt_thb: number;
  liquid_thb: number;
  next_expense?: {
    due_date: string;
    label_th: string;
    label_en: string;
    amount_thb: number;
  };
  shortfall_vs_next_expense_thb: number;
  lowest_balance_month?: string;
  lowest_balance_thb?: number;
  projected_shortfall_thb: number;
  suggested_monthly_saving_thb: number;
  summary_th: string;
  summary_en: string;
  source_note_th: string;
  source_note_en: string;
};

export type FairPriceRequest = {
  crop: string;
  quantity_kg: number;
  transport_cost_per_km_thb?: number;
  truck_capacity_kg?: number;
  buyer_ids?: string[];
};

export type OfferBreakdown = {
  buyer_id: string;
  buyer_name: string;
  buyer_name_en?: string;
  offer_thb_per_kg: number;
  gross_thb: number;
  transport_thb: number;
  commission_thb: number;
  fixed_fees_thb: number;
  quality_deduction_thb: number;
  payment_delay_cost_thb: number;
  net_thb: number;
  net_thb_per_kg: number;
  days_to_payment: number;
  rank: number;
  reason_codes: string[];
};

export type FairPriceResult = {
  best_buyer_id: string;
  offers: OfferBreakdown[];
  extra_vs_worst_thb: number;
  extra_vs_highest_headline_thb: number;
  summary_th: string;
  summary_en?: string;
};

export type MarketPriceQuote = {
  crop?: string;
  product: string;
  product_name_th: string;
  product_name_en: string;
  market_th: string;
  market_en: string;
  province_th: string;
  province_en: string;
  price_thb_per_kg?: number;
  low_thb_per_kg?: number;
  high_thb_per_kg?: number;
  price_raw: number;
  unit_raw: string;
  unit: string;
  date: string;
  n_markets?: number;
  source: string;
  source_url: string;
  period: string;
};

export type MarketPricesResponse = {
  quotes: MarketPriceQuote[];
  refreshed: boolean;
  disclaimer_th: string;
  disclaimer_en: string;
};

export type AnalyseOfferRequest = {
  crop: string;
  quantity_kg: number;
  offer_thb_per_kg: number;
  transport_thb?: number;
  distance_km?: number;
  transport_cost_per_km_thb?: number;
  truck_capacity_kg?: number;
  round_trip?: boolean;
  commission_pct?: number;
  fixed_fees_thb?: number;
  quality_deduction_pct?: number;
  days_to_payment?: number;
  grade_label?: string;
  payment_terms?: string;
};

export type AnalyseOfferResponse = {
  crop: string;
  quantity_kg: number;
  offer_thb_per_kg: number;
  gross_thb: number;
  transport_thb: number;
  commission_thb: number;
  fixed_fees_thb: number;
  quality_deduction_thb: number;
  payment_delay_cost_thb: number;
  net_thb: number;
  net_thb_per_kg: number;
  days_to_payment: number;
  grade_label?: string;
  payment_terms?: string;
  reference_thb_per_kg?: number;
  reference_date?: string;
  reference_source?: string;
  reference_low_thb_per_kg?: number;
  reference_high_thb_per_kg?: number;
  vs_reference_thb_per_kg?: number;
  vs_reference_net_thb_per_kg?: number;
  disclaimer_th: string;
  disclaimer_en: string;
  explanation_th: string;
  explanation_en: string;
};

export type InsightCard = {
  id: string;
  type:
    | 'sell_timing'
    | 'savings'
    | 'affordability'
    | 'upcoming_expense'
    | 'cashflow_warning';
  priority: 1 | 2 | 3;
  title_th: string;
  body_th: string;
  title_en: string;
  body_en: string;
  amount_thb?: number;
  action_th?: string;
  action_en?: string;
};

export type InsightsResponse = {
  cashflow_6m: {
    month: string;
    income_thb: number;
    expenses_thb: number;
    balance_thb: number;
  }[];
  suggested_monthly_saving_thb: number;
  cards: InsightCard[];
  generated_at: string;
  source: 'llm' | 'cached';
};

export type AffordabilityResult = {
  item: string;
  cost_thb: number;
  verdict: 'yes' | 'wait' | 'no';
  best_month_to_buy?: string;
  reasoning_th: string;
  reasoning_en: string;
};

export type FarmerSummary = {
  id: string;
  name: string;
  name_en?: string;
  province: string;
  household_size: number;
  cash_on_hand_thb: number;
  savings_thb: number;
  debt_thb: number;
};

export type AgentChatResponse = {
  reply_th: string;
  reply_en: string;
  used_tools: string[];
  source?: 'llm' | 'fallback';
};

export type AgentVoiceResponse = {
  transcript_th: string;
  reply_th: string;
  reply_en: string;
  source?: 'llm' | 'fallback';
};

export type AgentTtsResponse = {
  audio_base64: string;
  content_type: string;
  source: 'elevenlabs' | 'openai' | 'none';
};

export type HealthResponse = { ok: boolean; llm_configured?: boolean };

export type ExtractedRecordItem = {
  id: string;
  kind: 'sale' | 'buyer_offer' | 'expense' | 'loan';
  date?: string | null;
  crop?: string | null;
  quantity_kg?: number | null;
  price_thb_per_kg?: number | null;
  amount_thb?: number | null;
  counterparty?: string | null;
  repayment_terms?: string | null;
  debt_thb?: number | null;
  notes?: string | null;
  verified: boolean;
  source_image?: string | null;
};

export type FinancialHistorySummary = {
  total_sales_thb: number;
  total_expenses_thb: number;
  total_debt_thb: number;
  sale_count: number;
  expense_count: number;
  loan_count: number;
  offer_count: number;
};

export type ExtractRecordsResponse = {
  records: ExtractedRecordItem[];
  history: FinancialHistorySummary;
  source: 'gemini' | 'fallback';
  verified: boolean;
  disclaimer_th: string;
  disclaimer_en: string;
};

export type OrganiseHistoryResponse = {
  history: FinancialHistorySummary;
  verified: boolean;
  disclaimer_th: string;
  disclaimer_en: string;
};

/** Normalized 0–1 box on the satellite image (top-left origin). */
export type ParcelBoxNorm = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DetectedParcel = {
  id: string;
  box: ParcelBoxNorm;
  confidence?: number | null;
};

export type DetectParcelsResponse = {
  parcels: DetectedParcel[];
  source: 'gemini' | 'fallback';
  disclaimer_th: string;
  disclaimer_en: string;
};

// --- Farmer-entered data (write endpoints, PR #68) ---------------------------

/** Where a row comes from: the seeded demo farmer, or the farmer's own edits. */
export type RowSource = 'seed' | 'user';

/** Every crop the harvest service can forecast. */
export type PlotCropKey =
  | 'jasmine_rice'
  | 'cassava'
  | 'sugarcane'
  | 'maize'
  | 'pineapple'
  | 'rubber'
  | 'oil_palm';

export type PlotCondition = 'good' | 'average' | 'poor';

/** Fields common to every server row. */
export type UserRowMeta = {
  id: string;
  farmer_id: string;
  source: RowSource;
};

export type PlotInput = {
  crop: PlotCropKey;
  area_rai: number;
  planted_on: string;
  condition: PlotCondition;
};

export type Plot = PlotInput & UserRowMeta;

export type AssetInput = {
  type: 'land' | 'equipment' | 'livestock' | 'crop';
  name: string;
  name_en?: string;
  quantity: number;
  unit_value_thb: number;
  purchase_year: number;
  /** Optional for land/livestock (server defaults to 30). */
  useful_life_years?: number;
};

export type Asset = AssetInput & UserRowMeta;

export type TransactionKind = 'income' | 'expense';
export type TransactionRecurring = 'none' | 'monthly' | 'yearly';

export type TransactionInput = {
  date: string;
  kind: TransactionKind;
  category: string;
  amount_thb: number;
  recurring: TransactionRecurring;
};

export type Transaction = TransactionInput & UserRowMeta;

export type UpcomingExpenseInput = {
  due_date: string;
  label: string;
  label_en?: string;
  amount_thb: number;
};

export type UpcomingExpense = UpcomingExpenseInput & UserRowMeta;

/** PATCH /farmers/{id}/summary body: send only the fields that changed. */
export type SummaryPatch = Partial<
  Pick<
    FarmerSummary,
    | 'name'
    | 'name_en'
    | 'province'
    | 'household_size'
    | 'cash_on_hand_thb'
    | 'savings_thb'
    | 'debt_thb'
  >
>;
