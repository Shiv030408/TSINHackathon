import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ApiError, client, isUserOfferId } from '@/src/api/client';
import { BrandHeader } from '@/src/components/BrandHeader';
import { BreakdownBar } from '@/src/components/BreakdownBar';
import { Card } from '@/src/components/Card';
import { ErrorState } from '@/src/components/ErrorState';
import {
  confirmAction,
  DangerButton,
  friendlyError,
  GhostButton,
  ToastProvider,
  useToast,
} from '@/src/components/form';
import { LoadingState } from '@/src/components/LoadingState';
import { Money } from '@/src/components/Money';
import { Enter, StaggerIn } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { AddOfferSheet } from '@/src/fairprice/AddOfferSheet';
import type { Lang, Strings } from '@/src/i18n';
import { containsThai, localize } from '@/src/i18n';
import { buyerDisplayName, cropDisplayName } from '@/src/i18n/content';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { bumpDataVersion, useRefetchOnChange } from '@/src/state/dataVersion';
import {
  colors,
  fonts,
  formatThb,
  layout,
  radius,
  spacing,
  touchTarget,
  typography,
} from '@/src/theme';
import type { ScrollViewInstance } from 'react-native';
import type { FairPriceRequest, FairPriceResult, OfferBreakdown } from '@/src/types';

const CROPS = ['jasmine_rice', 'cassava'] as const;
type Crop = (typeof CROPS)[number];

const DEFAULT_CROP: Crop = 'jasmine_rice';
const DEFAULT_QTY_KG = 6000;
const SLOW_PAYMENT_DAYS = 14;
const HIGHLIGHT_MS = 2800;

type FpStrings = Strings['fairprice'];

/** Stored as a kind (not a string) so the message follows the EN/TH toggle. */
type LoadError = { kind: 'noBuyers'; crop: string } | { kind: 'generic' };

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in vars ? String(vars[k]) : m,
  );
}

function formatPerKg(n: number, f: FpStrings): string {
  return `฿${Number.isFinite(n) ? n.toFixed(2) : '-'}${f.perKg}`;
}

function reasonLabel(code: string, f: FpStrings): string {
  return (f.reasons as Record<string, string>)[code] ?? code.replace(/_/g, ' ');
}

function cropLabel(crop: string, f: FpStrings, lang: Lang): string {
  return (f.crops as Record<string, string>)[crop] ?? cropDisplayName(crop, lang);
}

function isNoBuyersError(e: unknown): boolean {
  if (e instanceof ApiError) {
    if (e.status === 404) return true;
    return /NO_BUYERS_FOR_CROP/i.test(e.message);
  }
  const msg = e instanceof Error ? e.message : String(e);
  return /NO_BUYERS_FOR_CROP/i.test(msg) || /\b404\b/.test(msg);
}

function buyerLabel(o: OfferBreakdown, lang: Lang): string {
  // User offers: buyer_name_en == name (contract), never in the static EN map.
  if (isUserOfferId(o.buyer_id)) return o.buyer_name_en || o.buyer_name;
  return buyerDisplayName(o, lang);
}

function parseQty(text: string): number {
  const n = Number(text.replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : NaN;
}

/** Buyer flagged HIGHEST_HEADLINE_PRICE, else the max sticker price. */
function findHeadlineBuyer(offers: OfferBreakdown[]): OfferBreakdown | undefined {
  return (
    offers.find((o) => o.reason_codes.includes('HIGHEST_HEADLINE_PRICE')) ??
    offers.reduce<OfferBreakdown | undefined>(
      (best, o) => (!best || o.offer_thb_per_kg > best.offer_thb_per_kg ? o : best),
      undefined,
    )
  );
}

export default function FairPriceScreen() {
  return (
    <ToastProvider>
      <FairPriceContent />
    </ToastProvider>
  );
}

function FairPriceContent() {
  const { t, lang } = useLanguage();
  const f = t.fairprice;
  const toast = useToast();
  const [crop, setCrop] = useState<Crop>(DEFAULT_CROP);
  const [qtyText, setQtyText] = useState(String(DEFAULT_QTY_KG));
  const [result, setResult] = useState<FairPriceResult | null>(null);
  const [error, setError] = useState<LoadError | null>(null);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const requestId = useRef(0);
  const scrollRef = useRef<ScrollViewInstance>(null);
  /** Offer id to spotlight once the next compare result includes it. */
  const pendingHighlight = useRef<string | null>(null);
  /** Offer id to scroll to as soon as its card has a layout. */
  const pendingScroll = useRef<string | null>(null);
  const cardY = useRef<Record<string, number>>({});

  const qty = parseQty(qtyText);
  const qtyValid = qty > 0;

  const compare = useCallback(async (body: FairPriceRequest) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    cardY.current = {};
    try {
      const res = await client.compareFairPrice(body);
      if (id !== requestId.current) return;
      if (!res.offers?.length) throw new Error('API 404: no offers');
      setResult(res);
    } catch (e) {
      if (id !== requestId.current) return;
      setResult(null);
      setError(isNoBuyersError(e) ? { kind: 'noBuyers', crop: body.crop } : { kind: 'generic' });
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  // Open the demo with results for the defaults.
  useEffect(() => {
    void compare({ crop: DEFAULT_CROP, quantity_kg: DEFAULT_QTY_KG });
  }, [compare]);

  const onCompare = useCallback(() => {
    if (!qtyValid) return;
    void compare({ crop, quantity_kg: qty });
  }, [compare, crop, qty, qtyValid]);

  // Offers are server data too: re-rank after any edit (here or on My Farm).
  const reload = useCallback(
    () => compare({ crop, quantity_kg: qtyValid ? qty : DEFAULT_QTY_KG }),
    [compare, crop, qty, qtyValid],
  );
  useRefetchOnChange(reload);

  const scrollToCard = useCallback((id: string) => {
    const y = cardY.current[id];
    if (y == null) return false;
    scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.md), animated: true });
    return true;
  }, []);

  // After a compare that includes the just-added offer: toast its rank, scroll, spotlight.
  useEffect(() => {
    const id = pendingHighlight.current;
    if (!id || loading || !result) return;
    pendingHighlight.current = null;
    const offer = result.offers.find((o) => o.buyer_id === id);
    if (!offer) return;
    toast(fill(f.offerAdded, { rank: offer.rank, total: result.offers.length }));
    setHighlightId(id);
    if (!scrollToCard(id)) pendingScroll.current = id;
  }, [result, loading, toast, f.offerAdded, scrollToCard]);

  useEffect(() => {
    if (!highlightId) return;
    const timer = setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlightId]);

  const onCardLayout = useCallback(
    (id: string, y: number) => {
      cardY.current[id] = y;
      if (pendingScroll.current === id) {
        pendingScroll.current = null;
        scrollToCard(id);
      }
    },
    [scrollToCard],
  );

  const onDeleteOffer = useCallback(
    async (o: OfferBreakdown) => {
      const name = buyerLabel(o, lang);
      const ok = await confirmAction({
        title: f.removeOfferTitle,
        message: fill(f.removeOfferBody, { name }),
        confirmLabel: f.removeOffer,
        cancelLabel: t.form.cancel,
      });
      if (!ok) return;
      try {
        await client.deleteOffer(o.buyer_id);
        toast(f.offerRemoved);
        bumpDataVersion();
      } catch (e) {
        toast(friendlyError(e, t), 'error');
      }
    },
    [f, lang, t, toast],
  );

  const errorMessage =
    error?.kind === 'noBuyers'
      ? fill(f.noBuyers, { crop: cropLabel(error.crop, f, lang) })
      : t.common.error;

  return (
    <ScreenBackground>
    <ScrollView
      ref={scrollRef}
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Enter>
        <BrandHeader title={f.title} subtitle={f.subtitle} />
      </Enter>

      {/* Inputs */}
      <Enter delayMs={70}>
      <Card elevated style={styles.inputsCard}>
        <View style={styles.group}>
          <Text style={styles.label}>{f.crop}</Text>
          <View style={styles.chips}>
            {CROPS.map((c) => {
              const active = c === crop;
              return (
                <Pressable
                  key={c}
                  onPress={() => setCrop(c)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {f.crops[c]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>{f.quantity}</Text>
          <TextInput
            value={qtyText}
            onChangeText={setQtyText}
            keyboardType="numeric"
            inputMode="numeric"
            returnKeyType="done"
            onSubmitEditing={onCompare}
            accessibilityLabel={f.quantity}
            style={[styles.input, !qtyValid && styles.inputInvalid]}
            placeholder={String(DEFAULT_QTY_KG)}
            placeholderTextColor={colors.tabInactive}
          />
          <Text style={qtyValid ? styles.helper : styles.helperError}>
            {qtyValid
              ? fill(f.tonnes, { t: (qty / 1000).toFixed(1) })
              : f.invalidQuantity}
          </Text>
        </View>

        <Pressable
          onPress={onCompare}
          disabled={!qtyValid || loading}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.btn,
            (!qtyValid || loading) && styles.btnDisabled,
            pressed && styles.btnPressed,
          ]}>
          <Text style={styles.btnText}>{f.compare}</Text>
        </Pressable>
      </Card>
      </Enter>

      {/* Add an offer I received */}
      <Enter delayMs={110}>
        <View style={styles.addOffer}>
          <GhostButton
            label={f.addOffer}
            icon="＋"
            onPress={() => setSheetOpen(true)}
            accessibilityHint={f.addOfferHint}
          />
          <Text style={styles.addOfferHint}>{f.addOfferHint}</Text>
        </View>
      </Enter>

      {/* Results */}
      {loading ? (
        <View style={styles.stateBox}>
          <LoadingState bare />
        </View>
      ) : error || !result ? (
        <View style={styles.stateBox}>
          <ErrorState bare message={errorMessage} onRetry={onCompare} />
        </View>
      ) : (
        <Results
          result={result}
          f={f}
          lang={lang}
          highlightId={highlightId}
          onCardLayout={onCardLayout}
          onDeleteOffer={(o) => void onDeleteOffer(o)}
        />
      )}
    </ScrollView>
    <AddOfferSheet
      visible={sheetOpen}
      crop={crop}
      cropLabel={cropLabel(crop, f, lang)}
      onClose={() => setSheetOpen(false)}
      onAdded={(offer) => {
        pendingHighlight.current = offer.id;
        setSheetOpen(false);
      }}
    />
    </ScreenBackground>
  );
}

function Results({
  result,
  f,
  lang,
  highlightId,
  onCardLayout,
  onDeleteOffer,
}: {
  result: FairPriceResult;
  f: FpStrings;
  lang: Lang;
  highlightId: string | null;
  onCardLayout: (id: string, y: number) => void;
  onDeleteOffer: (o: OfferBreakdown) => void;
}) {
  const best =
    result.offers.find((o) => o.buyer_id === result.best_buyer_id) ?? result.offers[0];
  const headline = findHeadlineBuyer(result.offers);
  const extra = Math.round(result.extra_vs_highest_headline_thb ?? 0);
  const showExtra = extra > 0 && headline && headline.buyer_id !== best.buyer_id;
  const summary = localize(lang, result.summary_en, result.summary_th);
  const showSummary = Boolean(summary) && !(lang === 'en' && containsThai(summary));
  const total = result.offers.length;

  return (
    <>
      <StaggerIn index={0}>
      <Card style={styles.callout} elevated>
        <Text style={styles.calloutLabel}>{f.bestDeal}</Text>
        {showExtra ? (
          <>
            <Text style={styles.calloutTitle}>
              {fill(f.calloutExtra, {
                buyer: buyerLabel(best, lang),
                amount: formatThb(extra, lang),
              })}
            </Text>
            <Text style={styles.calloutSub}>
              {fill(f.calloutVsHeadline, { buyer: buyerLabel(headline, lang) })}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.calloutTitle}>
              {fill(f.calloutSimple, { buyer: buyerLabel(best, lang) })}
            </Text>
            <Text style={styles.calloutSub}>
              {fill(f.calloutNet, { amount: formatThb(best.net_thb, lang) })}
            </Text>
          </>
        )}
        {showSummary ? <Text style={styles.summary}>{summary}</Text> : null}
      </Card>
      </StaggerIn>

      <Enter delayMs={120}>
        <View style={styles.sectionRow}>
          <Text style={styles.section}>{f.ranking}</Text>
          <Text style={styles.sectionCount}>{total}</Text>
        </View>
      </Enter>
      {result.offers.map((o, index) => (
        // Plain View owns onLayout so `y` is relative to the scroll content.
        <View key={o.buyer_id} onLayout={(e) => onCardLayout(o.buyer_id, e.nativeEvent.layout.y)}>
          <StaggerIn index={index + 1}>
            <OfferCard
              offer={o}
              f={f}
              lang={lang}
              total={total}
              isBest={o.buyer_id === best.buyer_id}
              isHeadline={o.buyer_id === headline?.buyer_id}
              highlight={o.buyer_id === highlightId}
              onDelete={isUserOfferId(o.buyer_id) ? () => onDeleteOffer(o) : undefined}
            />
          </StaggerIn>
        </View>
      ))}
    </>
  );
}

/** Gold ring that fades out — spotlights a just-added offer. */
function HighlightRing({ active }: { active: boolean }) {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) {
      opacity.setValue(0);
      return;
    }
    const anim = Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.35, duration: 520, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 520, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 1200, delay: 300, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [active, opacity]);
  return <Animated.View pointerEvents="none" style={[styles.ring, { opacity }]} />;
}

function OfferCard({
  offer: o,
  f,
  lang,
  total,
  isBest,
  isHeadline,
  highlight,
  onDelete,
}: {
  offer: OfferBreakdown;
  f: FpStrings;
  lang: Lang;
  total: number;
  isBest: boolean;
  isHeadline: boolean;
  highlight: boolean;
  onDelete?: () => void;
}) {
  const slow = o.days_to_payment > SLOW_PAYMENT_DAYS;
  const reasons = o.reason_codes.filter((c) => c !== 'HIGHEST_HEADLINE_PRICE');
  const isUser = isUserOfferId(o.buyer_id);

  return (
    <View>
    <Card style={isBest ? styles.bestCard : isUser ? styles.userCard : undefined}>
      <View style={styles.row}>
        <View style={[styles.rank, isBest && styles.rankBest]}>
          <Text style={[styles.rankText, isBest && styles.rankTextBest]}>{o.rank}</Text>
        </View>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {buyerLabel(o, lang)}
        </Text>
        {isBest ? (
          <View style={styles.bestBadge}>
            <Text style={styles.bestBadgeText}>{f.bestBadge}</Text>
          </View>
        ) : null}
      </View>

      {isUser ? (
        <View style={styles.userRow}>
          <View style={styles.userBadge}>
            <Text style={styles.userBadgeText}>★ {f.yourOffer}</Text>
          </View>
          <Text style={styles.userRank}>{fill(f.ranksOf, { rank: o.rank, total })}</Text>
        </View>
      ) : null}

      <View style={styles.tags}>
        <View style={[styles.tag, slow ? styles.tagWarning : styles.tagNeutral]}>
          <Text style={[styles.tagText, slow && styles.tagTextWarning]}>
            {o.days_to_payment === 1
              ? f.paymentDaysOne
              : fill(f.paymentDays, { days: o.days_to_payment })}
          </Text>
        </View>
        {isHeadline ? (
          <View style={[styles.tag, styles.tagAccent]}>
            <Text style={[styles.tagText, styles.tagTextAccent]}>{f.headlineTag}</Text>
          </View>
        ) : null}
        {reasons.map((c) => (
          <View
            key={c}
            style={[styles.tag, c === 'HIGHEST_NET' ? styles.tagGood : styles.tagNeutral]}>
            <Text
              style={[
                styles.tagText,
                c === 'HIGHEST_NET' && styles.tagTextGood,
                c === 'NET_NEGATIVE' && styles.tagTextDanger,
              ]}>
              {reasonLabel(c, f)}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.priceRow}>
        <View>
          <Text style={styles.meta}>{f.sticker}</Text>
          <Text style={styles.sticker}>{formatPerKg(o.offer_thb_per_kg, f)}</Text>
        </View>
        <Text style={styles.arrow}>→</Text>
        <View>
          <Text style={styles.meta}>{f.netPerKg}</Text>
          <Text style={styles.netPerKg}>{formatPerKg(o.net_thb_per_kg, f)}</Text>
        </View>
        <View style={styles.netTotal}>
          <Text style={styles.meta}>{f.netTotal}</Text>
          <Money amount={o.net_thb} />
        </View>
      </View>

      <BreakdownBar offer={o} />

      {onDelete ? (
        <View style={styles.cardActions}>
          <DangerButton label={f.removeOffer} icon="🗑" onPress={onDelete} outline compact />
        </View>
      ) : null}
    </Card>
    <HighlightRing active={highlight} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: layout.scrollBottomClearance,
    paddingRight: spacing.md + 56,
  },
  label: { ...typography.label, color: colors.textSecondary },
  inputsCard: { gap: spacing.md },
  group: { gap: spacing.sm },

  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTarget,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.body, color: colors.text, fontFamily: fonts.sansMedium },
  chipTextActive: { color: colors.textOnPrimary, fontFamily: fonts.sansBold },

  input: {
    ...typography.subtitle,
    minHeight: touchTarget,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.white,
  },
  inputInvalid: { borderColor: colors.danger },
  helper: { ...typography.caption },
  helperError: { ...typography.caption, color: colors.danger },

  btn: {
    backgroundColor: colors.primary,
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  btnPressed: { opacity: 0.85 },
  btnText: { color: colors.textOnPrimary, fontFamily: fonts.sansBold, fontSize: 16 },

  addOffer: { gap: spacing.xs },
  addOfferHint: {
    ...typography.caption,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },

  stateBox: { minHeight: 200 },

  callout: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  calloutLabel: { ...typography.label, color: colors.primary },
  calloutTitle: { ...typography.subtitle, fontSize: 18, lineHeight: 26, color: colors.text },
  calloutSub: { ...typography.caption, color: colors.textSecondary },
  summary: { ...typography.body, color: colors.textSecondary },

  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  section: { ...typography.subtitle, flex: 1 },
  sectionCount: {
    ...typography.caption,
    fontFamily: fonts.sansBold,
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    overflow: 'hidden',
  },

  bestCard: { borderColor: colors.primary, borderWidth: 2 },
  userCard: { borderColor: colors.accent, borderWidth: 1.5 },
  ring: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.accent,
    backgroundColor: 'rgba(196, 154, 60, 0.10)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  rankBest: { backgroundColor: colors.primary },
  rankText: { fontWeight: '700', color: colors.textSecondary },
  rankTextBest: { color: colors.white },
  cardTitle: { ...typography.subtitle, flex: 1 },
  bestBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  bestBadgeText: { color: colors.white, fontWeight: '700', fontSize: 12 },

  userRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  userBadge: {
    backgroundColor: colors.accentSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  userBadgeText: { color: colors.accentDeep, fontWeight: '700', fontSize: 12, lineHeight: 18 },
  userRank: { ...typography.caption, fontSize: 12, fontFamily: fonts.sansSemi, color: colors.accentDeep },

  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm },
  tagNeutral: { backgroundColor: colors.surface },
  tagWarning: { backgroundColor: colors.warningSoft },
  tagAccent: { backgroundColor: colors.accentSoft },
  tagGood: { backgroundColor: colors.primarySoft },
  tagText: { fontSize: 12, color: colors.textSecondary, fontFamily: fonts.sansMedium },
  tagTextWarning: { color: colors.warning, fontWeight: '700' },
  tagTextAccent: { color: colors.accentDeep, fontWeight: '700' },
  tagTextGood: { color: colors.primary, fontWeight: '700' },
  tagTextDanger: { color: colors.danger, fontWeight: '700' },

  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  meta: { ...typography.caption, fontSize: 12, color: colors.textSecondary },
  sticker: { ...typography.body, color: colors.textSecondary },
  arrow: { ...typography.body, color: colors.textSecondary, paddingBottom: 1 },
  netPerKg: { ...typography.body, fontWeight: '700' },
  netTotal: { flex: 1, alignItems: 'flex-end' },

  cardActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: spacing.xs },
});
