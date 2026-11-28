// T3 — Asset Overview tab. Self-contained (plain React Native) so it works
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

type AssetType = "land" | "equipment" | "livestock" | "crop";
type AssetOverview = {
  total_value_thb: number;
  by_type: { type: AssetType; value_thb: number }[];
  items: { id: string; name: string; type: string; quantity: number; value_thb: number; note_th?: string }[];
  net_worth_thb: number;
};

const FARMER_ID = "demo-somchai";
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "";
const USE_MOCKS = process.env.EXPO_PUBLIC_USE_MOCKS === "true" || !API_URL;

const MOCK: AssetOverview = {
  total_value_thb: 3_694_296,
  by_type: [
    { type: "land", value_thb: 3_450_000 },
    { type: "equipment", value_thb: 30_800 },
    { type: "livestock", value_thb: 75_000 },
    { type: "crop", value_thb: 138_496 },
  ],
  items: [
    { id: "a-land", name: "ที่นา", type: "land", quantity: 23, value_thb: 3_450_000, note_th: "23 ไร่ × ฿150,000/ไร่" },
    { id: "a-tractor", name: "รถไถเดินตาม", type: "equipment", quantity: 1, value_thb: 30_000, note_th: "ซื้อปี 2565 · ค่าเสื่อม 40%" },
    { id: "a-pump", name: "ปั๊มน้ำ", type: "equipment", quantity: 1, value_thb: 800, note_th: "ซื้อปี 2553 · ค่าเสื่อม 90%" },
    { id: "a-cows", name: "วัว", type: "livestock", quantity: 3, value_thb: 75_000, note_th: "3 ตัว × ฿25,000" },
    { id: "crop-plot-rice", name: "ข้าวหอมมะลิ (ในแปลง)", type: "crop", quantity: 15, value_thb: 80_256, note_th: "รายได้คาดการณ์ ฿100,320 × 80% (เผื่อความเสี่ยง)" },
    { id: "crop-plot-cassava", name: "มันสำปะหลัง (ในแปลง)", type: "crop", quantity: 8, value_thb: 58_240, note_th: "รายได้คาดการณ์ ฿72,800 × 80% (เผื่อความเสี่ยง)" },
  ],
  net_worth_thb: 3_656_296,
};

const TYPE_META: Record<string, { th: string; icon: string; color: string }> = {
  land: { th: "ที่ดิน", icon: "🏞️", color: "#2E7D32" },
  equipment: { th: "เครื่องมือ/เครื่องจักร", icon: "🚜", color: "#1565C0" },
  livestock: { th: "ปศุสัตว์", icon: "🐄", color: "#8B5E3C" },
  crop: { th: "พืชในแปลง", icon: "🌾", color: "#C9A227" },
};

const baht = (n: number) => `${n < 0 ? "-" : ""}฿${Math.abs(Math.round(n)).toLocaleString("en-US")}`;

async function fetchAssets(): Promise<AssetOverview> {
  if (USE_MOCKS) return MOCK;
  const res = await fetch(`${API_URL}/assets/${FARMER_ID}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function Breakdown({ data }: { data: AssetOverview }) {
  const total = data.total_value_thb || 1;
  const rows = data.by_type.filter((b) => b.value_thb > 0);
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>สัดส่วนทรัพย์สิน</Text>
      <View style={styles.stack}>
        {rows.map((b) => (
          <View
            key={b.type}
            style={{ flex: b.value_thb / total, backgroundColor: TYPE_META[b.type]?.color ?? "#999" }}
          />
        ))}
      </View>
      {rows.map((b) => {
        const m = TYPE_META[b.type];
        const pct = (b.value_thb / total) * 100;
        return (
          <View key={b.type} style={styles.legendRow}>
            <View style={[styles.dot, { backgroundColor: m?.color ?? "#999" }]} />
            <Text style={{ flex: 1 }}>{m?.icon} {m?.th ?? b.type}</Text>
            <Text style={styles.muted}>{pct < 1 ? "<1" : pct.toFixed(0)}%  </Text>
            <Text style={styles.strong}>{baht(b.value_thb)}</Text>
          </View>
        );
      })}
    </View>
  );
}

export default function AssetsScreen() {
  const [data, setData] = useState<AssetOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await fetchAssets());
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
        <Text style={styles.sectionTitle}>โหลดข้อมูลไม่สำเร็จ</Text>
        <Pressable style={styles.retry} onPress={load}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>ลองอีกครั้ง</Text>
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

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <Text style={styles.headerLabel}>ความมั่งคั่งสุทธิ</Text>
        <Text style={styles.headerValue}>{baht(data.net_worth_thb)}</Text>
        <Text style={styles.headerSub}>มูลค่าทรัพย์สินรวม {baht(data.total_value_thb)}</Text>
        <Text style={styles.headerHint}>= ทรัพย์สิน + เงินสด + เงินออม − หนี้สิน</Text>
      </View>

      <Breakdown data={data} />

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>รายการทรัพย์สิน</Text>
        {data.items.map((i) => (
          <View key={i.id} style={styles.itemRow}>
            <Text style={styles.itemIcon}>{TYPE_META[i.type]?.icon ?? "•"}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{i.name}</Text>
              {i.note_th ? <Text style={styles.muted}>{i.note_th}</Text> : null}
            </View>
            <Text style={styles.strong}>{baht(i.value_thb)}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F3EC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  header: { backgroundColor: "#1B5E20", borderRadius: 16, padding: 16 },
  headerLabel: { color: "#E8F5E9", fontSize: 14 },
  headerValue: { color: "#fff", fontSize: 30, fontWeight: "700", marginTop: 4 },
  headerSub: { color: "#E8F5E9", fontSize: 14, marginTop: 6 },
  headerHint: { color: "#A5D6A7", fontSize: 12, marginTop: 2 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: "#1B1B1B" },
  stack: { flexDirection: "row", height: 16, borderRadius: 8, overflow: "hidden", marginVertical: 4 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: "#F0F0F0" },
  itemIcon: { fontSize: 24 },
  itemName: { fontSize: 15, fontWeight: "600" },
  muted: { color: "#6B6B6B", fontSize: 12 },
  strong: { fontWeight: "700", fontSize: 14 },
  retry: { backgroundColor: "#2E7D32", borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
});
