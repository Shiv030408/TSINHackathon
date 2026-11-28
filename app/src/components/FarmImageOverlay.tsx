/**
 * Farm visual for Home. Demo path uses a pre-analysed image with outlines
 * baked in (`showOutlines=false`). Live outline overlays remain optional.
 */
import { Image, type ImageSourcePropType, StyleSheet, Text, View } from 'react-native';

import { ParcelOutline } from '@/src/onboarding/ParcelOutline';
import type { OnboardingParcel } from '@/src/onboarding/storage';
import { colors, continuous, radius, shadows, spacing } from '@/src/theme';

type Props = {
  imageSource: ImageSourcePropType | { uri: string } | null;
  parcels: OnboardingParcel[];
  /** Crop label for each parcel id (already localized). */
  labelFor: (parcel: OnboardingParcel) => string;
  emptyLabel?: string;
  height?: number;
  /** When false, skip ParcelOutline (image already has labels). Default true. */
  showOutlines?: boolean;
};

export function FarmImageOverlay({
  imageSource,
  parcels,
  labelFor,
  emptyLabel,
  height = 200,
  showOutlines = true,
}: Props) {
  return (
    <View style={[styles.wrap, { height }]} accessibilityRole="image">
      {imageSource ? (
        <Image source={imageSource} style={styles.image} resizeMode="cover" />
      ) : (
        <View style={styles.empty}>
          {emptyLabel ? <Text style={styles.emptyText}>{emptyLabel}</Text> : null}
        </View>
      )}
      {showOutlines
        ? parcels.map((p) => (
            <ParcelOutline
              key={p.id}
              label={labelFor(p)}
              active={false}
              box={p.box}
            />
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.xl,
    ...continuous,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    ...shadows.soft,
  },
  image: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  empty: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.primarySoft,
  },
  emptyText: {
    color: colors.textMuted,
    textAlign: 'center',
    fontSize: 14,
  },
});
