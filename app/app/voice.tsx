import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { client } from '@/src/api/client';
import { Card } from '@/src/components/Card';
import { th } from '@/src/i18n/th';
import { colors, radius, spacing, typography } from '@/src/theme';

export default function VoiceScreen() {
  const [message, setMessage] = useState('');
  const [replyTh, setReplyTh] = useState<string | null>(null);
  const [replyEn, setReplyEn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!message.trim()) return;
    setBusy(true);
    try {
      const res = await client.agentChat('demo-somchai', message.trim());
      setReplyTh(res.reply_th);
      setReplyEn(res.reply_en);
    } finally {
      setBusy(false);
    }
  }

  async function mockMic() {
    setBusy(true);
    try {
      const res = await client.agentVoice(new ArrayBuffer(0));
      setMessage(res.transcript_th);
      setReplyTh(res.reply_th);
      setReplyEn(res.reply_en);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{th.voice.title}</Text>
      <Pressable
        onPress={mockMic}
        disabled={busy}
        style={[styles.mic, busy && { opacity: 0.6 }]}>
        <Text style={styles.micText}>🎤 {th.voice.holdToTalk}</Text>
      </Pressable>
      <Text style={styles.sub}>{th.voice.typeFallback}</Text>
      <TextInput
        value={message}
        onChangeText={setMessage}
        placeholder="ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        multiline
      />
      <Pressable onPress={send} disabled={busy} style={styles.btn}>
        <Text style={styles.btnText}>{th.voice.send}</Text>
      </Pressable>
      {replyTh ? (
        <Card>
          <Text style={styles.cardTitle}>ตอบกลับ</Text>
          <Text style={styles.body}>{replyTh}</Text>
          {replyEn ? <Text style={styles.en}>{replyEn}</Text> : null}
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md },
  title: { ...typography.title },
  sub: { ...typography.caption },
  mic: {
    backgroundColor: colors.mic,
    padding: spacing.lg,
    borderRadius: radius.lg,
    alignItems: 'center',
  },
  micText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  input: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.bgElevated,
    color: colors.text,
    textAlignVertical: 'top',
  },
  btn: {
    backgroundColor: colors.primary,
    padding: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  btnText: { color: colors.white, fontWeight: '700' },
  cardTitle: { ...typography.subtitle },
  body: { ...typography.body },
  en: { ...typography.caption, marginTop: spacing.xs },
});
