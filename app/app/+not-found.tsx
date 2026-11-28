import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/src/theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'ไม่พบหน้า' }} />
      <View style={styles.container}>
        <Text style={styles.title}>ไม่พบหน้านี้</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>กลับหน้าหลัก</Text>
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
