/** Data + editor hooks shared by the My Farm sections. */
import { useCallback, useEffect, useState } from 'react';

import { friendlyError, isNotFound, useToast } from '../components/form';
import type { Strings } from '../i18n';
import { useLanguage } from '../i18n/LanguageContext';
import { bumpDataVersion, useRefetchOnChange } from '../state/dataVersion';

export type CollectionApi<Row, Input> = {
  list: () => Promise<Row[]>;
  add: (input: Input) => Promise<Row>;
  update: (id: string, input: Input) => Promise<Row>;
  remove: (id: string) => Promise<unknown>;
};

/** Loads one collection, keeps it fresh on data changes, and exposes writes. */
export function useCollection<Row extends { id: string }, Input>(api: CollectionApi<Row, Input>) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    try {
      setRows(await api.list());
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);
  useRefetchOnChange(load);

  const save = useCallback(
    async (input: Input, id?: string) => {
      const row = id ? await api.update(id, input) : await api.add(input);
      setRows((prev) => {
        if (!prev) return [row];
        return id ? prev.map((r) => (r.id === id ? row : r)) : [...prev, row];
      });
      bumpDataVersion();
      return row;
    },
    [api],
  );

  const remove = useCallback(
    async (id: string) => {
      try {
        await api.remove(id);
      } catch (e) {
        // Already gone on the server — treat as success, list refreshes below.
        if (!isNotFound(e)) throw e;
      }
      setRows((prev) => prev?.filter((r) => r.id !== id) ?? prev);
      bumpDataVersion();
    },
    [api],
  );

  return { rows, error, load, save, remove };
}

export type FieldErrors<F> = Partial<Record<keyof F, string>>;

type EditorOptions<Row extends { id: string }, Form, Input> = {
  empty: () => Form;
  fromRow: (row: Row) => Form;
  /** Return {} when valid. */
  validate: (form: Form, t: Strings) => FieldErrors<Form>;
  toInput: (form: Form) => Input;
  save: (input: Input, id?: string) => Promise<Row>;
  reload: () => unknown;
  savedMessage: string;
};

/** Open/close + form state + validation + submit for one add/edit sheet. */
export function useEditor<Row extends { id: string }, Form, Input>(
  opts: EditorOptions<Row, Form, Input>,
) {
  const { t } = useLanguage();
  const toast = useToast();
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState<Form>(opts.empty);
  const [errors, setErrors] = useState<FieldErrors<Form>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const open = useCallback(
    (row?: Row) => {
      setEditingId(row?.id);
      setForm(row ? opts.fromRow(row) : opts.empty());
      setErrors({});
      setFormError(null);
      setVisible(true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [opts.fromRow, opts.empty],
  );

  const close = useCallback(() => {
    if (!saving) setVisible(false);
  }, [saving]);

  const set = useCallback(<K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }, []);

  const submit = async () => {
    const found = opts.validate(form, t);
    const hasErrors = Object.values(found).some(Boolean);
    setErrors(found);
    if (hasErrors) {
      setFormError(t.form.fixErrors);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await opts.save(opts.toInput(form), editingId);
      setVisible(false);
      toast(opts.savedMessage);
    } catch (e) {
      if (isNotFound(e)) {
        setVisible(false);
        toast(t.form.notFound, 'error');
        void opts.reload();
      } else {
        setFormError(friendlyError(e, t));
      }
    } finally {
      setSaving(false);
    }
  };

  return {
    visible,
    isNew: editingId == null,
    editingId,
    form,
    set,
    errors,
    formError,
    saving,
    open,
    close,
    submit,
  };
}
