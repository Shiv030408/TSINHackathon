/**
 * Persist agent TTS output language (EN/TH), independent of UI / typed input.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Lang } from '../i18n';

export const VOICE_TTS_LANG_KEY = '@harvestlens/voice_tts_lang';

/** Product default matches UI English; user can switch to Thai for Alice TTS. */
export const DEFAULT_VOICE_TTS_LANG: Lang = 'en';

export async function loadVoiceTtsLang(): Promise<Lang> {
  try {
    const raw = await AsyncStorage.getItem(VOICE_TTS_LANG_KEY);
    return raw === 'th' ? 'th' : 'en';
  } catch {
    return DEFAULT_VOICE_TTS_LANG;
  }
}

export async function saveVoiceTtsLang(lang: Lang): Promise<void> {
  await AsyncStorage.setItem(VOICE_TTS_LANG_KEY, lang === 'th' ? 'th' : 'en');
}
