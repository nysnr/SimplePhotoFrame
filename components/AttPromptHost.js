import React, { useEffect, useRef, useState } from 'react';
import { setOverlayOpen } from '../utils/overlayState';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { setAttPromptPresenter } from '../utils/attManager';

// In-app explanation screens for App Tracking Transparency.
//  - 'explain'  : shown once, right before the iOS dialog. One button only
//                 ("Continue"), which always leads to the iOS dialog, as Apple
//                 requires for pre-permission screens.
//  - 'reminder' : for users who declined. Shown at most once per app version
//                 (see attManager). Opens this app's page in iOS Settings.
// The content-category sentence must stay in sync with AdMob
// "Blocking controls > Sensitive categories" (dating, sexual content, sexual &
// reproductive health, alcohol and gambling are blocked as of 2026-12-07).

const TEXT = {
  ja: {
    explainTitle: '広告についてのお願い',
    reminderTitle: '広告の設定についてのお願い',
    support: 'シンプル・フォトフレームは、広告の収益で開発と運営を続けています。',
    explainAsk: 'このあと表示される画面で「許可」を選んでいただくと、あなたに合った広告が表示されやすくなり、アプリを無料で続けていく大きな支えになります。',
    reminderAsk: 'よろしければ、「設定」でこのアプリのトラッキングを許可していただけないでしょうか。あなたに合った広告が表示されやすくなり、アプリを無料で続けていく大きな支えになります。',
    safety: 'ご家族で安心して使っていただけるよう、成人向けの内容、出会い系、ギャンブル、お酒などの広告は表示しないように設定しています。',
    optional: '許可しなくても、アプリの機能はすべてこれまでどおりお使いいただけます。',
    continue: '続ける',
    openSettings: '設定を開く',
    later: '今はしない',
    never: '今後は表示しない',
  },
  en: {
    explainTitle: 'A note about ads',
    reminderTitle: 'A note about your ad settings',
    support: 'SimplePhotoFrame is kept running and improved with income from ads.',
    explainAsk: 'If you choose "Allow" on the next screen, you are more likely to see ads that suit you, and it really helps us keep the app free.',
    reminderAsk: 'If you are happy to, please allow tracking for this app in Settings. You are more likely to see ads that suit you, and it really helps us keep the app free.',
    safety: 'To keep the app family-friendly, we have set it not to show ads for adult content, dating, gambling or alcohol.',
    optional: 'Whatever you choose, every feature of the app keeps working as before.',
    continue: 'Continue',
    openSettings: 'Open Settings',
    later: 'Not now',
    never: "Don't show again",
  },
  zh: {
    explainTitle: '关于广告的说明',
    reminderTitle: '关于广告设置的说明',
    support: '简单照片相框依靠广告收入来持续开发和运营。',
    explainAsk: '如果您在接下来的画面中选择“允许”，将更容易看到适合您的广告，这对我们继续免费提供本应用帮助很大。',
    reminderAsk: '如果您愿意，请在“设置”中允许本应用跟踪。这样更容易看到适合您的广告，对我们继续免费提供本应用帮助很大。',
    safety: '为了让全家人都能放心使用，我们已设置不显示成人内容、交友、赌博和酒类等广告。',
    optional: '无论是否允许，应用的所有功能都可以照常使用。',
    continue: '继续',
    openSettings: '打开设置',
    later: '以后再说',
    never: '不再显示',
  },
  es: {
    explainTitle: 'Sobre los anuncios',
    reminderTitle: 'Sobre la configuración de anuncios',
    support: 'MarcoFotosSimple se mantiene y se mejora gracias a los ingresos por anuncios.',
    explainAsk: 'Si eliges «Permitir» en la siguiente pantalla, será más probable que veas anuncios adecuados para ti, y nos ayudas mucho a mantener la app gratuita.',
    reminderAsk: 'Si te parece bien, permite el rastreo de esta app en Ajustes. Será más probable que veas anuncios adecuados para ti, y nos ayudas mucho a mantener la app gratuita.',
    safety: 'Para que toda la familia la use con tranquilidad, la app está configurada para no mostrar anuncios de contenido para adultos, citas, apuestas ni alcohol.',
    optional: 'Elijas lo que elijas, todas las funciones de la app siguen funcionando como siempre.',
    continue: 'Continuar',
    openSettings: 'Abrir Ajustes',
    later: 'Ahora no',
    never: 'No volver a mostrar',
  },
};

const ORIENTATIONS = ['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right'];

export default function AttPromptHost() {
  const [request, setRequest] = useState(null); // { kind, language }
  const resolverRef = useRef(null);

  useEffect(() => {
    const unregister = setAttPromptPresenter((kind, options = {}) => new Promise((resolve) => {
      resolverRef.current = resolve;
      setRequest({ kind, language: options.language });
    }));
    return () => {
      unregister();
      if (resolverRef.current) {
        resolverRef.current(null);
        resolverRef.current = null;
      }
    };
  }, []);

  // Tells InterstitialManager not to open a full-screen ad on top of this.
  useEffect(() => {
    setOverlayOpen('att', !!request);
    return () => setOverlayOpen('att', false);
  }, [request]);

  const finish = (choice) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setRequest(null);
    if (resolve) resolve(choice);
  };

  if (!request) return null;

  const tx = TEXT[request.language] || TEXT.en;
  const isExplain = request.kind === 'explain';

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      supportedOrientations={ORIENTATIONS}
      onRequestClose={() => finish(isExplain ? 'continue' : 'later')}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title}>{isExplain ? tx.explainTitle : tx.reminderTitle}</Text>
            <Text style={styles.body}>{tx.support}</Text>
            <Text style={styles.body}>{isExplain ? tx.explainAsk : tx.reminderAsk}</Text>
            <Text style={styles.body}>{tx.safety}</Text>
            <Text style={styles.note}>{tx.optional}</Text>
          </ScrollView>
          {isExplain ? (
            <TouchableOpacity style={styles.primaryButton} onPress={() => finish('continue')}>
              <Text style={styles.primaryText}>{tx.continue}</Text>
            </TouchableOpacity>
          ) : (
            <View>
              <TouchableOpacity style={styles.primaryButton} onPress={() => finish('openSettings')}>
                <Text style={styles.primaryText}>{tx.openSettings}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryButton} onPress={() => finish('later')}>
                <Text style={styles.secondaryText}>{tx.later}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryButton} onPress={() => finish('never')}>
                <Text style={styles.tertiaryText}>{tx.never}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90%',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
  },
  content: {
    paddingBottom: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111',
    marginBottom: 12,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: '#333',
    marginBottom: 10,
  },
  note: {
    fontSize: 13,
    lineHeight: 19,
    color: '#666',
    marginBottom: 6,
  },
  primaryButton: {
    marginTop: 8,
    backgroundColor: '#1a73e8',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    marginTop: 6,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryText: {
    color: '#1a73e8',
    fontSize: 15,
  },
  tertiaryText: {
    color: '#888',
    fontSize: 14,
  },
});
