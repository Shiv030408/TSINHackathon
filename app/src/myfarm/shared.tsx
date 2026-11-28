/** Small building blocks shared by the My Farm sections. */
import { ReactNode, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '../components/Card';
import {
  Badge,
  confirmAction,
  DangerButton,
  fill,
  friendlyError,
  GhostButton,
  PrimaryButton,
  SkeletonRows,
  useToast,
} from '../components/form';
import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors, spacing, typography } from '../theme';
import type { RowSource } from '../types';

export function SectionCard({
  title,
  sub,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  sub?: string;
  addLabel?: string;
  onAdd?: () => void;
  children: ReactNode;
}) {
  const { fonts } = useAppFonts();
  return (
    <Card elevated style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text accessibilityRole="header" style={[styles.title, { fontFamily: fonts.display }]}>
            {title}
          </Text>
          {sub ? <Text style={styles.sub}>{sub}</Text> : null}
        </View>
        {addLabel && onAdd ? (
          <GhostButton label={addLabel} onPress={onAdd} icon="＋" compact />
        ) : null}
      </View>
      {children}
    </Card>
  );
}

export function SourceBadge({ source }: { source: RowSource | undefined }) {
  const { t } = useLanguage();
  return source === 'user' ? (
    <Badge label={t.myFarm.yoursBadge} tone="accent" />
  ) : (
    <Badge label={t.myFarm.demoBadge} tone="neutral" />
  );
}

/** Loading skeleton / error with retry, for a section whose rows are null. */
export function SectionStatus({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useLanguage();
  if (!error) return <SkeletonRows count={2} />;
  return (
    <View style={styles.status}>
      <Text style={styles.statusText}>{friendlyError(error, t)}</Text>
      <GhostButton label={t.common.retry} onPress={onRetry} compact />
    </View>
  );
}

/** Save (+ Delete when editing) footer for an editor sheet. */
export function SheetFooter({
  isNew,
  saving,
  onSave,
  onDelete,
  saveLabel,
}: {
  isNew: boolean;
  saving: boolean;
  onSave: () => void;
  onDelete?: () => void;
  saveLabel?: string;
}) {
  const { t } = useLanguage();
  return (
    <>
      {!isNew && onDelete ? (
        <DangerButton label={t.form.delete} onPress={onDelete} outline disabled={saving} />
      ) : null}
      <PrimaryButton
        label={saving ? t.form.saving : saveLabel ?? (isNew ? t.form.add : t.form.save)}
        onPress={onSave}
        loading={saving}
        style={styles.grow}
      />
    </>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.formError} accessibilityRole="alert">
      <Text style={styles.formErrorText}>{message}</Text>
    </View>
  );
}

/**
 * Confirm + delete + toast. Returns a handler `(id, name) => Promise<boolean>`
 * (true when deleted) so a sheet can close itself afterwards.
 */
export function useConfirmDelete(
  remove: (id: string) => Promise<void>,
  deletedMessage: string,
) {
  const { t } = useLanguage();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const run = async (id: string, name: string): Promise<boolean> => {
    if (busy) return false;
    const ok = await confirmAction({
      title: t.form.confirmDeleteTitle,
      message: fill(t.form.confirmDeleteBody, { name }),
      confirmLabel: t.form.delete,
      cancelLabel: t.form.cancel,
    });
    if (!ok) return false;
    setBusy(true);
    try {
      await remove(id);
      toast(deletedMessage);
      return true;
    } catch (e) {
      toast(friendlyError(e, t), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return run;
}

export const sectionStyles = StyleSheet.create({
  list: { marginTop: spacing.xs },
  moreRow: { alignItems: 'center', paddingTop: spacing.sm },
});

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, flexWrap: 'wrap' },
  headerText: { flex: 1, minWidth: 160, gap: 2 },
  title: { ...typography.title, fontSize: 20, lineHeight: 28 },
  sub: { ...typography.caption, lineHeight: 20 },
  status: { gap: spacing.sm, alignItems: 'flex-start' },
  statusText: { ...typography.body, color: colors.danger },
  grow: { flex: 1 },
  formError: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    padding: spacing.md,
  },
  formErrorText: { ...typography.body, color: colors.danger, lineHeight: 22 },
});
