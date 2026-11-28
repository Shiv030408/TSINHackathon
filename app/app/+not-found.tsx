import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '@/src/i18n/LanguageContext';
import { colors, spacing } from '@/src/theme';

export default function NotFoundScreen() {
  const { t } = useLanguage();

  return (
    <>
      <Stack.Screen options={{ title: t.common.notFoundTitle }} />
      <View style={styles.container}>
        <Text style={styles.title}>{t.common.notFoundBody}</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>{t.common.goHome}</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.bg,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  link: { marginTop: spacing.md, paddingVertical: spacing.md },
  linkText: { fontSize: 14, color: colors.primary, fontWeight: '600' },
});
