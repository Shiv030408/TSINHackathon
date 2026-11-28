import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { client } from '../api/client';
import { DangerButton, GhostButton, Sheet } from '../components/form';
import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, typography } from '../theme';
import { SectionCard } from './SectionCard';
import { friendlyError } from './shared';

type Props = {
  farmerId: string;
  onDone: (message: string) => void;
};

/** Reset every user edit, behind a confirm step. */
export function ResetSection({ farmerId, onDone }: Props) {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const m = t.myFarm;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await client.resetDemoData(farmerId);
      setOpen(false);
      onDone(m.resetDone);
    } catch (e) {
      setError(friendlyError(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard title={m.resetTitle}>
      <Text style={[styles.body, { fontFamily: active.sans }]}>{m.resetBody}</Text>
      <DangerButton
        label={m.resetButton}
        icon="reset"
        onPress={() => {
          setError(null);
          setOpen(true);
        }}
      />

      <Sheet
        visible={open}
        title={m.resetConfirmTitle}
        onClose={() => setOpen(false)}
        footer={
          <>
            {error ? (
              <Text style={[styles.error, { fontFamily: active.sansMedium }]}>{error}</Text>
            ) : null}
            <DangerButton
              label={m.resetConfirm}
              icon="reset"
              busy={busy}
              onPress={() => void confirm()}
            />
            <GhostButton label={m.cancel} onPress={() => setOpen(false)} />
          </>
        }>
        <Text style={[styles.body, { fontFamily: active.sans }]}>{m.resetConfirmBody}</Text>
      </Sheet>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  body: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textSecondary,
    marginBottom: 12,
  },
  error: {
    fontSize: 14,
    lineHeight: 19,
    color: colors.danger,
    textAlign: 'center',
  },
});
