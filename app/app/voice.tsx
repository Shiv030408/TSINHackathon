import { useCallback, useEffect, useRef, useState } from 'react';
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

import { client } from '@/src/api/client';
import { th } from '@/src/i18n/th';
import { colors, radius, spacing, typography } from '@/src/theme';

type Bubble = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  en?: string;
};

const CHIPS = [
  th.voice.chips.sellOrWait,
  th.voice.chips.bestBuyer,
  th.voice.chips.affordTractor,
  th.voice.chips.howMuchSave,
] as const;

function speakThai(text: string) {
  Speech.stop();
  Speech.speak(text, {
    language: 'th-TH',
    rate: 0.92,
  });
}

export default function VoiceScreen() {
  const insets = useSafeAreaInsets();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [holding, setHolding] = useState(false);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const listRef = useRef<FlatList<Bubble>>(null);
  const holdStarted = useRef(false);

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
      setStatus(th.voice.thinking);
      pushBubble({ role: 'user', text: trimmed });
      setDraft('');
      try {
        const res = await client.agentChat('demo-somchai', trimmed);
        pushBubble({
          role: 'assistant',
          text: res.reply_th,
          en: res.reply_en,
        });
        setStatus(th.voice.speaking);
        speakThai(res.reply_th);
      } catch {
        pushBubble({
          role: 'assistant',
          text: 'ขออภัย ตอบไม่ได้ในตอนนี้ ลองพิมพ์อีกครั้งนะครับ',
          en: 'Sorry, I could not answer just now. Please try again.',
        });
      } finally {
        setBusy(false);
        setStatus(null);
      }
    },
    [busy, pushBubble],
  );

  const startHold = useCallback(async () => {
    if (busy) return;
    holdStarted.current = true;
    setHolding(true);
    setStatus(th.voice.listening);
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
  }, [busy, recorder]);

  const endHold = useCallback(async () => {
    if (!holdStarted.current) return;
    holdStarted.current = false;
    setHolding(false);
    setBusy(true);
    setStatus(th.voice.thinking);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      let replyTh: string;
      let replyEn: string | undefined;

      if (!uri) {
        // Recording unavailable — text agent with the main demo question
        const message = th.voice.chips.sellOrWait;
        pushBubble({ role: 'user', text: message });
        const chat = await client.agentChat('demo-somchai', message);
        replyTh = chat.reply_th;
        replyEn = chat.reply_en;
      } else {
        pushBubble({ role: 'user', text: '🎤 …' });
        const voice = await client.agentVoice({
          uri,
          name: 'clip.m4a',
          type: 'audio/mp4',
        });
        setBubbles((prev) => {
          const copy = [...prev];
          for (let i = copy.length - 1; i >= 0; i -= 1) {
            if (copy[i].role === 'user' && copy[i].text === '🎤 …') {
              copy[i] = { ...copy[i], text: voice.transcript_th };
              break;
            }
          }
          return copy;
        });
        replyTh = voice.reply_th;
        replyEn = voice.reply_en;
      }

      pushBubble({
        role: 'assistant',
        text: replyTh,
        en: replyEn,
      });
      setStatus(th.voice.speaking);
      speakThai(replyTh);
    } catch {
      // Text fallback path when mic/upload fails
      pushBubble({
        role: 'assistant',
        text: 'ไมโครโฟนใช้ไม่ได้ — พิมพ์คำถามหรือแตะคำถามแนะนำได้ครับ',
        en: 'Mic unavailable — type a question or tap a suggestion chip.',
      });
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }, [pushBubble, recorder]);

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + spacing.sm }]}>
      <Text style={styles.title}>{th.voice.title}</Text>

      <View style={styles.chipsBlock}>
        <Text style={styles.chipsLabel}>{th.voice.suggestions}</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}>
          {CHIPS.map((chip) => (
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
          <Text style={styles.empty}>
            กดค้างไมค์ พิมพ์คำถาม หรือแตะคำถามแนะนำ
          </Text>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant,
            ]}>
            <Text style={styles.bubbleRole}>
              {item.role === 'user' ? th.voice.you : th.voice.assistant}
            </Text>
            <Text
              style={[
                styles.bubbleText,
                item.role === 'user' && styles.bubbleTextUser,
              ]}>
              {item.text}
            </Text>
            {item.en ? <Text style={styles.bubbleEn}>{item.en}</Text> : null}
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
          {holding ? th.voice.releaseToSend : th.voice.holdToTalk}
        </Text>
      </Pressable>

      <Text style={styles.sub}>{th.voice.typeFallback}</Text>
      <View style={styles.inputRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={th.voice.chips.sellOrWait}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          editable={!busy}
          multiline
        />
        <Pressable
          onPress={() => void ask(draft)}
          disabled={busy || !draft.trim()}
          style={[styles.send, (busy || !draft.trim()) && styles.disabled]}>
          <Text style={styles.sendText}>{th.voice.send}</Text>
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
  bubbleRole: {
    ...typography.caption,
    marginBottom: 2,
    opacity: 0.85,
  },
  bubbleText: { ...typography.body },
  bubbleTextUser: { color: colors.white },
  bubbleEn: {
    ...typography.caption,
    marginTop: spacing.xs,
    opacity: 0.9,
  },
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
