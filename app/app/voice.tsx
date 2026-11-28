import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  type AudioPlayer,
} from 'expo-audio';
import Constants from 'expo-constants';
import { cacheDirectory, EncodingType, writeAsStringAsync } from 'expo-file-system/legacy';
import * as Speech from 'expo-speech';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, client } from '@/src/api/client';
import { AppIcon } from '@/src/components/AppIcon';
import { BrandHeader } from '@/src/components/BrandHeader';
import { Enter, PressScale } from '@/src/components/motion';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { ScreenTopBar } from '@/src/components/ScreenTopBar';
import { useLanguage } from '@/src/i18n/LanguageContext';
import { localize } from '@/src/i18n';
import type { Lang } from '@/src/i18n';
import { useFarmer } from '@/src/farmer/FarmerContext';
import { colors, fonts, layout, radius, spacing, touchTarget, typography } from '@/src/theme';

/** Placeholder while STT runs — never show emoji in the transcript bubble. */
const VOICE_PENDING = '…';

type Bubble = {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
};

type VoiceStrings = {
  llmUnavailable: string;
  errorReply: string;
  micUnavailable: string;
  micPermissionDenied: string;
  micNotReady: string;
  micSimulatorHint: string;
};

/** True on iOS Simulator / Android emulator (no reliable hardware mic). */
function isEmulator(): boolean {
  if (Platform.OS === 'web') return false;
  // expo-constants still exposes isDevice at runtime (typed as optional legacy).
  const deviceFlag = (Constants as { isDevice?: boolean }).isDevice;
  if (typeof deviceFlag === 'boolean') return !deviceFlag;
  return false;
}

function agentErrorText(err: unknown, t: VoiceStrings): string {
  if (err instanceof ApiError && (err.status === 503 || err.status === 504)) {
    return err.message.includes('OPENAI_API_KEY')
      ? t.llmUnavailable
      : err.message || t.llmUnavailable;
  }
  if (err instanceof Error && /503|504|OPENAI_API_KEY|LLM|Speech-to-text|timed out/i.test(err.message)) {
    return /OPENAI_API_KEY/i.test(err.message) ? t.llmUnavailable : err.message || t.errorReply;
  }
  return t.errorReply;
}

function micFailureText(err: unknown, t: VoiceStrings): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/permission|denied|NSMicrophone/i.test(msg)) {
    return t.micPermissionDenied;
  }
  if (isEmulator()) {
    return t.micSimulatorHint;
  }
  if (/Recording not allowed|allowsRecording|setAudioModeAsync/i.test(msg)) {
    return t.micUnavailable;
  }
  return t.micUnavailable;
}

/** Quick tap / aborted hold — no error bubble (avoids race false alarms). */
const HOLD_ABORT_MS = 280;

async function enableRecordingMode() {
  await setAudioModeAsync({
    allowsRecording: true,
    playsInSilentMode: true,
  });
}

async function enablePlaybackMode() {
  await setAudioModeAsync({
    allowsRecording: false,
    playsInSilentMode: true,
  });
}

function speakOnDevice(text: string, lang: Lang) {
  Speech.stop();
  Speech.speak(text, {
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
  /** Finger is down / hold session active. */
  const holdStarted = useRef(false);
  /** Native recorder.record() succeeded for this hold. */
  const recordingActive = useRef(false);
  /** Bumps on each press/release so in-flight startHold can abort. */
  const holdEpoch = useRef(0);
  /** When the current press began (ms). */
  const holdStartedAt = useRef(0);
  /** Active ElevenLabs player — stop before next record/speak. */
  const ttsPlayer = useRef<AudioPlayer | null>(null);
  const ttsGen = useRef(0);

  const chips = useMemo(
    () => [
      t.voice.chips.sellOrWait,
      t.voice.chips.bestBuyer,
      t.voice.chips.affordTractor,
      t.voice.chips.howMuchSave,
    ],
    [t],
  );

  const stopTts = useCallback(() => {
    ttsGen.current += 1;
    try {
      Speech.stop();
    } catch {
      // ignore
    }
    const player = ttsPlayer.current;
    ttsPlayer.current = null;
    if (player) {
      try {
        player.pause();
        player.remove();
      } catch {
        // ignore
      }
    }
  }, []);

  /** Always POST /agent/tts (ElevenLabs). expo-speech only if TTS fails. */
  const speakReply = useCallback(
    async (text: string, replyLang: Lang) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      stopTts();
      const gen = ttsGen.current;
      setStatus(t.voice.speaking);

      let usedElevenLabs = false;
      try {
        // Forced path for typed chat + voice replies (EN and TH).
        const tts = await client.agentTts(trimmed, replyLang);
        if (gen !== ttsGen.current) return;
        if (tts.source === 'elevenlabs' && tts.audio_base64) {
          const dir = cacheDirectory;
          if (!dir) {
            throw new Error('No cache directory for TTS audio');
          }
          await enablePlaybackMode();
          if (gen !== ttsGen.current) return;
          const path = `${dir}tts-${Date.now()}.mp3`;
          await writeAsStringAsync(path, tts.audio_base64, {
            encoding: EncodingType.Base64,
          });
          if (gen !== ttsGen.current) return;
          const player = createAudioPlayer({ uri: path }, { downloadFirst: false });
          ttsPlayer.current = player;
          player.play();
          usedElevenLabs = true;
          return;
        }
        // Key missing / empty payload — fall through to on-device speech.
      } catch {
        // Network / 502 / timeout — fall through.
      }
      if (gen !== ttsGen.current) return;
      if (!usedElevenLabs) {
        speakOnDevice(trimmed, replyLang);
      }
    },
    [stopTts, t.voice.speaking],
  );

  useEffect(() => {
    void (async () => {
      try {
        // Permission BEFORE setAudioMode — required by expo-audio on iOS.
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) return;
        await enableRecordingMode();
      } catch {
        // Mic optional — text + chips still work
      }
    })();
    return () => {
      stopTts();
    };
  }, [stopTts]);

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
        // ElevenLabs via /agent/tts — do NOT flip audio session back to
        // recording here; that cuts off playback (heard as robot/expo-speech).
        await speakReply(reply, lang);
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
    [busy, farmerId, lang, pushBubble, speakReply, t.voice],
  );

  const startHold = useCallback(async () => {
    if (busy) return;
    const epoch = ++holdEpoch.current;
    holdStarted.current = true;
    recordingActive.current = false;
    holdStartedAt.current = Date.now();
    setHolding(true);
    setStatus(t.voice.listening);

    try {
      // Free the audio session from any in-progress TTS before recording.
      stopTts();

      const perm = await requestRecordingPermissionsAsync();
      if (epoch !== holdEpoch.current) return;
      if (!perm.granted) {
        holdStarted.current = false;
        setHolding(false);
        setStatus(null);
        pushBubble({
          role: 'error',
          text: isEmulator() ? t.voice.micSimulatorHint : t.voice.micPermissionDenied,
        });
        return;
      }

      // Must enable allowsRecording on the audio session before prepare/record.
      await enableRecordingMode();
      if (epoch !== holdEpoch.current) return;

      await recorder.prepareToRecordAsync();
      if (epoch !== holdEpoch.current) return;

      recorder.record();
      if (!recorder.isRecording) {
        throw new Error('Recording not allowed on iOS. Enable with Audio.setAudioModeAsync');
      }
      recordingActive.current = true;
    } catch (err) {
      if (epoch !== holdEpoch.current) return;
      holdStarted.current = false;
      recordingActive.current = false;
      setHolding(false);
      setStatus(null);
      pushBubble({ role: 'error', text: micFailureText(err, t.voice) });
    }
  }, [busy, pushBubble, recorder, stopTts, t.voice]);

  const endHold = useCallback(async () => {
    // Cancel any in-flight startHold (permission / prepare still pending).
    holdEpoch.current += 1;

    if (!holdStarted.current) return;
    holdStarted.current = false;
    setHolding(false);

    const wasRecording = recordingActive.current;
    recordingActive.current = false;
    const heldMs = Date.now() - holdStartedAt.current;

    if (!wasRecording) {
      // Released before prepare/record finished — do NOT call stop().
      // Quick tap: silent cancel (common Expo Go race). Longer hold: hint.
      setStatus(null);
      if (heldMs >= HOLD_ABORT_MS) {
        pushBubble({
          role: 'error',
          text: isEmulator() ? t.voice.micSimulatorHint : t.voice.micNotReady,
        });
      }
      return;
    }

    setBusy(true);
    setStatus(t.voice.thinking);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        pushBubble({
          role: 'error',
          text: isEmulator() ? t.voice.micSimulatorHint : t.voice.micUnavailable,
        });
        return;
      }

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
      const reply = localize(lang, voice.reply_en, voice.reply_th);
      pushBubble({ role: 'assistant', text: reply });
      await speakReply(reply, lang);
    } catch (err) {
      // Drop the "…" placeholder so a failed request does not leave it behind.
      setBubbles((prev) =>
        prev.filter((b) => !(b.role === 'user' && b.text === VOICE_PENDING)),
      );
      // API / STT failures are NOT mic failures — permission was already granted.
      pushBubble({
        role: 'error',
        text: agentErrorText(err, t.voice),
      });
    } finally {
      setBusy(false);
      setStatus(null);
      // Do not enableRecordingMode here — it interrupts ElevenLabs playback.
      // startHold re-enables recording when the user presses the mic again.
    }
  }, [farmerId, lang, pushBubble, recorder, speakReply, t.voice]);

  return (
    <ScreenBackground style={{ flex: 1 }}>
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(insets.top, spacing.sm),
          paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.md,
        },
      ]}>
      <Enter>
        <ScreenTopBar />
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
    width: '100%',
    backgroundColor: 'transparent',
    // Symmetric — same as ScreenScroll (never FAB gutter on the right).
    paddingHorizontal: layout.screenPadding,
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
