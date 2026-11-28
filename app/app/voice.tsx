import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Speech from 'expo-speech';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, client } from '@/src/api/client';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { localize } from '@/src/i18n';
import type { Lang } from '@/src/i18n';
import { colors, radius, spacing, typography } from '@/src/theme';

type Bubble = {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
};

function agentErrorText(
  err: unknown,
  t: {
    llmUnavailable: string;
    errorReply: string;
    micUnavailable: string;
  },
  fallbackToMic = false,
): string {
  if (err instanceof ApiError && err.status === 503) {
    return err.message.includes('OPENAI_API_KEY')
      ? t.llmUnavailable
      : err.message || t.llmUnavailable;
  }
  if (err instanceof Error && /503|OPENAI_API_KEY|LLM/i.test(err.message)) {
    return t.llmUnavailable;
  }
  return fallbackToMic ? t.micUnavailable : t.errorReply;
}

function speakReply(text: string, lang: Lang) {
  Speech.stop();
  Speech.speak(text, {
    // Match UI language: English STT/TTS uses "en"; Thai uses th-TH
    language: lang === 'en' ? 'en' : 'th-TH',
    rate: 0.92,
  });
}

export default function VoiceScreen() {
  const { t, lang } = useLanguage();
  const insets = useSafeAreaInsets();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [holding, setHolding] = useState(false);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const listRef = useRef<FlatList<Bubble>>(null);
  const holdStarted = useRef(false);

  const chips = useMemo(
    () => [
      t.voice.chips.sellOrWait,
      t.voice.chips.bestBuyer,
      t.voice.chips.affordTractor,
      t.voice.chips.howMuchSave,
    ],
    [t],
  );

  useEffect(() => {
    void (async () => {
      try {
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await requestRecordingPermissionsAsync();
      } catch {
        // Mic optional — text + chips still work
      }
    })();
    return () => {
      void Speech.stop();
    };
  }, []);

  const pushBubble = useCallback((bubble: Omit<Bubble, 'id'>) => {
    const next: Bubble = { ...bubble, id: `${Date.now()}-${Math.random()}` };
    setBubbles((prev) => [...prev, next]);
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: true });
    });
    return next;
  }, []);

  const ask = useCallback(
    async (message: string) => {
      const trimmed = message.trim();
      if (!trimmed || busy) return;
      setBusy(true);
      setStatus(t.voice.thinking);
      pushBubble({ role: 'user', text: trimmed });
      setDraft('');
      try {
        const res = await client.agentChat('demo-somchai', trimmed, lang);
        if (res.source === 'fallback') {
          pushBubble({ role: 'error', text: t.voice.fallbackNotice });
        }
        // Prefer reply matching UI language (reply_en primary when lang=en)
        const reply = localize(lang, res.reply_en, res.reply_th);
        pushBubble({ role: 'assistant', text: reply });
        setStatus(t.voice.speaking);
        speakReply(reply, lang);
      } catch (err) {
        pushBubble({
          role: 'error',
          text: agentErrorText(err, t.voice),
        });
      } finally {
        setBusy(false);
        setStatus(null);
      }
    },
    [
      busy,
      lang,
      pushBubble,
      t.voice,
      t.voice.errorReply,
      t.voice.fallbackNotice,
      t.voice.llmUnavailable,
      t.voice.speaking,
      t.voice.thinking,
    ],
  );

  const startHold = useCallback(async () => {
    if (busy) return;
    holdStarted.current = true;
    setHolding(true);
    setStatus(t.voice.listening);
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setHolding(false);
        setStatus(null);
        holdStarted.current = false;
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setHolding(false);
      setStatus(null);
      holdStarted.current = false;
    }
  }, [busy, recorder, t.voice.listening]);

  const endHold = useCallback(async () => {
    if (!holdStarted.current) return;
    holdStarted.current = false;
    setHolding(false);
    setBusy(true);
    setStatus(t.voice.thinking);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      let reply: string;

      if (!uri) {
        // Recording unavailable — text agent with the main demo question
        const message = t.voice.chips.sellOrWait;
        pushBubble({ role: 'user', text: message });
        const chat = await client.agentChat('demo-somchai', message, lang);
        if (chat.source === 'fallback') {
          pushBubble({ role: 'error', text: t.voice.fallbackNotice });
        }
        reply = localize(lang, chat.reply_en, chat.reply_th);
      } else {
        pushBubble({ role: 'user', text: '🎤 …' });
        const voice = await client.agentVoice(
          {
            uri,
            name: 'clip.m4a',
            type: 'audio/mp4',
          },
          'demo-somchai',
          lang,
        );
        if (voice.source === 'fallback') {
          pushBubble({ role: 'error', text: t.voice.fallbackNotice });
        }
        setBubbles((prev) => {
          const copy = [...prev];
          for (let i = copy.length - 1; i >= 0; i -= 1) {
            if (copy[i].role === 'user' && copy[i].text === '🎤 …') {
              // transcript_th holds STT text in the spoken/preferred language
              copy[i] = {
                ...copy[i],
                text: voice.transcript_th || '🎤',
              };
              break;
            }
          }
          return copy;
        });
        reply = localize(lang, voice.reply_en, voice.reply_th);
      }

      pushBubble({ role: 'assistant', text: reply });
      setStatus(t.voice.speaking);
      speakReply(reply, lang);
    } catch (err) {
      pushBubble({
        role: 'error',
        text: agentErrorText(err, t.voice, true),
      });
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }, [
    lang,
    pushBubble,
    recorder,
    t.voice,
    t.voice.chips.sellOrWait,
    t.voice.fallbackNotice,
    t.voice.llmUnavailable,
    t.voice.micUnavailable,
    t.voice.speaking,
    t.voice.thinking,
  ]);

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + spacing.sm }]}>
      <Text style={styles.title}>{t.voice.title}</Text>

      <View style={styles.chipsBlock}>
        <Text style={styles.chipsLabel}>{t.voice.suggestions}</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}>
          {chips.map((chip) => (
            <Pressable
              key={chip}
              disabled={busy}
              onPress={() => void ask(chip)}
              style={[styles.chip, busy && styles.disabled]}>
              <Text style={styles.chipText}>{chip}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <FlatList
        ref={listRef}
        style={styles.list}
        data={bubbles}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <Text style={styles.empty}>{t.voice.emptyHint}</Text>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.role === 'user'
                ? styles.bubbleUser
                : item.role === 'error'
                  ? styles.bubbleError
                  : styles.bubbleAssistant,
            ]}>
            <Text style={styles.bubbleRole}>
              {item.role === 'user'
                ? t.voice.you
                : item.role === 'error'
                  ? t.common.error
                  : t.voice.assistant}
            </Text>
            <Text
              style={[
                styles.bubbleText,
                item.role === 'user' && styles.bubbleTextUser,
                item.role === 'error' && styles.bubbleTextError,
              ]}>
              {item.text}
            </Text>
          </View>
        )}
      />

      {status ? (
        <View style={styles.statusRow}>
          <ActivityIndicator color={colors.primary} size="small" />
          <Text style={styles.statusText}>{status}</Text>
        </View>
      ) : null}

      <Pressable
        onPressIn={() => void startHold()}
        onPressOut={() => void endHold()}
        disabled={busy && !holding}
        style={[
          styles.mic,
          holding && styles.micActive,
          busy && !holding && styles.disabled,
        ]}>
        <Text style={styles.micEmoji}>🎤</Text>
        <Text style={styles.micText}>
          {holding ? t.voice.releaseToSend : t.voice.holdToTalk}
        </Text>
      </Pressable>

      <Text style={styles.sub}>{t.voice.typeFallback}</Text>
      <View style={styles.inputRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={t.voice.chips.sellOrWait}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          editable={!busy}
          multiline
        />
        <Pressable
          onPress={() => void ask(draft)}
          disabled={busy || !draft.trim()}
          style={[styles.send, (busy || !draft.trim()) && styles.disabled]}>
          <Text style={styles.sendText}>{t.voice.send}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  title: { ...typography.title },
  chipsBlock: { gap: spacing.xs },
  chipsLabel: { ...typography.caption, fontWeight: '600' },
  chipsRow: { gap: spacing.sm, paddingVertical: spacing.xs },
  chip: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 280,
  },
  chipText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  list: { flex: 1 },
  listContent: { gap: spacing.sm, paddingVertical: spacing.sm, flexGrow: 1 },
  empty: {
    ...typography.caption,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  bubble: {
    padding: spacing.md,
    borderRadius: radius.lg,
    maxWidth: '92%',
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
  },
  bubbleAssistant: {
    alignSelf: 'flex-start',
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleError: {
    alignSelf: 'stretch',
    backgroundColor: '#FCE8E6',
    borderWidth: 1,
    borderColor: colors.danger,
  },
  bubbleRole: {
    ...typography.caption,
    marginBottom: 2,
    opacity: 0.85,
  },
  bubbleText: { ...typography.body },
  bubbleTextUser: { color: colors.white },
  bubbleTextError: { color: colors.danger, fontWeight: '600' },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusText: { ...typography.caption },
  mic: {
    backgroundColor: colors.mic,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  micActive: {
    backgroundColor: colors.danger,
    transform: [{ scale: 1.02 }],
  },
  micEmoji: { fontSize: 22 },
  micText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  sub: { ...typography.caption },
  inputRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bgElevated,
    color: colors.text,
    textAlignVertical: 'top',
  },
  send: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    justifyContent: 'center',
  },
  sendText: { color: colors.white, fontWeight: '700' },
  disabled: { opacity: 0.55 },
});
