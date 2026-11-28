// T3 — Harvest Prediction tab. Self-contained (plain React Native) so it works
// before T1's shared components land; swap the local fetch for src/api/client.ts
// and the local types for src/types.ts once they exist.
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

type Range = { low: number; expected: number; high: number };
type HarvestPrediction = {
  plot_id: string;
  crop: string;
  area_rai: number;
  expected_harvest_date: string;
  yield_kg: Range;
  forecast_price_thb_per_kg: number;
  income_thb: Range;
  explanation_th: string;
};

const FARMER_ID = "demo-somchai";
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "";
const USE_MOCKS = process.env.EXPO_PUBLIC_USE_MOCKS === "true" || !API_URL;

const MOCK: HarvestPrediction[] = [
  {
    plot_id: "plot-rice",
    crop: "jasmine_rice",
    area_rai: 15,
    expected_harvest_date: "2026-12-30",
    yield_kg: { low: 5610, expected: 6600, high: 7590 },
    forecast_price_thb_per_kg: 15.2,
    income_thb: { low: 85272, expected: 100320, high: 115368 },
    explanation_th:
      "ข้าวหอมมะลิ 15 ไร่ เก็บเกี่ยวอีก 32 วัน คาดว่าได้ประมาณ 6,600 กก. ราคาคาดการณ์ 15.20 บาท/กก.",
  },
  {
    plot_id: "plot-cassava",
    crop: "cassava",
    area_rai: 8,
    expected_harvest_date: "2027-02-25",
    yield_kg: { low: 23800, expected: 28000, high: 32200 },
    forecast_price_thb_per_kg: 2.6,
    income_thb: { low: 61880, expected: 72800, high: 83720 },
    explanation_th:
      "มันสำปะหลัง 8 ไร่ เก็บเกี่ยวอีก 89 วัน คาดว่าได้ประมาณ 28,000 กก. ราคาคาดการณ์ 2.60 บาท/กก.",
  },
];

const CROP: Record<string, { icon: string; th: string; color: string }> = {
  jasmine_rice: { icon: "🌾", th: "ข้าวหอมมะลิ", color: "#C9A227" },
  cassava: { icon: "🥔", th: "มันสำปะหลัง", color: "#8B5E3C" },
  sugarcane: { icon: "🎋", th: "อ้อย", color: "#4C9A2A" },
};

const baht = (n: number) => `฿${Math.round(n).toLocaleString("en-US")}`;
const kg = (n: number) =>
  n >= 1000 ? `${(n / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })} ตัน` : `${n} กก.`;

function daysUntil(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const target = Date.UTC(y, m - 1, d);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

function countdownTh(days: number): string {
  if (days > 0) return `อีก ${days} วัน`;
  if (days === 0) return "เก็บเกี่ยววันนี้";
  return `เลยกำหนด ${-days} วัน`;
}

async function fetchHarvest(): Promise<HarvestPrediction[]> {
  if (USE_MOCKS) return MOCK;
  const res = await fetch(`${API_URL}/harvest/${FARMER_ID}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function RangeBar({ range, max, color }: { range: Range; max: number; color: string }) {
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%` as const;
  return (
    <View style={styles.track}>
      <View
        style={[
          styles.band,
          { left: pct(range.low), width: `${((range.high - range.low) / max) * 100}%`, backgroundColor: color + "55" },
        ]}
      />
      <View style={[styles.marker, { left: pct(range.expected), backgroundColor: color }]} />
    </View>
  );
}

function HarvestCard({ p }: { p: HarvestPrediction }) {
  const c = CROP[p.crop] ?? { icon: "🌱", th: p.crop, color: "#2E7D32" };
  const days = daysUntil(p.expected_harvest_date);
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.icon}>{c.icon}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.cropName}>{c.th}</Text>
          <Text style={styles.muted}>{p.area_rai} ไร่ · {p.expected_harvest_date}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: c.color }]}>
          <Text style={styles.badgeText}>{countdownTh(days)}</Text>
        </View>
      </View>

      <Text style={styles.label}>ผลผลิตคาดการณ์</Text>
      <RangeBar range={p.yield_kg} max={p.yield_kg.high * 1.1} color={c.color} />
      <View style={styles.rowBetween}>
        <Text style={styles.muted}>{kg(p.yield_kg.low)}</Text>
        <Text style={styles.strong}>{kg(p.yield_kg.expected)}</Text>
        <Text style={styles.muted}>{kg(p.yield_kg.high)}</Text>
      </View>

      <Text style={styles.label}>รายได้คาดการณ์ (ราคา {p.forecast_price_thb_per_kg.toFixed(2)} บาท/กก.)</Text>
      <Text style={styles.income}>{baht(p.income_thb.expected)}</Text>
      <Text style={styles.muted}>
        ช่วง {baht(p.income_thb.low)} – {baht(p.income_thb.high)}
      </Text>

      <Text style={styles.explain}>{p.explanation_th}</Text>
    </View>
  );
}

export default function HarvestScreen() {
  const [data, setData] = useState<HarvestPrediction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await fetchHarvest());
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (error && !data) {
    return (
      <View style={styles.center}>
        <Text style={styles.cropName}>โหลดข้อมูลไม่สำเร็จ</Text>
        <Pressable style={styles.retry} onPress={load}>
          <Text style={styles.badgeText}>ลองอีกครั้ง</Text>
        </Pressable>
      </View>
    );
  }
  if (!data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const total = data.reduce((s, p) => s + p.income_thb.expected, 0);
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <Text style={styles.headerLabel}>รายได้จากการเก็บเกี่ยวที่คาดว่าจะได้</Text>
        <Text style={styles.headerValue}>{baht(total)}</Text>
      </View>
      {data.length === 0 ? (
        <Text style={styles.muted}>ยังไม่มีแปลงเพาะปลูก</Text>
      ) : (
        data.map((p) => <HarvestCard key={p.plot_id} p={p} />)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F3EC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  header: { backgroundColor: "#2E7D32", borderRadius: 16, padding: 16 },
  headerLabel: { color: "#E8F5E9", fontSize: 14 },
  headerValue: { color: "#fff", fontSize: 30, fontWeight: "700", marginTop: 4 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between" },
  icon: { fontSize: 36 },
  cropName: { fontSize: 18, fontWeight: "700", color: "#1B1B1B" },
  muted: { color: "#6B6B6B", fontSize: 13 },
  strong: { fontWeight: "700", fontSize: 14 },
  label: { marginTop: 10, color: "#444", fontSize: 13, fontWeight: "600" },
  income: { fontSize: 24, fontWeight: "700", color: "#2E7D32" },
  explain: { marginTop: 10, color: "#444", fontSize: 13, lineHeight: 20 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  track: { height: 12, backgroundColor: "#EEE", borderRadius: 6, marginVertical: 6, overflow: "hidden" },
  band: { position: "absolute", top: 0, bottom: 0, borderRadius: 6 },
  marker: { position: "absolute", top: 0, bottom: 0, width: 4, marginLeft: -2 },
  retry: { backgroundColor: "#2E7D32", borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
});
