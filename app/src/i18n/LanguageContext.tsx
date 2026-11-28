import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '../theme';
import { getStrings, type Lang, type Strings } from './index';

type LanguageContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: Strings;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

/** Hackathon-safe English default when a screen renders outside the provider. */
function englishFallback(): LanguageContextValue {
  return {
    lang: 'en',
    setLang: () => {},
    toggleLang: () => {},
    t: getStrings('en'),
  };
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  // English is the product default; Thai only after an explicit toggle.
  const [lang, setLang] = useState<Lang>('en');

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === 'en' ? 'th' : 'en'));
  }, []);

  const value = useMemo(
    () => ({
      lang,
      setLang,
      toggleLang,
      t: getStrings(lang),
    }),
    [lang, toggleLang],
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  // Prefer the real provider; never crash tabs/screens if a layout bypasses it.
  return ctx ?? englishFallback();
}

/** Compact EN ↔ TH control for headers / settings areas. */
export function LanguageToggle() {
  const { lang, setLang, t } = useLanguage();

  return (
    <View style={styles.row} accessibilityRole="toolbar" accessibilityLabel={t.language.label}>
      <Text style={styles.caption}>{t.language.label}</Text>
      <View style={styles.group}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: lang === 'en' }}
          accessibilityLabel="Switch to English"
          onPress={() => setLang('en')}
          style={[styles.chip, lang === 'en' && styles.chipActive]}>
          <Text style={[styles.label, lang === 'en' && styles.labelActive]}>English</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: lang === 'th' }}
          accessibilityLabel="Switch to Thai"
          onPress={() => setLang('th')}
          style={[styles.chip, lang === 'th' && styles.chipActive]}>
          <Text style={[styles.label, lang === 'th' && styles.labelActive]}>ไทย</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginRight: spacing.sm,
  },
  caption: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.sm,
    minWidth: 52,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  labelActive: {
    color: colors.textOnPrimary,
  },
});
