/** Shared add / edit / delete plumbing for the My Farm list sections. */
import { useCallback, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { DangerButton, GhostButton, PrimaryButton } from '../components/form';
import { useAppFonts } from '../fonts';
import { useLanguage } from '../i18n/LanguageContext';
import { colors } from '../theme';
import { friendlyError } from './shared';

type EditorState<R, F> = { row: R | null; form: F } | null;

export function useRowEditor<R extends { id: string }, F>(
  fromRow: (row: R) => F,
  blank: () => F,
) {
  const { t } = useLanguage();
  const [state, setState] = useState<EditorState<R, F>>(null);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const openNew = useCallback(() => {
    setFormError(null);
    setState({ row: null, form: blank() });
  }, [blank]);

  const openEdit = useCallback(
    (row: R) => {
      setFormError(null);
      setState({ row, form: fromRow(row) });
    },
    [fromRow],
  );

  const close = useCallback(() => setState(null), []);

  const update = useCallback((patch: Partial<F>) => {
    setState((s) => (s ? { ...s, form: { ...s.form, ...patch } } : s));
  }, []);

  /** Run a write; closes the sheet on success, shows the error inline otherwise. */
  const run = useCallback(
    async (kind: 'save' | 'delete', write: () => Promise<unknown>, onOk: () => void) => {
      setBusy(kind);
      setFormError(null);
      try {
        await write();
        setState(null);
        onOk();
      } catch (e) {
        setFormError(friendlyError(e, t));
      } finally {
        setBusy(null);
      }
    },
    [t],
  );

  return {
    open: state !== null,
    row: state?.row ?? null,
    form: state?.form ?? null,
    busy,
    formError,
    openNew,
    openEdit,
    close,
    update,
    run,
  };
}

type FooterProps = {
  editing: boolean;
  busy: 'save' | 'delete' | null;
  formError: string | null;
  onSave: () => void;
  onDelete: () => void;
  onCancel: () => void;
};

/** Save · Delete (when editing) · Cancel, with the server error above. */
export function EditorFooter({ editing, busy, formError, onSave, onDelete, onCancel }: FooterProps) {
  const { t } = useLanguage();
  const { fonts: active } = useAppFonts();
  const m = t.myFarm;
  return (
    <>
      {formError ? (
        <Text style={[styles.error, { fontFamily: active.sansMedium }]}>{formError}</Text>
      ) : null}
      <PrimaryButton
        label={busy === 'save' ? m.saving : m.save}
        disabled={busy !== null}
        onPress={onSave}
      />
      {editing ? (
        <DangerButton
          label={m.delete}
          icon="trash"
          busy={busy === 'delete'}
          disabled={busy !== null}
          onPress={onDelete}
        />
      ) : null}
      <GhostButton label={m.cancel} onPress={onCancel} />
    </>
  );
}

const styles = StyleSheet.create({
  error: {
    fontSize: 14,
    lineHeight: 19,
    color: colors.danger,
    textAlign: 'center',
  },
});
