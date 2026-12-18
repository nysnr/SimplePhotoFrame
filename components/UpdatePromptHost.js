import React, { useEffect, useRef, useState } from 'react';
import { setOverlayOpen } from '../utils/overlayState';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { setUpdatePromptPresenter } from '../utils/updateCheck';

// Closable "new version available" screen. See utils/updateCheck.js for when
// it is shown. It resolves with the button tapped:
//   'update' (open the App Store page) | 'later' | 'skip'
// A photo frame is often left alone on a shelf, so the screen closes by itself
// after AUTO_CLOSE_MS (counted as 'later') instead of covering the photos.

export const AUTO_CLOSE_MS = 60_000;

const TEXT = {
  ja: {
    title: '新しいバージョンがあります',
    body: 'シンプル・フォトフレームの新しいバージョン（{{version}}）が App Store で公開されています。不具合の修正や新しい機能が含まれています。',
    note: 'アップデートしなくても、今のままお使いいただけます。',
    update: 'App Store を開く',
    later: 'あとで',
    skip: 'このバージョンはスキップ',
  },
  en: {
    title: 'A new version is available',
    body: 'A new version of SimplePhotoFrame ({{version}}) is on the App Store, with bug fixes and new features.',
    note: 'You can keep using the app as it is if you prefer not to update.',
    update: 'Open App Store',
    later: 'Later',
    skip: 'Skip this version',
  },
  zh: {
    title: '有新版本可用',
    body: '简单照片相框的新版本（{{version}}）已在 App Store 上线，包含问题修复和新功能。',
    note: '即使不更新，也可以继续照常使用。',
    update: '打开 App Store',
    later: '以后再说',
    skip: '跳过此版本',
  },
  es: {
    title: 'Hay una nueva versión',
    body: 'Hay una nueva versión de MarcoFotosSimple ({{version}}) en el App Store, con correcciones de errores y nuevas funciones.',
    note: 'Si prefieres no actualizar, puedes seguir usando la app como hasta ahora.',
    update: 'Abrir App Store',
    later: 'Más tarde',
    skip: 'Omitir esta versión',
  },
};

const ORIENTATIONS = ['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right'];

export default function UpdatePromptHost() {
  const [request, setRequest] = useState(null); // { language, storeVersion }
  const resolverRef = useRef(null);

  useEffect(() => {
    const unregister = setUpdatePromptPresenter((options = {}) => new Promise((resolve) => {
      resolverRef.current = resolve;
      setRequest({ language: options.language, storeVersion: options.storeVersion });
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
    setOverlayOpen('update', !!request);
    return () => setOverlayOpen('update', false);
  }, [request]);

  const finish = (choice) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setRequest(null);
    if (resolve) resolve(choice);
  };

  useEffect(() => {
    if (!request) return undefined;
    const timer = setTimeout(() => finish('later'), AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [request]);

  if (!request) return null;

  const tx = TEXT[request.language] || TEXT.en;
  const body = tx.body.replace('{{version}}', request.storeVersion || '');

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      supportedOrientations={ORIENTATIONS}
      onRequestClose={() => finish('later')}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title}>{tx.title}</Text>
            <Text style={styles.body}>{body}</Text>
            <Text style={styles.note}>{tx.note}</Text>
          </ScrollView>
          <TouchableOpacity style={styles.primaryButton} onPress={() => finish('update')}>
            <Text style={styles.primaryText}>{tx.update}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => finish('later')}>
            <Text style={styles.secondaryText}>{tx.later}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => finish('skip')}>
            <Text style={styles.tertiaryText}>{tx.skip}</Text>
          </TouchableOpacity>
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
