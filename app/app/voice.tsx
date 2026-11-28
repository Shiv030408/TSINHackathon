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
import { AppIcon } from '@/src/components/AppIcon';
import { BrandHeader } from '@/src/components/BrandHeader';
import { Enter, PressScale } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { localize } from '@/src/i18n';
import type { Lang } from '@/src/i18n';
import { useFarmer } from '@/src/farmer/FarmerContext';
import { colors, fonts, radius, spacing, touchTarget, typography } from '@/src/theme';

/** Placeholder while STT runs — never show emoji in the transcript bubble. */
const VOICE_PENDING = '…';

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
  const { farmerId } = useFarmer();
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
        const res = await client.agentChat(farmerId, trimmed, lang);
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
      farmerId,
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
        const chat = await client.agentChat(farmerId, message, lang);
        if (chat.source === 'fallback') {
          pushBubble({ role: 'error', text: t.voice.fallbackNotice });
        }
        reply = localize(lang, chat.reply_en, chat.reply_th);
      } else {
        pushBubble({ role: 'user', text: VOICE_PENDING });
        const voice = await client.agentVoice(
          {
            uri,
            name: 'clip.m4a',
            type: 'audio/mp4',
          },
          farmerId,
          lang,
        );
        if (voice.source === 'fallback') {
          pushBubble({ role: 'error', text: t.voice.fallbackNotice });
        }
        setBubbles((prev) => {
          const copy = [...prev];
          for (let i = copy.length - 1; i >= 0; i -= 1) {
            if (copy[i].role === 'user' && copy[i].text === VOICE_PENDING) {
              // transcript_th holds STT text in the spoken/preferred language
              copy[i] = {
                ...copy[i],
                text: voice.transcript_th || t.voice.listening,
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
    farmerId,
    lang,
    pushBubble,
    recorder,
    t.voice,
    t.voice.chips.sellOrWait,
    t.voice.fallbackNotice,
    t.voice.llmUnavailable,
    t.voice.micUnavailable,
    t.voice.listening,
    t.voice.speaking,
    t.voice.thinking,
  ]);

  return (
    <ScreenBackground style={{ flex: 1 }}>
    <View
      style={[
        styles.screen,
        { paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.md },
      ]}>
      <Enter>
        <BrandHeader title={t.voice.title} showBrand />
      </Enter>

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
            <Text
              style={[
                styles.bubbleRole,
                item.role === 'user' && styles.bubbleRoleUser,
                item.role === 'error' && styles.bubbleRoleError,
              ]}>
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

      <PressScale pressed={holding}>
        <Pressable
          onPressIn={() => void startHold()}
          onPressOut={() => void endHold()}
          disabled={busy && !holding}
          accessibilityRole="button"
          accessibilityLabel={holding ? t.voice.releaseToSend : t.voice.holdToTalk}
          style={[
            styles.mic,
            holding && styles.micActive,
            busy && !holding && styles.disabled,
          ]}>
          <AppIcon name="mic" size={22} color={colors.textOnPrimary} />
          <Text style={styles.micText}>
            {holding ? t.voice.releaseToSend : t.voice.holdToTalk}
          </Text>
        </Pressable>
      </PressScale>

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
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  chipsBlock: { gap: spacing.xs },
  chipsLabel: { ...typography.caption, color: colors.textSecondary, fontFamily: fonts.sansSemi },
  chipsRow: { gap: spacing.sm, paddingVertical: spacing.xs },
  chip: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: touchTarget,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    maxWidth: 280,
  },
  chipText: { ...typography.caption, color: colors.primary, fontFamily: fonts.sansSemi },
  list: { flex: 1 },
  listContent: { gap: spacing.sm, paddingVertical: spacing.sm, flexGrow: 1 },
  empty: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xl,
    fontSize: 15,
  },
  bubble: {
    padding: spacing.md,
    borderRadius: radius.xl,
    maxWidth: '92%',
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
  },
  bubbleAssistant: {
    alignSelf: 'flex-start',
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
  },
  bubbleError: {
    alignSelf: 'stretch',
    backgroundColor: colors.dangerSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.danger,
  },
  bubbleRole: {
    ...typography.caption,
    marginBottom: 2,
    color: colors.textSecondary,
    fontFamily: fonts.sansSemi,
  },
  bubbleRoleUser: {
    color: colors.textOnPrimaryMuted,
  },
  bubbleRoleError: {
    color: colors.danger,
  },
  bubbleText: { ...typography.body, fontSize: 16, lineHeight: 22 },
  bubbleTextUser: { color: colors.textOnPrimary },
  bubbleTextError: { color: colors.danger, fontWeight: '600' },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusText: { ...typography.caption, color: colors.textSecondary },
  mic: {
    backgroundColor: colors.mic,
    minHeight: touchTarget + 12,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorder,
    marginTop: spacing.xs,
  },
  micActive: {
    backgroundColor: colors.danger,
  },
  micText: {
    color: colors.textOnPrimary,
    fontFamily: fonts.sansBold,
    fontSize: 17,
    letterSpacing: -0.4,
  },
  sub: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  inputRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-end',
    marginBottom: spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: touchTarget,
    maxHeight: 100,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bgElevated,
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 17,
    textAlignVertical: 'top',
  },
  send: {
    backgroundColor: colors.primary,
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    justifyContent: 'center',
  },
  sendText: { color: colors.textOnPrimary, fontFamily: fonts.sansBold, fontSize: 17 },
  disabled: { opacity: 0.55 },
});
