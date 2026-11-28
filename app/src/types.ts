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

export type HealthResponse = { ok: boolean; llm_configured?: boolean };

// ---------------------------------------------------------------------------
// User-entered data (PATCH/POST/PUT/DELETE under /farmers/{id}/…).
// Every row from these endpoints carries `source`.
// ---------------------------------------------------------------------------

export type RowSource = 'seed' | 'user';

type RowMeta = { id: string; farmer_id: string; source: RowSource };

export type SummaryPatch = Partial<{
  name: string;
  name_en: string;
  province: string;
  household_size: number;
  cash_on_hand_thb: number;
  savings_thb: number;
  debt_thb: number;
}>;

export type PlotCrop = 'jasmine_rice' | 'cassava' | 'sugarcane';
export type PlotCondition = 'good' | 'average' | 'poor';

export type PlotInput = {
  crop: PlotCrop;
  area_rai: number;
  planted_on: string;
  condition: PlotCondition;
};
export type Plot = PlotInput & RowMeta;

export type AssetType = 'land' | 'equipment' | 'livestock' | 'crop';

export type AssetInput = {
  type: AssetType;
  name: string;
  name_en?: string;
  quantity: number;
  unit_value_thb: number;
  purchase_year: number;
  useful_life_years?: number;
};
export type Asset = AssetInput & RowMeta;

export type TransactionKind = 'income' | 'expense';
export type Recurring = 'none' | 'monthly' | 'yearly';

export type TransactionInput = {
  date: string;
  kind: TransactionKind;
  category: string;
  amount_thb: number;
  recurring: Recurring;
};
export type Transaction = TransactionInput & RowMeta;

export type UpcomingExpenseInput = {
  due_date: string;
  label: string;
  label_en?: string;
  amount_thb: number;
};
export type UpcomingExpense = UpcomingExpenseInput & RowMeta;

export type BuyerType = 'mill' | 'middleman' | 'cooperative';

export type BuyerOfferInput = {
  name: string;
  type?: BuyerType;
  crop: string;
  offer_thb_per_kg: number;
  distance_km: number;
  commission_pct?: number;
  fixed_fees_thb?: number;
  quality_deduction_pct?: number;
  days_to_payment?: number;
};
export type BuyerOffer = Required<Omit<BuyerOfferInput, 'type'>> & {
  id: string;
  type: BuyerType;
  farmer_id?: string;
  source: RowSource;
};

export type OkResponse = { ok: boolean };
