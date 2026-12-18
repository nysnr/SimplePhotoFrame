import React, { useState, useRef, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Image,
  FlatList,
  Modal,
  SafeAreaView,
  ActivityIndicator,
  Dimensions,
  Platform,
  Alert,
  StatusBar,
  ScrollView,
  RefreshControl,
  AppState,
  Linking
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as MediaLibrary from 'expo-media-library';
import * as ScreenOrientation from 'expo-screen-orientation';
import { LinearGradient } from 'expo-linear-gradient';
import { getLocales } from 'expo-localization';
import { AdBanner, InterstitialManager } from './components/ads';
import { setInterstitialScreenGuard } from './components/ads/InterstitialManager';
import { SevenSegmentText, SevenSegmentDate } from './components/SevenSegmentDisplay';
import {
  formatSegmentDate,
  measureSegmentText,
  measureSegmentDate,
  fitSegmentHeight,
  fitSegmentDateHeight,
} from './utils/sevenSegment';
import SlideshowPhoto, { TRANSITION_EFFECTS, DEFAULT_TRANSITION_EFFECT } from './components/SlideshowPhoto';
import CollageSlideshow from './components/CollageSlideshow';
import { isPremium, isDevPremium, loadPremium, setDevPremium, subscribePremium } from './utils/premium';
import { ENABLE_ADS } from './config/adsConfig';
import Constants from 'expo-constants';
import { runAttFlow } from './utils/attManager';
import { startUpdateChecks } from './utils/updateCheck';
import {
  initializeMobileAds,
  waitAtMost,
  ATT_WAIT_FOR_ADS_MS,
  getMobileAdsInitState,
  subscribeMobileAdsInit,
  openAdInspector,
  ADAPTER_STATE_READY,
} from './utils/mobileAdsInit';
import { loadDevTestAds, setDevTestAds } from './utils/devTestAds';
import useClockMovement, { getClockPlacement, getClockFontScale, getBarClockLayout, shouldStackBarLayout, formatClockTime } from './utils/useClockMovement';
import usePersistedState from './utils/usePersistedState';
import useNightBrightness from './utils/useNightBrightness';
import { activateKeepAwake, deactivateKeepAwake } from 'expo-keep-awake';

const { width, height } = Dimensions.get('window');
const DEV = typeof __DEV__ !== 'undefined' && __DEV__;
const devLog = (...args) => {
  if (DEV) console.log(...args);
};
const devWarn = (...args) => {
  if (DEV) console.warn(...args);
};

// 翻訳データ
const translations = {
  en: {
    Dark: 'Dark',
    White: 'White',
    Ocean: 'Ocean',
    Sunset: 'Sunset',
    Forest: 'Forest',
    Rose: 'Rose',
    Lavender: 'Lavender',
    Oak: 'Oak',
    PhotoFrame: 'SimplePhotoFrame',
    Settings: 'Settings',
    Gallery: 'Gallery',
    SelectPhoto: 'Select Photo',
    SavePhoto: 'Save Photo',
    Cancel: 'Cancel',
    Confirm: 'Confirm',
    Loading: 'Loading...',
    NoPhotos: 'No photos found',
    'app.close': 'Close',
    'app.title': 'SimplePhotoFrame',
    'app.settings': 'Settings',
    'app.selectPhotos': 'Selected: {{count}} photos',
    'settings.changeLanguage': 'Change Language',
    'loading.initializing': 'Initializing...',
    'loading.photos': 'Loading photos...',
    'button.retry': 'Retry',
    'button.openSettings': 'Open Settings',
    'button.understand': 'I understand',
    'button.startSlideshow': '🎬 Start Slideshow',
    'button.reselectPhotos': 'Choose Photos Again',
    'hint.swipeDown': 'Swipe down to see more',
    'loading.morePhotos': 'Loading more photos...',
    'settings.matteColor': 'Color',
    'settings.slideshowInterval': 'Slideshow Interval',
    'settings.transitionEffect': 'Transition effect',
    'settings.transition.none': 'None',
    'settings.transition.fade': 'Fade',
    'settings.transition.slide': 'Slide',
    'settings.transition.zoom': 'Zoom',
    'settings.language': 'Language',
    'settings.seconds': '{{count}}s',
    'settings.minutes': '{{count}}m',
    'settings.dark': 'Dark',
    'settings.white': 'White',
    'settings.ocean': 'Ocean',
    'settings.sunset': 'Sunset',
    'settings.forest': 'Forest',
    'settings.rose': 'Rose',
    'settings.lavender': 'Lavender',
    'settings.oak': 'Oak',
    'settings.clockAndDateDisplay': 'Clock & Date Display',
    'settings.moveClockPosition': 'Move clock position',
    'settings.moveClockPositionHint': 'Move the clock and date every hour. This may reduce image retention, but cannot prevent it completely.',
    'settings.nightBrightness': 'Automatic night dimming',
    'settings.nightBrightnessHint': 'Dims the screen during the hours you set (default 22:00-06:00) and brightens it during the day. Turning this off returns the screen to its original brightness.',
    'settings.nightBrightnessStart': 'Night starts',
    'settings.nightBrightnessEnd': 'Night ends',
    'settings.resetSettings': 'Reset settings',
    'settings.resetSettingsHint': 'Restores all settings on this screen to their defaults.',
    'settings.resetSettingsConfirm': 'Reset all settings on this screen to their defaults?',
    'settings.adHeartbeatInterval': 'Banner ad refresh interval (debug)',
    'settings.adHeartbeatHint': 'Shortening this interval requests a new banner ad more often. Useful for reducing "no ad available" gaps on iPad during long sessions. The default value is 10 minutes.',
    'settings.secondsShort': '{{count}}s',
    'settings.minutesShort': '{{count}}m',

    'label.clockOn': 'Clock On',
    'label.clockOff': 'Clock Off',
    'label.dateOn': 'Date On',
    'label.dateOff': 'Date Off',
    'settings.dateFormat': 'Date format',
    'label.on': 'On',
    'label.off': 'Off',
    'settings.clockDateSize': 'Clock & Date Size',
    'label.sizeSmall': 'Small',
    'label.sizeMedium': 'Medium',
    'label.sizeLarge': 'Large',
    'label.sizeExtraLarge': 'Extra Large',
    'settings.clockDisplayStyle': 'Display style',
    'label.styleBox': 'Box',
    'label.styleBar': 'Bar',
    'settings.slideshowLayout': 'Slideshow layout',
    'label.layoutSingle': 'One photo',
    'label.layoutCollage': 'Collage',
    'settings.slideshowLayoutHint': 'Two photos and the clock on one screen. The 3-second interval is not available.',
    'settings.clockDigitStyle': 'Number style',
    'label.digitStandard': 'Standard',
    'label.digitSegment': '7-segment',
    'settings.clockTextColor': 'Clock & date color',
    'label.colorAuto': 'Auto',
    'clockColor.red': 'Red',
    'clockColor.orange': 'Orange',
    'clockColor.yellow': 'Yellow',
    'clockColor.green': 'Green',
    'clockColor.cyan': 'Cyan',
    'clockColor.blue': 'Blue',
    'clockColor.purple': 'Purple',
    'clockColor.pink': 'Pink',
    'label.secondsOn': 'Seconds on',
    'label.secondsOff': 'Seconds off',

    'permission.title': '📷 Photo Access',
    'permission.message': 'To allow SimplePhotoFrame to access photos, enable photo permissions in your device settings.',
    'alert.languageChanged.title': 'Language Changed',
    'alert.languageChanged.message': 'Language set to {{language}}',
    'lang.en': 'English',
    'lang.ja': 'Japanese',
    'lang.zh': 'Chinese',
    'lang.es': 'Spanish',
    'alert.selectPhotos.title': 'Select Photos',
    'alert.selectPhotos.message': 'Select at least one photo before starting the slideshow.',
    'app.help': 'Help',
    'help.about': 'About',
    'help.usage': 'Usage Guide',
    'help.usageContent': '1. Select photos from the list.\n2. Tap "Start Slideshow" button.\n3. Customize settings like interval and clock display in the Settings menu.\n4. Enjoy your photos!\n\nTap the screen during slideshow to see controls.',
    'help.version': 'Version',
    'help.contact': 'Contact',
    'help.legal': 'Legal',
    'help.privacyPolicy': 'Privacy Policy',
    'help.termsOfService': 'Terms of Service',
    'help.back': 'Back',
    'help.viewOnline': 'View details online',
    'help.privacyPolicyContent': 'This app operates locally on your device to display your photos. Your photos are never uploaded to our servers.\n\nTo keep this app free, we use Google AdMob. AdMob may collect device identifiers (e.g., Advertising ID/IDFA), IP address, and app interaction/diagnostic data for ad delivery and measurement, and may share data with Google and its partners. You can limit ad personalization in your device settings.',
    'help.termsOfServiceContent': 'Thank you for using SimplePhotoFrame. This app is provided "as available" to help you enjoy your photos. While we strive for perfection, the developer cannot be held liable for any issues arising from its use. Please use responsibly.'
  },
  ja: {
    Dark: 'ダーク',
    White: 'ホワイト',
    Ocean: '海',
    Sunset: '夕焼け',
    Forest: '森',
    Rose: 'ローズ',
    Lavender: 'ラベンダー',
    Oak: 'オーク',
    PhotoFrame: 'SimplePhotoFrame',
    Settings: '設定',
    Gallery: 'ギャラリー',
    SelectPhoto: '写真を選択',
    SavePhoto: '写真を保存',
    Cancel: 'キャンセル',
    Confirm: '確認',
    Loading: '読み込み中...',
    NoPhotos: '写真が見つかりません',
    'app.close': '閉じる',
    'app.title': 'SimplePhotoFrame',
    'app.settings': '設定',
    'app.selectPhotos': '選択中: {{count}}枚',
    'settings.changeLanguage': '言語を変更',
    'loading.initializing': '初期化中...',
    'loading.photos': '写真を読み込み中...',
    'button.retry': '再試行',
    'button.openSettings': '設定に移動',
    'button.understand': '了解',
    'button.startSlideshow': '🎬 スライドショー開始',
    'button.reselectPhotos': '写真を選び直す',
    'hint.swipeDown': 'もっと見るには下にスワイプしてください',
    'loading.morePhotos': '追加の写真を読み込み中...',
    'settings.matteColor': 'カラー',
    'settings.slideshowInterval': 'スライドショー間隔',
    'settings.transitionEffect': '切り替え効果',
    'settings.transition.none': 'なし',
    'settings.transition.fade': 'フェード',
    'settings.transition.slide': 'スライド',
    'settings.transition.zoom': 'ズーム',
    'settings.language': '言語',
    'settings.seconds': '{{count}}秒',
    'settings.minutes': '{{count}}分',
    'settings.dark': 'ダーク',
    'settings.white': 'ホワイト',
    'settings.ocean': '海',
    'settings.sunset': '夕焼け',
    'settings.forest': '森',
    'settings.rose': 'ローズ',
    'settings.lavender': 'ラベンダー',
    'settings.oak': 'オーク',
    'settings.clockAndDateDisplay': '時計・日付表示',
    'settings.moveClockPosition': '時間表示位置を移動させる',
    'settings.moveClockPositionHint': '時計と日付を1時間ごとに移動します。焼け付きの軽減を目的とし、完全に防ぐものではありません。',
    'settings.nightBrightness': '夜間の明るさ自動調整',
    'settings.nightBrightnessHint': '設定した時間帯（初期値 22:00〜6:00）は画面を暗くし、それ以外は明るくします。オフにすると元の明るさに戻ります。',
    'settings.nightBrightnessStart': '夜間の開始時刻',
    'settings.nightBrightnessEnd': '夜間の終了時刻',
    'settings.resetSettings': '設定をリセット',
    'settings.resetSettingsHint': 'この画面の設定をすべて初期値に戻します。',
    'settings.resetSettingsConfirm': 'この画面の設定をすべて初期値に戻しますか？',
    'settings.adHeartbeatInterval': 'バナー広告の更新間隔（デバッグ用）',
    'settings.adHeartbeatHint': '間隔を短くすると、より高頻度で新しいバナー広告をリクエストします。iPad長時間利用時の「広告なし」時間帯を減らすのに役立ちます。初期値は10分です。',
    'settings.secondsShort': '{{count}}秒',
    'settings.minutesShort': '{{count}}分',

    'label.clockOn': '時計オン',
    'label.clockOff': '時計オフ',
    'label.dateOn': '日付オン',
    'label.dateOff': '日付オフ',
    'settings.dateFormat': '日付の形式',
    'label.on': 'オン',
    'label.off': 'オフ',
    'settings.clockDateSize': '時計・日付の文字サイズ',
    'label.sizeSmall': '小サイズ',
    'label.sizeMedium': '中サイズ',
    'label.sizeLarge': '大サイズ',
    'label.sizeExtraLarge': '特大サイズ',
    'settings.clockDisplayStyle': '表示スタイル',
    'label.styleBox': 'ボックス',
    'label.styleBar': 'バー',
    'settings.slideshowLayout': 'スライドショーの表示',
    'label.layoutSingle': '1枚',
    'label.layoutCollage': 'コラージュ',
    'settings.slideshowLayoutHint': '写真2枚と時計を1つの画面に並べます。3秒の間隔は選べません。',
    'settings.clockDigitStyle': '数字のスタイル',
    'label.digitStandard': '標準',
    'label.digitSegment': '7セグメント',
    'settings.clockTextColor': '時計・日付の文字色',
    'label.colorAuto': '自動',
    'clockColor.red': '赤',
    'clockColor.orange': 'オレンジ',
    'clockColor.yellow': '黄',
    'clockColor.green': '緑',
    'clockColor.cyan': 'シアン',
    'clockColor.blue': '青',
    'clockColor.purple': '紫',
    'clockColor.pink': 'ピンク',
    'label.secondsOn': '秒を表示',
    'label.secondsOff': '秒を表示しない',

    'permission.title': '📷 写真へのアクセス',
    'permission.message': 'SimplePhotoFrameアプリが写真にアクセスするには、端末の設定で写真へのアクセス権限を許可してください。',
    'alert.languageChanged.title': '言語変更',
    'alert.languageChanged.message': '言語を{{language}}に設定しました',
    'lang.en': '英語',
    'lang.ja': '日本語',
    'lang.zh': '中国語',
    'lang.es': 'スペイン語',
    'alert.selectPhotos.title': '写真を選択してください',
    'alert.selectPhotos.message': '最低1枚の写真を選択してからスライドショーを開始してください。',
    'app.help': 'ヘルプ',
    'help.about': 'アプリについて',
    'help.usage': '使い方ガイド',
    'help.usageContent': '1. 一覧から写真を選択します。\n2. 「スライドショー開始」ボタンをタップします。\n3. 設定メニューでスライドショーの間隔や時計表示などをカスタマイズできます。\n4. フォトフレームをお楽しみください！\n\nスライドショー中に画面をタップすると操作ボタンが表示されます。',
    'help.version': 'バージョン',
    'help.contact': 'お問い合わせ',
    'help.legal': '法的事項',
    'help.privacyPolicy': 'プライバシーポリシー',
    'help.termsOfService': '利用規約',
    'help.back': '戻る',
    'help.viewOnline': 'オンラインで詳細を見る',
    'help.privacyPolicyContent': '本アプリは、端末内で写真を表示するためにローカルで動作し、写真データを当社サーバーへアップロードしません。\n\nただし、無料提供のために Google AdMob を利用します。AdMob は、広告配信および効果測定のために、端末識別子（Advertising ID/IDFA 等）、IPアドレス、アプリ利用状況/診断情報等を取得し、Google および提携先と共有する場合があります。広告のパーソナライズは端末設定で制限できます。',
    'help.termsOfServiceContent': 'このアプリは現在の状態で提供され、動作の完全性を保証するものではありません。開発者は、このアプリの使用から生じるいかなる損害についても責任を負いません。お客様は、適用されるすべての法律に従い、責任を持ってアプリを使用することに同意するものとします。'
  },
  zh: {
    Dark: '深色',
    White: '白色',
    Ocean: '海洋',
    Sunset: '日落',
    Forest: '森林',
    Rose: '玫瑰',
    Lavender: '薰衣草',
    Oak: '橡木',
    PhotoFrame: 'SimplePhotoFrame',
    Settings: '设置',
    Gallery: '图库',
    SelectPhoto: '选择照片',
    SavePhoto: '保存照片',
    Cancel: '取消',
    Confirm: '确认',
    Loading: '加载中...',
    NoPhotos: '未找到照片',
    'app.close': '关闭',
    'app.title': 'SimplePhotoFrame',
    'app.settings': '设置',
    'app.selectPhotos': '已选择：{{count}} 张照片',
    'settings.changeLanguage': '更改语言',
    'loading.initializing': '初始化中...',
    'loading.photos': '正在加载照片...',
    'button.retry': '重试',
    'button.openSettings': '前往设置',
    'button.understand': '知道了',
    'button.startSlideshow': '🎬 开始幻灯片',
    'button.reselectPhotos': '重新选择照片',
    'hint.swipeDown': '向下滑动查看更多',
    'loading.morePhotos': '正在加载更多照片...',
    'settings.matteColor': '颜色',
    'settings.slideshowInterval': '幻灯片间隔',
    'settings.transitionEffect': '切换效果',
    'settings.transition.none': '无',
    'settings.transition.fade': '淡入淡出',
    'settings.transition.slide': '滑动',
    'settings.transition.zoom': '缩放',
    'settings.language': '语言',
    'settings.seconds': '{{count}}秒',
    'settings.minutes': '{{count}}分钟',
    'settings.dark': '深色',
    'settings.white': '白色',
    'settings.ocean': '海洋',
    'settings.sunset': '日落',
    'settings.forest': '森林',
    'settings.rose': '玫瑰',
    'settings.lavender': '薰衣草',
    'settings.oak': '橡木',
    'settings.clockAndDateDisplay': '时钟与日期显示',
    'settings.moveClockPosition': '移动时间显示位置',
    'settings.moveClockPositionHint': '每小时移动时钟和日期。这有助于减轻残影，但无法完全防止。',
    'settings.nightBrightness': '夜间亮度自动调整',
    'settings.nightBrightnessHint': '在设定的时间段（默认 22:00〜6:00）将屏幕调暗，其余时间调亮。关闭后将恢复原来的亮度。',
    'settings.nightBrightnessStart': '夜间开始时间',
    'settings.nightBrightnessEnd': '夜间结束时间',
    'settings.resetSettings': '重置设置',
    'settings.resetSettingsHint': '将本页面的所有设置恢复为默认值。',
    'settings.resetSettingsConfirm': '确定要将本页面的所有设置恢复为默认值吗？',
    'settings.adHeartbeatInterval': '横幅广告刷新间隔（调试）',
    'settings.adHeartbeatHint': '缩短间隔会更频繁地请求新的横幅广告。有助于减少 iPad 长时间使用时出现“暂时没有广告”的时段。默认值为 10 分钟。',
    'settings.secondsShort': '{{count}}秒',
    'settings.minutesShort': '{{count}}分钟',

    'label.clockOn': '时钟开启',
    'label.clockOff': '时钟关闭',
    'label.dateOn': '日期开启',
    'label.dateOff': '日期关闭',
    'settings.dateFormat': '日期格式',
    'label.on': '开启',
    'label.off': '关闭',
    'settings.clockDateSize': '时钟与日期字体大小',
    'label.sizeSmall': '小',
    'label.sizeMedium': '中',
    'label.sizeLarge': '大',
    'label.sizeExtraLarge': '特大',
    'settings.clockDisplayStyle': '显示样式',
    'label.styleBox': '方框',
    'label.styleBar': '条形',
    'settings.slideshowLayout': '幻灯片布局',
    'label.layoutSingle': '单张',
    'label.layoutCollage': '拼贴',
    'settings.slideshowLayoutHint': '在一个画面中并排显示两张照片和时钟。无法选择 3 秒间隔。',
    'settings.clockDigitStyle': '数字样式',
    'label.digitStandard': '标准',
    'label.digitSegment': '七段数码',
    'settings.clockTextColor': '时钟和日期颜色',
    'label.colorAuto': '自动',
    'clockColor.red': '红色',
    'clockColor.orange': '橙色',
    'clockColor.yellow': '黄色',
    'clockColor.green': '绿色',
    'clockColor.cyan': '青色',
    'clockColor.blue': '蓝色',
    'clockColor.purple': '紫色',
    'clockColor.pink': '粉色',
    'label.secondsOn': '显示秒',
    'label.secondsOff': '不显示秒',

    'permission.title': '📷 照片访问',
    'permission.message': '要允许 SimplePhotoFrame 访问照片，请在设备设置中启用照片权限。',
    'alert.languageChanged.title': '语言更改',
    'alert.languageChanged.message': '语言已设置为 {{language}}',
    'lang.en': '英语',
    'lang.ja': '日语',
    'lang.zh': '中文',
    'lang.es': '西班牙语',
    'alert.selectPhotos.title': '请选择照片',
    'alert.selectPhotos.message': '开始幻灯片之前请至少选择一张照片。',
    'app.help': '帮助',
    'help.about': '关于应用',
    'help.usage': '使用指南',
    'help.usageContent': '1. 从列表中选择照片。\n2. 点击“开始幻灯片”按钮。\n3. 在设置菜单中自定义幻灯片间隔和时钟显示。\n4. 尽情享受您的数码相框！\n\n幻灯片播放时点击屏幕可显示控制按钮。',
    'help.version': '版本',
    'help.contact': '联系方式',
    'help.legal': '法律',
    'help.privacyPolicy': '隐私政策',
    'help.termsOfService': '服务条款',
    'help.back': '返回',
    'help.viewOnline': '在线查看详情',
    'help.privacyPolicyContent': '本应用在您的设备本地运行以显示照片，您的照片不会上传到我们的服务器。\n\n为了免费提供服务，我们使用 Google AdMob。AdMob 可能会收集设备标识符（如 Advertising ID/IDFA）、IP 地址以及应用交互/诊断数据用于广告投放与效果衡量，并可能与 Google 及其合作伙伴共享。您可在设备设置中限制广告个性化。',
    'help.termsOfServiceContent': '感谢您使用 SimplePhotoFrame。本应用程序按“现状”提供，以帮助您欣赏照片。虽然我们力求完美，但开发者不对因使用本应用程序而产生的任何问题负责。请负责任地使用。'
  },
  es: {
    Dark: 'Oscuro',
    White: 'Blanco',
    Ocean: 'Océano',
    Sunset: 'Atardecer',
    Forest: 'Bosque',
    Rose: 'Rosa',
    Lavender: 'Lavanda',
    Oak: 'Roble',
    PhotoFrame: 'SimplePhotoFrame',
    Settings: 'Ajustes',
    Gallery: 'Galería',
    SelectPhoto: 'Seleccionar foto',
    SavePhoto: 'Guardar foto',
    Cancel: 'Cancelar',
    Confirm: 'Confirmar',
    Loading: 'Cargando...',
    NoPhotos: 'No se encontraron fotos',
    'app.close': 'Cerrar',
    'app.title': 'SimplePhotoFrame',
    'app.settings': 'Ajustes',
    'app.selectPhotos': 'Seleccionadas: {{count}} fotos',
    'settings.changeLanguage': 'Cambiar idioma',
    'loading.initializing': 'Inicializando...',
    'loading.photos': 'Cargando fotos...',
    'button.retry': 'Reintentar',
    'button.openSettings': 'Ir a Configuración',
    'button.understand': 'Entendido',
    'button.startSlideshow': '🎬 Iniciar presentación',
    'button.reselectPhotos': 'Volver a elegir fotos',
    'hint.swipeDown': 'Desliza hacia abajo para ver más',
    'loading.morePhotos': 'Cargando más fotos...',
    'settings.matteColor': 'Color',
    'settings.slideshowInterval': 'Intervalo de presentación',
    'settings.transitionEffect': 'Efecto de transición',
    'settings.transition.none': 'Ninguno',
    'settings.transition.fade': 'Fundido',
    'settings.transition.slide': 'Deslizar',
    'settings.transition.zoom': 'Zoom',
    'settings.language': 'Idioma',
    'settings.seconds': '{{count}} s',
    'settings.minutes': '{{count}} min',
    'settings.dark': 'Oscuro',
    'settings.white': 'Blanco',
    'settings.ocean': 'Océano',
    'settings.sunset': 'Atardecer',
    'settings.forest': 'Bosque',
    'settings.rose': 'Rosa',
    'settings.lavender': 'Lavanda',
    'settings.oak': 'Roble',
    'settings.clockAndDateDisplay': 'Mostrar reloj y fecha',
    'settings.moveClockPosition': 'Mover la posición del reloj',
    'settings.moveClockPositionHint': 'Mueve el reloj y la fecha cada hora. Puede reducir la retención de imagen, pero no evitarla por completo.',
    'settings.nightBrightness': 'Atenuación nocturna automática',
    'settings.nightBrightnessHint': 'Atenúa la pantalla durante el horario configurado (predeterminado 22:00-06:00) y la aclara durante el día. Al desactivarlo, la pantalla vuelve a su brillo original.',
    'settings.nightBrightnessStart': 'Inicio de la noche',
    'settings.nightBrightnessEnd': 'Fin de la noche',
    'settings.resetSettings': 'Restablecer ajustes',
    'settings.resetSettingsHint': 'Restaura todos los ajustes de esta pantalla a sus valores predeterminados.',
    'settings.resetSettingsConfirm': '¿Restablecer todos los ajustes de esta pantalla a sus valores predeterminados?',
    'settings.adHeartbeatInterval': 'Intervalo de actualización del banner (depuración)',
    'settings.adHeartbeatHint': 'Reducir el intervalo solicita un nuevo banner con más frecuencia. Ayuda a reducir los periodos sin anuncios en iPad durante sesiones largas. El valor predeterminado es 10 minutos.',
    'settings.secondsShort': '{{count}} s',
    'settings.minutesShort': '{{count}} min',

    'label.clockOn': 'Reloj activado',
    'label.clockOff': 'Reloj desactivado',
    'label.dateOn': 'Fecha activada',
    'label.dateOff': 'Fecha desactivada',
    'settings.dateFormat': 'Formato de fecha',
    'label.on': 'Activado',
    'label.off': 'Desactivado',
    'settings.clockDateSize': 'Tamaño de reloj y fecha',
    'label.sizeSmall': 'Pequeño',
    'label.sizeMedium': 'Mediano',
    'label.sizeLarge': 'Grande',
    'label.sizeExtraLarge': 'Extragrande',
    'settings.clockDisplayStyle': 'Estilo de visualización',
    'label.styleBox': 'Caja',
    'label.styleBar': 'Barra',
    'settings.slideshowLayout': 'Diseño de la presentación',
    'label.layoutSingle': 'Una foto',
    'label.layoutCollage': 'Collage',
    'settings.slideshowLayoutHint': 'Dos fotos y el reloj en una sola pantalla. El intervalo de 3 segundos no está disponible.',
    'settings.clockDigitStyle': 'Estilo de números',
    'label.digitStandard': 'Estándar',
    'label.digitSegment': '7 segmentos',
    'settings.clockTextColor': 'Color del reloj y la fecha',
    'label.colorAuto': 'Auto',
    'clockColor.red': 'Rojo',
    'clockColor.orange': 'Naranja',
    'clockColor.yellow': 'Amarillo',
    'clockColor.green': 'Verde',
    'clockColor.cyan': 'Cian',
    'clockColor.blue': 'Azul',
    'clockColor.purple': 'Morado',
    'clockColor.pink': 'Rosa',
    'label.secondsOn': 'Segundos activados',
    'label.secondsOff': 'Segundos desactivados',

    'permission.title': '📷 Acceso a fotos',
    'permission.message': 'Para permitir que SimplePhotoFrame acceda a las fotos, habilita los permisos de fotos en la configuración del dispositivo.',
    'alert.languageChanged.title': 'Idioma cambiado',
    'alert.languageChanged.message': 'Idioma establecido a {{language}}',
    'lang.en': 'Inglés',
    'lang.ja': 'Japonés',
    'lang.zh': 'Chino',
    'lang.es': 'Español',
    'alert.selectPhotos.title': 'Selecciona fotos',
    'alert.selectPhotos.message': 'Selecciona al menos una foto antes de iniciar la presentación.',
    'app.help': 'Ayuda',
    'help.about': 'Acerca de',
    'help.usage': 'Guía de uso',
    'help.usageContent': '1. Selecciona fotos de la lista.\n2. Toca el botón "Iniciar presentación".\n3. Personaliza el intervalo y el reloj en el menú de Ajustes.\n4. ¡Disfruta de tu marco de fotos!\n\nToca la pantalla durante la presentación para ver los controles.',
    'help.version': 'Versión',
    'help.contact': 'Contacto',
    'help.legal': 'Legal',
    'help.privacyPolicy': 'Política de Privacidad',
    'help.termsOfService': 'Términos de Uso',
    'help.back': 'Volver',
    'help.viewOnline': 'Ver detalles en línea',
    'help.privacyPolicyContent': 'Esta aplicación funciona localmente en su dispositivo para mostrar sus fotos. Sus fotos nunca se suben a nuestros servidores.\n\nPara mantener la app gratuita, utilizamos Google AdMob. AdMob puede recopilar identificadores del dispositivo (p. ej., Advertising ID/IDFA), la dirección IP y datos de interacción/diagnóstico para la entrega y medición de anuncios, y puede compartir datos con Google y sus socios. Puede limitar la personalización de anuncios en los ajustes del dispositivo.',
    'help.termsOfServiceContent': 'Gracias por usar SimplePhotoFrame. Esta aplicación se proporciona "tal como está" para ayudarle a disfrutar de sus fotos. Aunque nos esforzamos por la perfección, el desarrollador no se hace responsable de ningún problema derivado de su uso. Por favor, utilícela responsablemente.'
  }
};

// マットカラーの定義
const matteColors = {
  dark: '#000000',
  white: '#FFFFFF',
  ocean: '#006994',
  sunset: '#FF6B35',
  forest: '#2D5016',
  rose: '#8B4B6B',
  lavender: '#967BB6',
  oak: '#8B4513'
};

// マットカラーのグラデーション定義
const matteGradients = {
  dark: ['#000000', '#333333'],
  white: ['#FFFFFF', '#E0E0E0'],
  // トップはより深く、ボトムはやや深めのカラーに調整
  ocean: ['#003a57', '#3d9ec0'],
  sunset: ['#CC4E1D', '#E07F52'],
  forest: ['#1E3A0F', '#6FBF5E'],
  rose: ['#6A3952', '#B77395'],
  lavender: ['#70589A', '#A793D4'],
  oak: ['#5E2F0D', '#B8875A']
};

const getPreviewPhotos = () => ([
  {
    id: 'preview-1',
    uri: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80',
    width: 1200,
    height: 800,
    filename: 'preview-landscape-1.jpg'
  },
  {
    id: 'preview-2',
    uri: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=900&q=80',
    width: 900,
    height: 1200,
    filename: 'preview-portrait-1.jpg'
  },
  {
    id: 'preview-3',
    uri: 'https://images.unsplash.com/photo-1493246507139-91e8fad9978e?auto=format&fit=crop&w=1200&q=80',
    width: 1200,
    height: 800,
    filename: 'preview-landscape-2.jpg'
  },
  {
    id: 'preview-4',
    uri: 'https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=900&q=80',
    width: 900,
    height: 1200,
    filename: 'preview-portrait-2.jpg'
  },
]);

// 背景マットの明暗判定に使う相対輝度（WCAG 2.x）。グラデーション下端は最も
// 明るいため、そこを基準にすると白文字が読みにくいマットを確実に検出できる。
const hexToLuminance = (hex) => {
  const normalized = String(hex).replace('#', '');
  const full = normalized.length === 3
    ? normalized.split('').map((c) => c + c).join('')
    : normalized;
  const channel = (start) => {
    const value = parseInt(full.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
};

// この輝度を超えるマットは明るい背景として扱い、濃色テキスト＋明るいプレートに切り替える。
const LIGHT_MATTE_LUMINANCE_THRESHOLD = 0.15;

// Clock/date text colours. 'auto' keeps the original behaviour (white on the
// box overlay, dark or white on the bar depending on the matte).
const CLOCK_TEXT_COLORS = {
  auto: null,
  // Vivid, LED-like colours that stay easy to read on photos and mattes.
  // White/black are covered by 'auto'.
  red: '#FF3B30',
  orange: '#FF9500',
  yellow: '#FFE600',
  green: '#39FF14',
  cyan: '#00E5FF',
  blue: '#2F7BFF',
  purple: '#B44CFF',
  pink: '#FF2D95',
};

const getTheme = (matteColor) => {
  const gradient = matteGradients[matteColor] || matteGradients.dark;
  const isLight = hexToLuminance(gradient[gradient.length - 1]) > LIGHT_MATTE_LUMINANCE_THRESHOLD;

  return {
    isLight,
    textPrimary: isLight ? '#0F172A' : '#FFFFFF',
    textSecondary: isLight ? 'rgba(15,23,42,0.80)' : 'rgba(255,255,255,0.78)',
    textMuted: isLight ? 'rgba(15,23,42,0.62)' : 'rgba(255,255,255,0.60)',
    // 明るいマットではカードを不透明に近い白にして、濃色文字のコントラストを確保する。
    surface: isLight ? 'rgba(255,255,255,0.90)' : 'rgba(255,255,255,0.08)',
    surfaceStrong: isLight ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.14)',
    surfaceSoft: isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.05)',
    border: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)',
    accent: isLight ? '#2563EB' : '#7C9CFF',
    accentStrong: isLight ? '#1D4ED8' : '#5B7CFA',
    accentSoft: isLight ? 'rgba(37,99,235,0.16)' : 'rgba(124,156,255,0.20)',
    iconButtonBg: isLight ? 'rgba(255,255,255,0.90)' : 'rgba(255,255,255,0.10)',
    iconButtonBorder: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.10)',
    cardShadow: '#000000',
    photoLabelBg: isLight ? 'rgba(255,255,255,0.92)' : 'rgba(4,10,20,0.62)',
    closeButtonBg: isLight ? 'rgba(255,255,255,0.94)' : 'rgba(0,0,0,0.54)',
    closeButtonText: isLight ? '#0F172A' : '#FFFFFF',
    overlayStrong: isLight ? 'rgba(15,23,42,0.10)' : 'rgba(0,0,0,0.34)',
    disabled: isLight ? 'rgba(148,163,184,0.85)' : 'rgba(107,114,128,0.92)',
  };
};

export default function App() {
  // デバイスの言語設定に基づいて初期言語を決定する関数
  const getInitialLanguage = () => {
    try {
      const locales = getLocales();
      if (locales && locales.length > 0) {
        const languageCode = locales[0].languageCode;
        // サポートしている言語コードの場合、その言語を返す
        if (['ja', 'es', 'zh'].includes(languageCode)) {
          return languageCode;
        }
      }
    } catch (e) {
      devWarn('Failed to get device locale', e);
    }
    // デフォルトまたはサポート外の場合は英語
    return 'en';
  };

  const [currentLanguage, setCurrentLanguage, , resetCurrentLanguage] = usePersistedState(
    'simplephotoframe.language',
    getInitialLanguage(),
    (value) => ['en', 'ja', 'zh', 'es'].includes(value)
  );
  // Read by the update prompt, which can open long after start-up.
  const currentLanguageRef = useRef(currentLanguage);
  currentLanguageRef.current = currentLanguage;
  const [photos, setPhotos] = useState([]);
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasPermission, setHasPermission] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsAdMountToken, setSettingsAdMountToken] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [helpAdMountToken, setHelpAdMountToken] = useState(0);
  // Developer test-ads switch for the developer's own devices: tap the version
  // line in Help 7 times (within ~4 s) to toggle. See utils/devTestAds.js.
  const [devTestAdsOn, setDevTestAdsOn] = useState(false);
  const versionTapRef = useRef({ count: 0, first: 0 });
  // Developer panel (ads SDK status + Ad Inspector). Shown for the rest of the
  // session after the 7-tap gesture, so it stays visible while the test-ads
  // switch is turned back OFF (Ad Inspector needs real ad units).
  const [devPanelVisible, setDevPanelVisible] = useState(false);
  const [adsInitState, setAdsInitState] = useState(() => getMobileAdsInitState());
  const [adInspectorError, setAdInspectorError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    loadDevTestAds().then((on) => { if (!cancelled) setDevTestAdsOn(!!on); });
    const unsubscribe = subscribeMobileAdsInit((next) => {
      if (!cancelled) setAdsInitState(next);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);
  // Paid version (collage + no ads). Until RevenueCat is wired up, only the
  // developer switch below unlocks it. See utils/premium.js.
  const [premiumOn, setPremiumOn] = useState(() => isPremium());
  const [devPremiumOn, setDevPremiumOn] = useState(() => isDevPremium());
  useEffect(() => {
    let alive = true;
    loadPremium().then((on) => {
      if (!alive) return;
      setPremiumOn(!!on);
      setDevPremiumOn(isDevPremium());
    });
    const unsubscribe = subscribePremium((on) => {
      if (!alive) return;
      setPremiumOn(!!on);
      setDevPremiumOn(isDevPremium());
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  const handleOpenAdInspector = () => {
    setAdInspectorError(null);
    openAdInspector().catch((e) => {
      setAdInspectorError(String(e?.message || e));
    });
  };
  const handleVersionTap = () => {
    const now = Date.now();
    const tap = versionTapRef.current;
    if (now - tap.first > 4000) {
      tap.first = now;
      tap.count = 0;
    }
    tap.count += 1;
    if (tap.count >= 7) {
      tap.count = 0;
      tap.first = 0;
      setDevPanelVisible(true);
      setDevTestAds(!devTestAdsOn).then((on) => setDevTestAdsOn(!!on));
    }
  };
  const [showSlideshow, setShowSlideshow] = useState(false);
  const [slideshowAdMountToken, setSlideshowAdMountToken] = useState(0);
  const [galleryAdMountToken, setGalleryAdMountToken] = useState(() => Date.now());
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  // Collage: +1 for the next screen, -1 for the previous one.
  const [collageStep, setCollageStep] = useState(0);
  const [matteColor, setMatteColor, , resetMatteColor] = usePersistedState(
    'simplephotoframe.matteColor',
    'dark',
    (value) => Object.prototype.hasOwnProperty.call(matteColors, value)
  );
  const [slideshowInterval, setSlideshowInterval, , resetSlideshowInterval] = usePersistedState(
    'simplephotoframe.slideshowInterval',
    1800000,
    (value) => [3000, 180000, 1800000, 10800000].includes(value)
  );
  // Slideshow layout: one photo ('single') or the paid collage ('collage').
  const [slideshowLayout, setSlideshowLayout, , resetSlideshowLayout] = usePersistedState(
    'simplephotoframe.slideshowLayout',
    'single',
    (value) => value === 'single' || value === 'collage'
  );
  const [transitionEffect, setTransitionEffect, , resetTransitionEffect] = usePersistedState(
    'simplephotoframe.transitionEffect',
    DEFAULT_TRANSITION_EFFECT,
    (value) => TRANSITION_EFFECTS.includes(value)
  );
  // 1 = forward (next / auto), -1 = back (previous). Used by the slide effect.
  const slideDirectionRef = useRef(1);
  const [refreshing, setRefreshing] = useState(false);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [endCursor, setEndCursor] = useState(null);

  const [screenOrientation, setScreenOrientation] = useState('portrait');
  const [showStartupSplash, setShowStartupSplash] = useState(true);
  const [photoGridWidth, setPhotoGridWidth] = useState(width);

  const [showClock, setShowClock, , resetShowClock] = usePersistedState(
    'simplephotoframe.showClock',
    true,
    (value) => typeof value === 'boolean'
  );
  const [showDate, setShowDate, , resetShowDate] = usePersistedState(
    'simplephotoframe.showDate',
    true,
    (value) => typeof value === 'boolean'
  );
  // 'full' = year, month, day + weekday / 'monthDay' = month, day + weekday
  const [dateFormat, setDateFormat, , resetDateFormat] = usePersistedState(
    'simplephotoframe.dateFormat',
    'full',
    (value) => value === 'full' || value === 'monthDay'
  );
  const [clockDisplayStyle, setClockDisplayStyle, , resetClockDisplayStyle] = usePersistedState(
    'simplephotoframe.clockDisplayStyle',
    'box',
    (value) => value === 'box' || value === 'bar'
  );
  // 'standard' = normal font / 'segment' = 7-segment digital look (date in English)
  const [clockDigitStyle, setClockDigitStyle, , resetClockDigitStyle] = usePersistedState(
    'simplephotoframe.clockDigitStyle',
    'standard',
    (value) => value === 'standard' || value === 'segment'
  );
  const isSegmentDigits = clockDigitStyle === 'segment';
  // Collage is on only for the paid version.
  const isCollage = slideshowLayout === 'collage' && premiumOn;
  // The collage never uses the 3-second interval (the clock would move every
  // 3 s): it is greyed out, and a 3 s setting becomes 3 min.
  useEffect(() => {
    if (isCollage && slideshowInterval === 3000) setSlideshowInterval(180000);
  }, [isCollage, slideshowInterval]); // eslint-disable-line react-hooks/exhaustive-deps
  const [clockTextColor, setClockTextColor, , resetClockTextColor] = usePersistedState(
    'simplephotoframe.clockTextColor',
    'auto',
    (value) => Object.prototype.hasOwnProperty.call(CLOCK_TEXT_COLORS, value)
  );
  const customClockColor = CLOCK_TEXT_COLORS[clockTextColor] || null;
  const [showSeconds, setShowSeconds, , resetShowSeconds] = usePersistedState(
    'simplephotoframe.showSeconds',
    true,
    (value) => typeof value === 'boolean'
  );
  const [now, setNow] = useState(new Date());
  const clockMovement = useClockMovement(showSlideshow, now.getTime());
  const nightBrightness = useNightBrightness();
  const [clockAreaHeight, setClockAreaHeight] = useState(0);
  const [slideshowPhotoAreaHeight, setSlideshowPhotoAreaHeight] = useState(0);
  const [showCloseButton, setShowCloseButton] = useState(true);
  // The adaptive banner reports its real height after it loads.  Keep this
  // separately so the slideshow content never occupies the banner's space.
  const [slideshowAdHeight, setSlideshowAdHeight] = useState(ENABLE_ADS ? 50 : 0);
  // 時計・日付サイズ（small | medium | large）。現在の組み合わせを「medium」とする
  const [clockDateSize, setClockDateSize, , resetClockDateSize] = usePersistedState(
    'simplephotoframe.clockDateSize',
    'medium',
    (value) => ['small', 'medium', 'large', 'extraLarge'].includes(value)
  );
  
  // ヘルプ画面の表示セクション状態 ('main' | 'privacy' | 'terms')
  const [helpSection, setHelpSection] = useState('main');

  const slideshowTimer = useRef(null);
  const slideshowStartTimeout = useRef(null);
  const closeButtonTimer = useRef(null);

  // Interstitial guard: the full-screen ad must NEVER appear during a slideshow.
  // slideshowActiveRef flips synchronously in startSlideshow / stopSlideshow,
  // so it is right even before React re-renders. The guard is asked by
  // InterstitialManager immediately before show().
  const slideshowActiveRef = useRef(false);
  const interstitialTimerRef = useRef(null);
  const screenStateRef = useRef({ showSlideshow: false, showSettings: false, showHelp: false });
  screenStateRef.current = { showSlideshow, showSettings, showHelp };
  useEffect(() => setInterstitialScreenGuard(() => {
    const s = screenStateRef.current;
    return !slideshowActiveRef.current
      && !slideshowStartTimeout.current
      && !slideshowTimer.current
      && !s.showSlideshow
      && !s.showSettings
      && !s.showHelp;
  }), []);
  const cancelPendingInterstitial = () => {
    if (interstitialTimerRef.current) {
      clearTimeout(interstitialTimerRef.current);
      interstitialTimerRef.current = null;
    }
  };
  // Called only from the user's own taps (closing Settings / Help, stopping the
  // slideshow). Waits for the closing screen to go away first.
  const scheduleInterstitial = (reason) => {
    cancelPendingInterstitial();
    interstitialTimerRef.current = setTimeout(() => {
      interstitialTimerRef.current = null;
      InterstitialManager.showIfReady({ reason }).catch((e) => {
        devWarn(`[Interstitial] ${reason} show failed`, e);
      });
    }, 350);
  };
  useEffect(() => cancelPendingInterstitial, []);

  // 時計・日付のフォーマット関数
  const formatTime = () => formatClockTime(now, { showSeconds });

  const formatDate = (format = dateFormat) => {
    const d = now;
    const localeMap = { en: 'en-US', ja: 'ja-JP', zh: 'zh-CN', es: 'es-ES' };
    const locale = localeMap[currentLanguage] || 'en-US';
    const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(d);
    const dateOptions = format === 'monthDay'
      ? { month: '2-digit', day: '2-digit' }
      : { year: 'numeric', month: '2-digit', day: '2-digit' };
    const dateStr = new Intl.DateTimeFormat(locale, dateOptions).format(d);
    return `${dateStr} (${weekday})`;
  };

  // 画面遷移時の回転解除関数（シンプル版）
  const unlockOrientationOnTransition = () => {
    // OSの自動回転に任せるため何もしない
  };

  // 動的スタイルを生成
  const theme = getTheme(matteColor);
  const styles = getStyles(screenOrientation, clockDateSize, theme);
  const isLandscape = screenOrientation === 'landscape';
  const gridHorizontalPadding = screenOrientation === 'landscape' ? 20 : 10;
  const gridItemMargin = 4;
  const usablePhotoGridWidth = Math.max(
    photoGridWidth - gridHorizontalPadding * 2,
    screenOrientation === 'landscape' ? 480 : 320
  );
  const preferredPhotoCellWidth = screenOrientation === 'landscape' ? 150 : 120;
  const photoColumns = Math.max(
    3,
    Math.floor(usablePhotoGridWidth / preferredPhotoCellWidth)
  );
  const photoItemSize = Math.floor(
    usablePhotoGridWidth / photoColumns
  ) - gridItemMargin
  ;
  const normalizedPhotoItemSize = Math.max(
    screenOrientation === 'landscape' ? 96 : 90,
    photoItemSize
  );

  // 翻訳関数
  const t = (key, params) => {
    let text = translations[currentLanguage][key] || key;
    if (params) {
      Object.keys(params).forEach(param => {
        text = text.replace(`{{${param}}}`, params[param]);
      });
    }
    return text;
  };

  // 画面の向きを監視（シンプル版）
  useEffect(() => {
    const updateOrientation = () => {
      const { width, height } = Dimensions.get('window');
      setScreenOrientation(width > height ? 'landscape' : 'portrait');
    };
    updateOrientation();
    const sub = Dimensions.addEventListener('change', ({ window }) => {
      setScreenOrientation(window.width > window.height ? 'landscape' : 'portrait');
    });
    return () => {
      if (typeof sub?.remove === 'function') {
        sub.remove();
      }
    };
  }, []);

  // スライドショー画面での回転強制を撤去（シンプル化）
  useEffect(() => {
    // 何もしない：OSの回転に任せる
  }, [showSlideshow]);

  // スライドショー中は自動スリープを防止（24時間運用対応）
  useEffect(() => {
    if (showSlideshow) {
      try { activateKeepAwake(); } catch (e) { devWarn('[keepAwake] activate failed', e); }
    } else {
      try { deactivateKeepAwake(); } catch (e) { devWarn('[keepAwake] deactivate failed', e); }
    }
    return () => {
      try { deactivateKeepAwake(); } catch (e) {}
    };
  }, [showSlideshow]);

  useEffect(() => {
    let cancelled = false;
    const splashTimer = setTimeout(() => {
      if (cancelled) return;
      setShowStartupSplash(false);
    }, 2000);

    return () => {
      cancelled = true;
      clearTimeout(splashTimer);
    };
  }, []);

  useEffect(() => {
    if (showStartupSplash) return;
    let disposed = false;
    let stopUpdateChecks = () => {};
    (async () => {
      await new Promise((r) => setTimeout(r, 800));
      if (disposed) return;
      // Ads disabled: skip ATT prompt and AdMob SDK initialization entirely so
      // the app sends no requests to Google at all.
      if (ENABLE_ADS) {
        const attFlow = runAttFlow({ language: currentLanguage }).catch((e) => {
          devWarn('[ATT] flow failed', e);
        });
        // Normally the ATT answer comes first, so the first ad request can use
        // it. But the ATT screens wait for a tap, and nobody may be there:
        // initialise ads after ATT_WAIT_FOR_ADS_MS at the latest.
        await waitAtMost(attFlow, ATT_WAIT_FOR_ADS_MS);
        if (disposed) return;
        try {
          await initializeMobileAds();
        } catch (e) {
          devWarn('[Ads] initialize failed', e);
        }
        if (disposed) return;
        // The update prompt below must not open on top of the ATT screens.
        await attFlow;
        if (disposed) return;
      }
      try {
        await InterstitialManager.preload();
      } catch (e) {
        devWarn('[Interstitial] preload failed', e);
      }
      if (disposed) return;
      // After the ATT screens, so the two prompts never overlap.
      stopUpdateChecks = startUpdateChecks({ getLanguage: () => currentLanguageRef.current });
    })();
    return () => {
      disposed = true;
      stopUpdateChecks();
    };
  }, [showStartupSplash]);

  // 設定画面での回転強制を撤去（シンプル化）
  useEffect(() => {
    // 何もしない：OSの回転に任せる
  }, [showSettings]);

  // ヘルプ画面が表示されたときにセクションをリセット
  useEffect(() => {
    if (showHelp) {
      setHelpSection('main');
    }
  }, [showHelp]);

  // 権限の確認と写真の読み込み
  useEffect(() => {
    (async () => {
      if (Platform.OS === 'web') {
        setHasPermission(true);
        setHasNextPage(false);
        setEndCursor(null);
        setPhotos(getPreviewPhotos());
        return;
      }
      const { status } = await MediaLibrary.requestPermissionsAsync();
      setHasPermission(status === 'granted');
      if (status === 'granted') {
        await loadPhotos();
      }
    })().catch((error) => {
      console.error('Permission request failed:', error);
      setHasPermission(false);
    });
  }, []);

  // 写真の読み込み
  const loadPhotos = async (loadMore = false, forceReload = false) => {
    if (!forceReload && (loading || (!hasNextPage && loadMore))) return;

    if (Platform.OS === 'web') {
      setHasPermission(true);
      setHasNextPage(false);
      setEndCursor(null);
      setPhotos(getPreviewPhotos());
      setLoading(false);
      setRefreshing(false);
      return;
    }
    
    setLoading(true);
    try {
      const options = {
        first: 20,
        mediaType: 'photo',
        sortBy: 'creationTime',
      };

      if (!loadMore) {
        setEndCursor(null);
        setHasNextPage(true);
      }

      if (loadMore && endCursor) {
        options.after = endCursor;
      }
      
      const result = await MediaLibrary.getAssetsAsync(options);
      devLog('Loaded photos:', result.assets.length);
      
      // 画像の詳細情報を取得
      const photosWithInfo = await Promise.all(
        result.assets.map(async (asset) => {
          try {
            const assetInfo = await MediaLibrary.getAssetInfoAsync(asset);
            return {
              ...asset,
              uri: assetInfo.localUri || assetInfo.uri || asset.uri,
              width: assetInfo.width,
              height: assetInfo.height
            };
          } catch (error) {
            devWarn('Failed to get asset info for:', asset.id, error);
            return asset;
          }
        })
      );
      
      if (loadMore) {
        setPhotos(prev => [...prev, ...photosWithInfo]);
      } else {
        setPhotos(photosWithInfo);
      }
      
      setHasNextPage(result.hasNextPage);
      setEndCursor(result.endCursor);
    } catch (error) {
      console.error('Error loading photos:', error);
      // エラーが発生してもアプリを停止させない
      setHasNextPage(false);
      
      // デモ用のサンプル画像を追加（Expo Goでテスト用）
      if (DEV && photos.length === 0) {
        const samplePhotos = [
          {
            id: 'sample1',
            uri: 'https://picsum.photos/300/300?random=1',
            width: 300,
            height: 300,
            filename: 'sample1.jpg'
          },
          {
            id: 'sample2', 
            uri: 'https://picsum.photos/300/300?random=2',
            width: 300,
            height: 300,
            filename: 'sample2.jpg'
          },
          {
            id: 'sample3',
            uri: 'https://picsum.photos/300/300?random=3',
            width: 300,
            height: 300,
            filename: 'sample3.jpg'
          }
        ];
        setPhotos(samplePhotos);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // 写真の選択/選択解除
  const togglePhotoSelection = (photo) => {
    setSelectedPhotos(prev => {
      const isSelected = prev.some(p => p.id === photo.id);
      if (isSelected) {
        return prev.filter(p => p.id !== photo.id);
      } else {
        return [...prev, photo];
      }
    });

  };

  const reselectPhotos = async () => {
    try {
      if (Platform.OS === 'web') {
        setSelectedPhotos([]);
        setCurrentSlideIndex(0);
        setRefreshing(true);
        await loadPhotos(false, true);
        return;
      }

      let permission = await MediaLibrary.getPermissionsAsync();

      if (permission.status !== 'granted') {
        permission = await MediaLibrary.requestPermissionsAsync();
      }

      const granted = permission.status === 'granted';
      setHasPermission(granted);
      if (!granted) {
        return;
      }

      if (typeof MediaLibrary.presentPermissionsPickerAsync === 'function') {
        try {
          await MediaLibrary.presentPermissionsPickerAsync();
        } catch (pickerError) {
          devWarn('Failed to present permissions picker', pickerError);
        }
      }

      setSelectedPhotos([]);
      setPhotos([]);
      setCurrentSlideIndex(0);
      setRefreshing(true);
      setEndCursor(null);
      setHasNextPage(true);
      await loadPhotos(false, true);
    } catch (error) {
      console.error('Error reloading photos:', error);
      setRefreshing(false);
    }
  };

  const openAppSettings = async () => {
    try {
      await Linking.openSettings();
    } catch (error) {
      console.error('Error opening settings:', error);
    }
  };

  // スライドショーの開始
  const startSlideshow = async () => {
    // No interstitial may appear once the user has asked for a slideshow.
    cancelPendingInterstitial();
    try {
      if (selectedPhotos.length === 0) {
        Alert.alert(t('alert.selectPhotos.title'), t('alert.selectPhotos.message'));
        return;
      }

      InterstitialManager.preload().catch((e) => {
        devWarn('[Interstitial] preload on slideshow start failed', e);
      });

      
      // 選択された写真が有効なURIを持っているか確認
      const validPhotos = selectedPhotos.filter(photo => photo.uri && photo.uri.length > 0);
      
      if (validPhotos.length === 0) {
        Alert.alert('エラー', '選択された写真を読み込めませんでした。別の写真を選択してください。');
        return;
      }
      
      // 既存のタイマーをクリア
      if (slideshowTimer.current) {
        clearInterval(slideshowTimer.current);
        slideshowTimer.current = null;
      }
      
      // スライドショー状態を設定
      setCurrentSlideIndex(0);
      setSlideshowAdMountToken((p) => p + 1);
      slideshowActiveRef.current = true;
      setShowSlideshow(true);
      setShowCloseButton(true);
      
      // 終了ボタンの自動非表示タイマーを設定
      closeButtonTimer.current = setTimeout(() => {
        setShowCloseButton(false);
      }, 5000);
      
      // スライドショータイマーを設定（複数の写真がある場合のみ）
      if (validPhotos.length > 1) {
        // 少し遅延させてから開始（状態更新を確実にするため）
        slideshowStartTimeout.current = setTimeout(() => {
          slideshowTimer.current = setInterval(() => {
            slideDirectionRef.current = 1;
            setCollageStep((s) => s + 1);
            setCurrentSlideIndex(prev => {
              const nextIndex = (prev + 1) % validPhotos.length;
              return nextIndex;
            });
          }, slideshowInterval);
        }, 1000); // 1秒の遅延で確実に開始
      }
    } catch (error) {
      if (DEV) {
        console.error('Error starting slideshow:', error);
      } else {
        console.error('Error starting slideshow');
      }
      
      Alert.alert('エラー', 'スライドショーの開始に失敗しました。もう一度お試しください。');
      
      // エラー時のクリーンアップ
      slideshowActiveRef.current = false;
      setShowSlideshow(false);
      setGalleryAdMountToken((p) => p + 1);
      if (slideshowTimer.current) {
        clearInterval(slideshowTimer.current);
        slideshowTimer.current = null;
      }
      if (slideshowStartTimeout.current) {
        clearTimeout(slideshowStartTimeout.current);
        slideshowStartTimeout.current = null;
      }
    }
  };

  // スライドショーの停止
  const stopSlideshow = async () => {
    try {
      slideshowActiveRef.current = false;
      setShowSlideshow(false);
      setGalleryAdMountToken((p) => p + 1);
      
      // タイマーをクリア
      if (slideshowTimer.current) {
        clearInterval(slideshowTimer.current);
        slideshowTimer.current = null;
      }
      
      // 遅延開始タイマーもクリア
      if (slideshowStartTimeout.current) {
        clearTimeout(slideshowStartTimeout.current);
        slideshowStartTimeout.current = null;
      }
      
      // 終了ボタンタイマーもクリア
      if (closeButtonTimer.current) {
        clearTimeout(closeButtonTimer.current);
        closeButtonTimer.current = null;
      }
      
      // 終了ボタンの表示状態をリセット
      setShowCloseButton(true);

      scheduleInterstitial('slideshow-close');
    } catch (error) {
      if (DEV) {
        console.error('Error stopping slideshow:', error);
      } else {
        console.error('Error stopping slideshow');
      }
      // エラーが発生してもスライドショーは確実に停止
      slideshowActiveRef.current = false;
      setShowSlideshow(false);
      setGalleryAdMountToken((p) => p + 1);
      if (slideshowTimer.current) {
        clearInterval(slideshowTimer.current);
        slideshowTimer.current = null;
      }
      if (slideshowStartTimeout.current) {
        clearTimeout(slideshowStartTimeout.current);
        slideshowStartTimeout.current = null;
      }
      if (closeButtonTimer.current) {
        clearTimeout(closeButtonTimer.current);
        closeButtonTimer.current = null;
      }
      setShowCloseButton(true);
    }
  };

  // スライドショーのタイマー管理はstartSlideshow/stopSlideshow関数で行う
  // useEffectでのタイマー管理は無効化（重複を防ぐため）

  // 終了ボタンの表示/非表示制御
  const handleSlideshowTouch = () => {
    if (!showCloseButton) {
      setShowCloseButton(true);
      
      // 既存のタイマーをクリア
      if (closeButtonTimer.current) {
        clearTimeout(closeButtonTimer.current);
        closeButtonTimer.current = null;
      }
      
      // 新しいタイマーを設定
      closeButtonTimer.current = setTimeout(() => {
        setShowCloseButton(false);
      }, 5000);
    } else {
      // 既に表示されている場合はタイマーをリセット
      if (closeButtonTimer.current) {
        clearTimeout(closeButtonTimer.current);
      }
      closeButtonTimer.current = setTimeout(() => {
        setShowCloseButton(false);
      }, 5000);
    }
  };

  // 言語変更
  const changeLanguage = (lang) => {
    setCurrentLanguage(lang);
    
    // 変更後の言語リソースを直接取得してアラートを表示
    // (state更新は非同期のため、t()を使うと更新前の言語で表示されてしまうため)
    const newLangData = translations[lang];
    const title = newLangData['alert.languageChanged.title'] || 'Language Changed';
    const languageName = newLangData[`lang.${lang}`] || lang;
    let message = newLangData['alert.languageChanged.message'] || 'Language set to {{language}}';
    
    message = message.replace('{{language}}', languageName);
    
    Alert.alert(title, message);
  };

  // CSS メディアクエリを使用した画面回転対応（Web環境用）
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const style = document.createElement('style');
      style.textContent = `
        @media screen and (orientation: landscape) {
          .slideshow-container {
            flex-direction: row !important;
          }
          .slideshow-image {
            max-width: 90% !important;
            max-height: 90% !important;
          }
        }
        @media screen and (orientation: portrait) {
          .slideshow-container {
            flex-direction: column !important;
          }
          .slideshow-image {
            max-width: 95% !important;
            max-height: 85% !important;
          }
        }
      `;
      document.head.appendChild(style);
      
      return () => {
        if (document.head.contains(style)) {
          document.head.removeChild(style);
        }
      };
    }
  }, []);

  // 時計更新タイマー
  useEffect(() => {
    const updateNow = () => setNow(new Date());
    const id = setInterval(updateNow, 1000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') updateNow();
    });
    return () => {
      clearInterval(id);
      subscription.remove();
    };
  }, []);

  // 写真アイテムのレンダリング
  const renderPhotoItem = ({ item }) => {
    const isSelected = selectedPhotos.some(p => p.id === item.id);
    
    return (
      <TouchableOpacity
        style={[
          styles.photoItem,
          { width: normalizedPhotoItemSize, height: normalizedPhotoItemSize },
          isSelected && styles.selectedPhoto
        ]}
        onPress={() => togglePhotoSelection(item)}
        activeOpacity={0.9}
      >
        <Image 
          source={{ uri: item.uri }} 
          style={styles.photoThumbnail}
          onError={(error) => {
            devWarn('Image load error for:', item.id, error);
          }}
          defaultSource={require('./assets/icon.png')}
        />
        {isSelected && (
          <View style={styles.selectedOverlay}>
            <Text style={styles.selectedText}>✓</Text>
          </View>
        )}
        <View style={styles.photoInfo}>
          <Text style={styles.photoInfoText} numberOfLines={1}>
            {item.filename || `Photo ${item.id}`}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  // 時刻（0-23）を "22:00" 形式で表示する
  const formatHour = (hour) => `${String(hour).padStart(2, '0')}:00`;

  // 設定をすべて初期値に戻す
  const resetSettings = () => {
    Alert.alert(
      t('settings.resetSettings'),
      t('settings.resetSettingsConfirm'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('settings.resetSettings'),
          style: 'destructive',
          onPress: () => {
            resetCurrentLanguage();
            resetMatteColor();
            resetSlideshowInterval();
            resetTransitionEffect();
            resetSlideshowLayout();
            resetShowClock();
            resetShowDate();
            resetDateFormat();
            resetClockDateSize();
            resetClockDisplayStyle();
            resetClockDigitStyle();
            resetClockTextColor();
            resetShowSeconds();
            clockMovement.reset();
            nightBrightness.reset();
          },
        },
      ]
    );
  };

  const renderSettings = () => {
    if (!showSettings) return null;
    return (
    <Modal visible animationType="slide" supportedOrientations={['portrait','portrait-upside-down','landscape','landscape-left','landscape-right']}>
      <LinearGradient
        colors={matteGradients[matteColor]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.settingsContainer}
      >
        <SafeAreaView style={styles.settingsContent}>
          <View style={styles.settingsHeader}>
            <Text style={styles.settingsTitle}>{t('Settings')}</Text>
            <TouchableOpacity style={styles.closeButtonPill} onPress={() => {
              setShowSettings(false);
              setGalleryAdMountToken((p) => p + 1);
              scheduleInterstitial('settings-close');
            }}>
              <Text style={styles.closeButton}>{t('app.close')}</Text>
            </TouchableOpacity>
          </View>
          
          <ScrollView style={styles.settingsScroll} contentContainerStyle={{ paddingBottom: 110 }}>
            {/* 設定のリセット */}
            <View style={styles.settingSection}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('settings.resetSettings')}
                accessibilityHint={t('settings.resetSettingsHint')}
                onPress={resetSettings}
                style={styles.resetButton}
              >
                <Text style={styles.resetButtonText}>{t('settings.resetSettings')}</Text>
              </TouchableOpacity>
              <Text style={styles.clockMovementHint}>{t('settings.resetSettingsHint')}</Text>
            </View>

            {/* 言語設定 */}
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>{t('settings.language')}</Text>
              <View style={styles.languageButtons}>
                 {['en', 'ja', 'zh', 'es'].map(lang => (
                  <TouchableOpacity
                    key={lang}
                    style={[
                      styles.languageButton,
                      currentLanguage === lang && styles.activeLanguageButton
                    ]}
                    onPress={() => changeLanguage(lang)}
                  >
                    <Text style={[
                      styles.languageButtonText,
                      currentLanguage === lang && styles.activeLanguageButtonText
                    ]}>
                      {t(`lang.${lang}`)}
                    </Text>
                  </TouchableOpacity>
                ))}

              </View>
            </View>
            
            {/* マットカラー設定 */}
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>{t('settings.matteColor')}</Text>
              <View style={styles.colorGrid}>
                {Object.keys(matteColors).map(color => (
                  <TouchableOpacity
                    key={color}
                    style={[
                      styles.colorButton,
                      { backgroundColor: matteColors[color] },
                      matteColor === color && styles.activeColorButton
                    ]}
                    onPress={() => setMatteColor(color)}
                  >
                    <Text style={[
                      styles.colorButtonText,
                      color === 'white' ? { color: '#000' } : { color: '#fff' }
                    ]}>
                      {t(`settings.${color}`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            
            {/* スライドショーの表示（1枚 / コラージュ）: 有料版のみ。購入画面ができるまでは、
                有料でない人には出さない */}
            {premiumOn && (
              <View style={styles.settingSection}>
                <Text style={styles.settingLabel}>{t('settings.slideshowLayout')}</Text>
                <View style={styles.languageButtons}>
                  {['single', 'collage'].map((layout) => (
                    <TouchableOpacity
                      key={layout}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: slideshowLayout === layout }}
                      style={[
                        styles.languageButton,
                        slideshowLayout === layout && styles.activeLanguageButton
                      ]}
                      onPress={() => setSlideshowLayout(layout)}
                    >
                      <Text style={[
                        styles.languageButtonText,
                        slideshowLayout === layout && styles.activeLanguageButtonText
                      ]}>
                        {layout === 'single' ? t('label.layoutSingle') : t('label.layoutCollage')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.clockMovementHint}>{t('settings.slideshowLayoutHint')}</Text>
              </View>
            )}

            {/* スライドショー間隔設定 */}
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>{t('settings.slideshowInterval')}</Text>
              <View style={styles.intervalButtons}>
                {[3000, 180000, 1800000, 10800000].map(interval => (
                  <TouchableOpacity
                    key={interval}
                    // Collage: 3 s is greyed out (the clock would move every 3 s).
                    disabled={isCollage && interval === 3000}
                    accessibilityState={{ disabled: isCollage && interval === 3000, selected: slideshowInterval === interval }}
                    style={[
                      styles.intervalButton,
                      slideshowInterval === interval && styles.activeIntervalButton,
                      isCollage && interval === 3000 && { opacity: 0.35 },
                    ]}
                    onPress={() => {
                      setSlideshowInterval(interval);
                    }}
                  >
                    <Text style={[
                      styles.intervalButtonText,
                      slideshowInterval === interval && styles.activeIntervalButtonText
                    ]}>
                      {interval % 60000 === 0
                        ? t('settings.minutes', { count: Math.round(interval / 60000) })
                        : t('settings.seconds', { count: Math.round(interval / 1000) })}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* 写真の切り替え効果 */}
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>{t('settings.transitionEffect')}</Text>
              <View style={styles.intervalButtons}>
                {TRANSITION_EFFECTS.map((effect) => (
                  <TouchableOpacity
                    key={effect}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: transitionEffect === effect }}
                    style={[
                      styles.intervalButton,
                      transitionEffect === effect && styles.activeIntervalButton
                    ]}
                    onPress={() => setTransitionEffect(effect)}
                  >
                    <Text style={[
                      styles.intervalButtonText,
                      transitionEffect === effect && styles.activeIntervalButtonText
                    ]}>
                      {t(`settings.transition.${effect}`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* 時計・日付表示 */}
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>{t('settings.clockAndDateDisplay')}</Text>
              <View style={styles.languageButtons}>
                {/* 時計：1アイテムでオン/オフ切替 */}
                <TouchableOpacity
                  style={[
                    styles.languageButton,
                    showClock && styles.activeLanguageButton
                  ]}
                  onPress={() => setShowClock((prev) => !prev)}
                >
                  <Text style={[styles.languageButtonText, showClock && styles.activeLanguageButtonText]}>
                    {showClock ? t('label.clockOn') : t('label.clockOff')}
                  </Text>
                </TouchableOpacity>

                {/* 日付：1アイテムでオン/オフ切替 */}
                <TouchableOpacity
                  style={[
                    styles.languageButton,
                    showDate && styles.activeLanguageButton
                  ]}
                  onPress={() => setShowDate((prev) => !prev)}
                >
                  <Text style={[styles.languageButtonText, showDate && styles.activeLanguageButtonText]}>
                    {showDate ? t('label.dateOn') : t('label.dateOff')}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* 日付の形式（年月日 / 月日）。各ボタンに今日の日付を実際の形式で表示 */}
              {showDate && (
                <>
                  <Text style={[styles.settingLabel, { marginTop: 16 }]}>{t('settings.dateFormat')}</Text>
                  <View style={styles.languageButtons}>
                    {['full', 'monthDay'].map((format) => (
                      <TouchableOpacity
                        key={format}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: dateFormat === format }}
                        style={[
                          styles.languageButton,
                          dateFormat === format && styles.activeLanguageButton
                        ]}
                        onPress={() => setDateFormat(format)}
                      >
                        <Text style={[
                          styles.languageButtonText,
                          dateFormat === format && styles.activeLanguageButtonText
                        ]}>
                          {isSegmentDigits
                            ? (() => {
                              const parts = formatSegmentDate(now, format);
                              return `${parts.digits} ${parts.weekday}`;
                            })()
                            : formatDate(format)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              {/* 表示スタイル（ボックス / バー） */}
              <Text style={[styles.settingLabel, { marginTop: 16 }]}>{t('settings.clockDisplayStyle')}</Text>
              <View style={styles.languageButtons}>
                {['box', 'bar'].map((style) => (
                  <TouchableOpacity
                    key={style}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: clockDisplayStyle === style }}
                    style={[
                      styles.languageButton,
                      clockDisplayStyle === style && styles.activeLanguageButton
                    ]}
                    onPress={() => setClockDisplayStyle(style)}
                  >
                    <Text style={[
                      styles.languageButtonText,
                      clockDisplayStyle === style && styles.activeLanguageButtonText
                    ]}>
                      {style === 'box' ? t('label.styleBox') : t('label.styleBar')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* 数字のスタイル（標準 / 7セグメント）。7セグメントでは日付を英語表記にする */}
              <Text style={[styles.settingLabel, { marginTop: 16 }]}>{t('settings.clockDigitStyle')}</Text>
              <View style={styles.languageButtons}>
                {['standard', 'segment'].map((digitStyle) => (
                  <TouchableOpacity
                    key={digitStyle}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: clockDigitStyle === digitStyle }}
                    style={[
                      styles.languageButton,
                      clockDigitStyle === digitStyle && styles.activeLanguageButton
                    ]}
                    onPress={() => setClockDigitStyle(digitStyle)}
                  >
                    <Text style={[
                      styles.languageButtonText,
                      clockDigitStyle === digitStyle && styles.activeLanguageButtonText
                    ]}>
                      {digitStyle === 'standard' ? t('label.digitStandard') : t('label.digitSegment')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* 時計・日付の文字色（標準・7セグメントの両方に効く） */}
              <Text style={[styles.settingLabel, { marginTop: 16 }]}>{t('settings.clockTextColor')}</Text>
              <View style={styles.languageButtons}>
                {Object.keys(CLOCK_TEXT_COLORS).map((colorKey) => {
                  const selected = clockTextColor === colorKey;
                  if (colorKey === 'auto') {
                    return (
                      <TouchableOpacity
                        key={colorKey}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        style={[styles.languageButton, selected && styles.activeLanguageButton]}
                        onPress={() => setClockTextColor(colorKey)}
                      >
                        <Text style={[styles.languageButtonText, selected && styles.activeLanguageButtonText]}>
                          {t('label.colorAuto')}
                        </Text>
                      </TouchableOpacity>
                    );
                  }
                  return (
                    <TouchableOpacity
                      key={colorKey}
                      accessibilityRole="radio"
                      accessibilityLabel={t(`clockColor.${colorKey}`)}
                      accessibilityState={{ selected }}
                      style={[
                        styles.clockColorSwatch,
                        { backgroundColor: CLOCK_TEXT_COLORS[colorKey] },
                        selected && styles.activeClockColorSwatch,
                      ]}
                      onPress={() => setClockTextColor(colorKey)}
                    />
                  );
                })}
              </View>

              {/* 秒の表示オン/オフ（ボックス型・バー型で共通） */}
              <View style={[styles.languageButtons, { marginTop: 16 }]}>
                <TouchableOpacity
                  accessibilityRole="switch"
                  accessibilityState={{ checked: showSeconds }}
                  style={[
                    styles.languageButton,
                    showSeconds && styles.activeLanguageButton
                  ]}
                  onPress={() => setShowSeconds((prev) => !prev)}
                >
                  <Text style={[styles.languageButtonText, showSeconds && styles.activeLanguageButtonText]}>
                    {showSeconds ? t('label.secondsOn') : t('label.secondsOff')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>


            <View style={styles.settingSection}>
              <TouchableOpacity
                accessibilityRole="checkbox"
                accessibilityLabel={t('settings.moveClockPosition')}
                accessibilityHint={t('settings.moveClockPositionHint')}
                accessibilityState={{ checked: clockMovement.enabled, disabled: !clockMovement.ready }}
                aria-checked={clockMovement.enabled}
                aria-disabled={!clockMovement.ready}
                disabled={!clockMovement.ready}
                onPress={clockMovement.toggle}
                style={styles.clockMovementRow}
              >
                <View style={[styles.clockMovementBox, clockMovement.enabled && styles.activeIntervalButton]}>
                  {clockMovement.enabled && <Text style={styles.activeIntervalButtonText}>{'\u2713'}</Text>}
                </View>
                <Text style={[styles.settingLabel, { flex: 1, marginBottom: 0 }]}>
                  {t('settings.moveClockPosition')}
                </Text>
              </TouchableOpacity>
              <Text style={styles.clockMovementHint}>{t('settings.moveClockPositionHint')}</Text>
            </View>

            {/* 時計・日付の文字サイズ */}
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>{t('settings.clockDateSize')}</Text>
              <View style={styles.languageButtons}>
                {['small', 'medium', 'large', 'extraLarge'].map(sz => (
                  <TouchableOpacity
                    key={sz}
                    style={[
                      styles.languageButton,
                      clockDateSize === sz && styles.activeLanguageButton
                    ]}
                    onPress={() => setClockDateSize(sz)}
                  >
                    <Text style={[
                      styles.languageButtonText,
                      clockDateSize === sz && styles.activeLanguageButtonText
                    ]}>
                      {sz === 'small'
                        ? t('label.sizeSmall')
                        : sz === 'medium'
                          ? t('label.sizeMedium')
                          : sz === 'large'
                            ? t('label.sizeLarge')
                            : t('label.sizeExtraLarge')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* 夜間の明るさ自動調整 */}
            <View style={styles.settingSection}>
              <TouchableOpacity
                accessibilityRole="checkbox"
                accessibilityLabel={t('settings.nightBrightness')}
                accessibilityHint={t('settings.nightBrightnessHint')}
                accessibilityState={{ checked: nightBrightness.enabled, disabled: !nightBrightness.ready }}
                aria-checked={nightBrightness.enabled}
                aria-disabled={!nightBrightness.ready}
                disabled={!nightBrightness.ready}
                onPress={() => nightBrightness.setEnabled((prev) => !prev)}
                style={styles.clockMovementRow}
              >
                <View style={[styles.clockMovementBox, nightBrightness.enabled && styles.activeIntervalButton]}>
                  {nightBrightness.enabled && <Text style={styles.activeIntervalButtonText}>{'\u2713'}</Text>}
                </View>
                <Text style={[styles.settingLabel, { flex: 1, marginBottom: 0 }]}>
                  {t('settings.nightBrightness')}
                </Text>
              </TouchableOpacity>
              <Text style={styles.clockMovementHint}>{t('settings.nightBrightnessHint')}</Text>
              {nightBrightness.enabled && (
                <View style={styles.nightTimeRows}>
                  <View style={styles.nightTimeRow}>
                    <Text style={styles.nightTimeLabel}>{t('settings.nightBrightnessStart')}</Text>
                    <View style={styles.stepper}>
                      <TouchableOpacity
                        style={styles.stepperButton}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('settings.nightBrightnessStart')} -1`}
                        disabled={!nightBrightness.ready}
                        onPress={() => nightBrightness.setStartHour((h) => (h + 23) % 24)}
                      >
                        <Text style={styles.stepperButtonText}>{'-'}</Text>
                      </TouchableOpacity>
                      <Text style={styles.stepperValue}>{formatHour(nightBrightness.startHour)}</Text>
                      <TouchableOpacity
                        style={styles.stepperButton}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('settings.nightBrightnessStart')} +1`}
                        disabled={!nightBrightness.ready}
                        onPress={() => nightBrightness.setStartHour((h) => (h + 1) % 24)}
                      >
                        <Text style={styles.stepperButtonText}>{'+'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.nightTimeRow}>
                    <Text style={styles.nightTimeLabel}>{t('settings.nightBrightnessEnd')}</Text>
                    <View style={styles.stepper}>
                      <TouchableOpacity
                        style={styles.stepperButton}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('settings.nightBrightnessEnd')} -1`}
                        disabled={!nightBrightness.ready}
                        onPress={() => nightBrightness.setEndHour((h) => (h + 23) % 24)}
                      >
                        <Text style={styles.stepperButtonText}>{'-'}</Text>
                      </TouchableOpacity>
                      <Text style={styles.stepperValue}>{formatHour(nightBrightness.endHour)}</Text>
                      <TouchableOpacity
                        style={styles.stepperButton}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('settings.nightBrightnessEnd')} +1`}
                        disabled={!nightBrightness.ready}
                        onPress={() => nightBrightness.setEndHour((h) => (h + 1) % 24)}
                      >
                        <Text style={styles.stepperButtonText}>{'+'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              )}
            </View>

          </ScrollView>
          
          <AdBanner screenName="settings" mountToken={settingsAdMountToken} style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </SafeAreaView>
      </LinearGradient>
    </Modal>
    );
  };


  // ヘルプ画面のレンダリング
  const renderHelp = () => {
    if (!showHelp) return null;
    return (
    <Modal visible animationType="slide" supportedOrientations={['portrait','portrait-upside-down','landscape','landscape-left','landscape-right']}>
      <LinearGradient
        colors={matteGradients[matteColor]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.settingsContainer}
      >
        <SafeAreaView style={styles.settingsContent}>
          <View style={styles.settingsHeader}>
            {helpSection === 'main' ? (
              <>
                <Text style={styles.settingsTitle}>{t('app.help')}</Text>
                <TouchableOpacity style={styles.closeButtonPill} onPress={() => {
                  setShowHelp(false);
                  setGalleryAdMountToken((p) => p + 1);
                  scheduleInterstitial('help-close');
                }}>
                  <Text style={styles.closeButton}>{t('app.close')}</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.settingsTitle}>
                  {helpSection === 'privacy' ? t('help.privacyPolicy') : t('help.termsOfService')}
                </Text>
                <TouchableOpacity style={styles.closeButtonPill} onPress={() => setHelpSection('main')}>
                  <Text style={styles.closeButton}>{t('help.back')}</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
          
          <ScrollView style={styles.settingsScroll} contentContainerStyle={{ paddingBottom: 110 }}>
            {helpSection === 'main' ? (
              <>
                {/* 使い方ガイド */}
                <View style={styles.settingSection}>
                  <Text style={styles.settingLabel}>{t('help.usage')}</Text>
                  <Text style={styles.helpBodyText}>
                    {t('help.usageContent')}
                  </Text>
                </View>

                {/* バージョン情報 */}
                <View style={styles.settingSection}>
                  <Text style={styles.settingLabel}>{t('help.about')}</Text>
                  <View style={styles.aboutCard}>
                    <Text style={styles.aboutTitle}>
                      {t('app.title')}
                    </Text>
                    <Text style={styles.aboutMeta} onPress={handleVersionTap} suppressHighlighting>
                      {t('help.version')}: {Constants?.expoConfig?.version || ''}
                    </Text>
                    {devTestAdsOn ? (
                      <Text style={styles.aboutMeta}>Test ads: ON</Text>
                    ) : null}
                  </View>
                </View>

                {/* 開発者用（バージョンを7回タップで表示）: 広告SDKの初期化結果と Ad Inspector */}
                {devPanelVisible ? (
                  <View style={styles.settingSection}>
                    <Text style={styles.settingLabel}>Developer</Text>
                    <View style={styles.aboutCard}>
                      <Text style={styles.aboutMeta}>Test ads: {devTestAdsOn ? 'ON' : 'OFF'}</Text>
                      <Text style={styles.aboutMeta}>
                        Ads SDK: {adsInitState.status}
                        {adsInitState.finishedAt && adsInitState.startedAt
                          ? ` (${adsInitState.finishedAt - adsInitState.startedAt} ms)`
                          : ''}
                      </Text>
                      {adsInitState.error ? (
                        <Text style={styles.aboutMeta}>Error: {adsInitState.error}</Text>
                      ) : null}
                      {adsInitState.status === 'done' && adsInitState.adapters.length === 0 ? (
                        <Text style={styles.aboutMeta}>Adapters: none</Text>
                      ) : null}
                      {adsInitState.adapters.map((adapter) => (
                        <Text key={adapter.name} style={styles.aboutMeta}>
                          {adapter.state === ADAPTER_STATE_READY ? 'Ready' : 'Not ready'}: {adapter.name}
                          {adapter.description ? ` - ${adapter.description}` : ''}
                        </Text>
                      ))}
                    </View>
                    <View style={[styles.languageButtons, { marginTop: 8 }]}>
                      <TouchableOpacity style={styles.languageButton} onPress={handleOpenAdInspector}>
                        <Text style={styles.languageButtonText}>Open Ad Inspector</Text>
                      </TouchableOpacity>
                    </View>
                    {/* Paid version without purchasing (collage + no ads), until
                        RevenueCat is wired up. This device only. */}
                    <View style={[styles.languageButtons, { marginTop: 8 }]}>
                      <TouchableOpacity
                        style={[styles.languageButton, devPremiumOn && styles.activeLanguageButton]}
                        onPress={() => { setDevPremium(!devPremiumOn); }}
                      >
                        <Text style={[styles.languageButtonText, devPremiumOn && styles.activeLanguageButtonText]}>
                          Premium (dev): {devPremiumOn ? 'ON' : 'OFF'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    {adInspectorError ? (
                      <Text style={styles.aboutMeta}>Ad Inspector: {adInspectorError}</Text>
                    ) : null}
                  </View>
                ) : null}

                {/* 法的事項 */}
                <View style={styles.settingSection}>
                  <Text style={styles.settingLabel}>{t('help.legal')}</Text>
                  <View style={styles.languageButtons}>
                    <TouchableOpacity
                      style={styles.languageButton}
                      onPress={() => setHelpSection('privacy')}
                    >
                      <Text style={styles.languageButtonText}>{t('help.privacyPolicy')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.languageButton}
                      onPress={() => setHelpSection('terms')}
                    >
                      <Text style={styles.languageButtonText}>{t('help.termsOfService')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            ) : (
              <View style={styles.legalContent}>
                <Text style={styles.helpBodyText}>
                  {helpSection === 'privacy' ? t('help.privacyPolicyContent') : t('help.termsOfServiceContent')}
                </Text>
                
                <TouchableOpacity
                  style={styles.secondaryActionButton}
                  onPress={() => {
                    const url = helpSection === 'privacy'
                      ? 'https://simple-photo-frame.vercel.app/en/privacy'
                      : 'https://simple-photo-frame.vercel.app/en/terms';
                    Linking.openURL(url).catch(err => console.error("Couldn't load page", err));
                  }}
                >
                  <Text style={styles.secondaryActionButtonText}>
                    {t('help.viewOnline')} 🌐
                  </Text>
                </TouchableOpacity>
              </View>
            )}
            
          </ScrollView>
          
          <AdBanner screenName="help" mountToken={helpAdMountToken} style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </SafeAreaView>
      </LinearGradient>
    </Modal>
    );
  };

  // 次のスライドに進む関数
  const nextSlide = () => {
    if (selectedPhotos.length > 1) {
      slideDirectionRef.current = 1;
      setCollageStep((s) => s + 1);
      setCurrentSlideIndex(prev => {
        const nextIndex = (prev + 1) % selectedPhotos.length;
        // 手動切り替え時の回転解除はiOSではスキップ

        return nextIndex;
      });
    }
  };

  // 前のスライドに戻る関数
  const prevSlide = () => {
    if (selectedPhotos.length > 1) {
      slideDirectionRef.current = -1;
      setCollageStep((s) => s - 1);
      setCurrentSlideIndex(prev => {
        const prevIndex = prev === 0 ? selectedPhotos.length - 1 : prev - 1;
        return prevIndex;
      });
    }
  };

  // 画像の最適なresizeModeを決定する関数
  const getOptimalResizeMode = (photo) => {
    if (!photo || !photo.width || !photo.height) {
      return 'contain';
    }
    
    const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
    const photoAspectRatio = photo.width / photo.height;
    const screenAspectRatio = screenWidth / screenHeight;
    
    // 画面の向きと写真の向きを考慮してより適切な表示モードを選択
    if (screenOrientation === 'landscape') {
      // 横向き画面の場合
      if (photoAspectRatio > screenAspectRatio * 0.8) {
        // 写真が画面の比率に近い、または横長の場合
        return 'contain';
      } else {
        // 縦長の写真の場合、画面を最大限活用
        return 'cover';
      }
    } else {
      // 縦向き画面の場合
      if (photoAspectRatio < screenAspectRatio * 1.2) {
        // 写真が画面の比率に近い、または縦長の場合
        return 'contain';
      } else {
        // 横長の写真の場合、画面を最大限活用
        return 'cover';
      }
    }
  };

  // スライドショー画面のレンダリング（修正版）
  const renderSlideshow = () => {
    // スライドショーが表示されていない場合は何も表示しない
    if (!showSlideshow || selectedPhotos.length === 0) {
      return null;
    }
    
    const currentPhoto = selectedPhotos[currentSlideIndex];
    const resizeMode = 'contain';
    const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
    const fontScale = Dimensions.get('window').fontScale || 1;
    const clockFontScale = getClockFontScale(
      clockAreaHeight,
      showClock ? styles.clockText.fontSize : 0,
      showDate ? styles.dateText.fontSize : 0,
      fontScale,
    );
    const maxW = screenOrientation === 'portrait' ? screenWidth * 0.95 : screenWidth * 0.90;
    const slideshowContentHeight = Math.max(1, screenHeight - slideshowAdHeight);
    // Bar style shrinks the photo area, so measure the real photo region when available.
    const availablePhotoHeight = slideshowPhotoAreaHeight > 0
      ? slideshowPhotoAreaHeight
      : slideshowContentHeight;
    const maxH = screenOrientation === 'portrait'
      ? availablePhotoHeight * 0.92
      : availablePhotoHeight * 0.96;
    let frameW = maxW;
    let frameH = maxH;
    if (currentPhoto?.width && currentPhoto?.height) {
      const scale = Math.min(maxW / currentPhoto.width, maxH / currentPhoto.height);
      frameW = Math.round(currentPhoto.width * scale);
      frameH = Math.round(currentPhoto.height * scale);
    }

    // Bar style: a single row (or two rows when it would not fit) above the banner.
    const isBarStyle = clockDisplayStyle === 'bar';
    const showBarClock = isBarStyle && (showClock || showDate);
    const barTimeText = showClock ? formatTime() : '';
    const barDateText = showDate ? formatDate() : '';
    // 7-segment: digit height relative to the font size it replaces.
    const SEGMENT_TIME_RATIO = 0.82;
    const SEGMENT_DATE_RATIO = 0.62;
    const segmentDateParts = formatSegmentDate(now, dateFormat);
    const barAvailableWidth = maxW - 48;
    const barTwoLine = isSegmentDigits
      ? (showClock && showDate
        && measureSegmentText(barTimeText, styles.clockText.fontSize * SEGMENT_TIME_RATIO)
          + measureSegmentDate(segmentDateParts, styles.dateText.fontSize * SEGMENT_DATE_RATIO)
          + 24 * fontScale > barAvailableWidth)
      : shouldStackBarLayout({
        availableWidth: barAvailableWidth,
        timeText: barTimeText,
        dateText: barDateText,
        timeFontSize: styles.clockText.fontSize,
        dateFontSize: styles.dateText.fontSize,
        fontScale,
      });
    const barLayout = getBarClockLayout(clockMovement.elapsedMs, { enabled: clockMovement.enabled });
    const barTextColor = customClockColor || (theme.isLight ? '#0F172A' : '#FFFFFF');
    const boxTextColor = customClockColor || '#fff';
    const barTimeNode = showClock && isSegmentDigits ? (
      <SevenSegmentText
        key="time"
        text={barTimeText}
        color={barTextColor}
        height={fitSegmentHeight(barTimeText, styles.clockText.fontSize * SEGMENT_TIME_RATIO, barAvailableWidth)}
      />
    ) : showClock ? (
      <Text
        key="time"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.3}
        style={[styles.barClockText, { fontSize: styles.clockText.fontSize, color: barTextColor }]}
      >
        {barTimeText}
      </Text>
    ) : null;
    const barDateNode = showDate && isSegmentDigits ? (
      <SevenSegmentDate
        key="date"
        parts={segmentDateParts}
        color={barTextColor}
        height={fitSegmentDateHeight(segmentDateParts, styles.dateText.fontSize * SEGMENT_DATE_RATIO, barAvailableWidth)}
      />
    ) : showDate ? (
      <Text
        key="date"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.3}
        style={[styles.barClockDate, { fontSize: styles.dateText.fontSize, color: barTextColor }]}
      >
        {barDateText}
      </Text>
    ) : null;
    const barNodes = barLayout.order === 'time-first'
      ? [barTimeNode, barDateNode]
      : [barDateNode, barTimeNode];
    const barPlate = (
      <View style={[styles.barClockPlate, barTwoLine ? styles.barClockPlateStack : styles.barClockPlateRow]}>
        {barNodes}
      </View>
    );

    // Collage clock plate: the size the user set (no shrinking to the clock
    // area), measured by CollageSlideshow and placed where photos are not.
    const collageTextWidth = Math.max(80, screenWidth - 32 * 2 - 36);
    const collageBoxPlate = (
      <View style={[styles.clockOverlay, styles.collageClockPlate]}>
        {showClock && isSegmentDigits && (
          <SevenSegmentText
            text={formatTime()}
            color={boxTextColor}
            shadow
            height={fitSegmentHeight(formatTime(), styles.clockText.fontSize * SEGMENT_TIME_RATIO, collageTextWidth)}
          />
        )}
        {showDate && isSegmentDigits && (
          <View style={{ marginTop: styles.dateText.fontSize * 0.3 }}>
            <SevenSegmentDate
              parts={segmentDateParts}
              color={boxTextColor}
              shadow
              height={fitSegmentDateHeight(segmentDateParts, styles.dateText.fontSize * SEGMENT_DATE_RATIO, collageTextWidth)}
            />
          </View>
        )}
        {showClock && !isSegmentDigits && (
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.3} style={[styles.clockText, { color: boxTextColor }]}>
            {formatTime()}
          </Text>
        )}
        {showDate && !isSegmentDigits && (
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.3} style={[styles.dateText, { color: boxTextColor }]}>
            {formatDate()}
          </Text>
        )}
      </View>
    );
    const collagePlate = (showClock || showDate)
      ? (isBarStyle ? barPlate : collageBoxPlate)
      : null;

    return (
      <Modal 
        visible={showSlideshow} 
        animationType="fade"
        statusBarTranslucent={true}
        onRequestClose={stopSlideshow}
        supportedOrientations={['portrait','portrait-upside-down','landscape','landscape-left','landscape-right']}
      >
          <LinearGradient
             colors={matteGradients[matteColor]}
             start={{ x: 0, y: 0 }}
             end={{ x: 0, y: 1 }}
             style={styles.slideshowContainer}
             className="slideshow-container"
           >
            <TouchableOpacity
              style={styles.slideshowTouchArea}
              onPress={handleSlideshowTouch}
              activeOpacity={1}
            >
            {showCloseButton && (
              <TouchableOpacity
                style={styles.slideshowCloseButton}
                onPress={stopSlideshow}
              >
                <Text style={styles.slideshowCloseText}>✕</Text>
              </TouchableOpacity>
            )}
          
          {/* 左半分タップで前の画像 */}
          <TouchableOpacity
            style={styles.slideshowLeftArea}
            onPressIn={handleSlideshowTouch}
            onPress={prevSlide}
            activeOpacity={0.3}
          />
          
          {/* 右半分タップで次の画像 */}
          <TouchableOpacity
            style={styles.slideshowRightArea}
            onPressIn={handleSlideshowTouch}
            onPress={nextSlide}
            activeOpacity={0.3}
          />
          
          {isCollage ? (
            <CollageSlideshow
              photos={selectedPhotos}
              step={collageStep}
              clockStyle={isBarStyle ? 'bar' : 'box'}
              avoidRecent={clockMovement.enabled}
              fade={transitionEffect !== 'none'}
              plate={collagePlate}
            />
          ) : (
          <View style={styles.slideshowStack}>
            {showBarClock && barLayout.anchor === 'top' && (
              <View pointerEvents="none" style={styles.barClockTopSlot}>{barPlate}</View>
            )}
            <View
              style={styles.slideshowPhotoRegion}
              onLayout={(event) => {
                const next = event.nativeEvent.layout.height;
                if (next > 0) setSlideshowPhotoAreaHeight(next);
              }}
            >
            {currentPhoto && currentPhoto.uri ? (
            <SlideshowPhoto
              photo={currentPhoto}
              frameWidth={frameW}
              frameHeight={frameH}
              effect={transitionEffect}
              direction={slideDirectionRef.current}
              frameStyle={styles.slideshowImageFrame}
              imageStyle={styles.slideshowImage}
              onError={(error) => {
                if (DEV) {
                  console.error('Slideshow image error:', error);
                } else {
                  console.error('Slideshow image error');
                }
                // エラーが発生した場合、次の画像に進む
                if (selectedPhotos.length > 1) {
                  nextSlide();
                }
              }}
            />
          ) : (
            <View style={styles.slideshowErrorContainer}>
              <Text style={styles.slideshowErrorText}>画像を読み込めませんでした</Text>
              <TouchableOpacity
                style={styles.slideshowNextButton}
                onPressIn={handleSlideshowTouch}
                onPress={nextSlide}
              >
                <Text style={styles.slideshowNextButtonText}>次の画像</Text>
              </TouchableOpacity>
            </View>
          )}
            </View>
            {showBarClock && barLayout.anchor === 'bottom' && (
              <View pointerEvents="none" style={styles.barClockBottomSlot}>{barPlate}</View>
            )}
          </View>
          )}

          {!isCollage && !isBarStyle && (showClock || showDate) && (
            <SafeAreaView pointerEvents="none" style={styles.clockSafeArea}>
              <View
                style={styles.clockMovementArea}
                onLayout={(event) => setClockAreaHeight(event.nativeEvent.layout.height)}
              >
                <View style={[styles.clockOverlay, getClockPlacement(clockMovement.position)]}>
                  {showClock && isSegmentDigits && (
                    <SevenSegmentText
                      text={formatTime()}
                      color={boxTextColor}
                      shadow
                      height={fitSegmentHeight(formatTime(), styles.clockText.fontSize * clockFontScale * SEGMENT_TIME_RATIO, maxW * 0.9 - 40)}
                    />
                  )}
                  {showDate && isSegmentDigits && (
                    <View style={{ marginTop: styles.dateText.fontSize * clockFontScale * 0.3 }}>
                      <SevenSegmentDate
                        parts={segmentDateParts}
                        color={boxTextColor}
                        shadow
                        height={fitSegmentDateHeight(segmentDateParts, styles.dateText.fontSize * clockFontScale * SEGMENT_DATE_RATIO, maxW * 0.9 - 40)}
                      />
                    </View>
                  )}
                  {showClock && !isSegmentDigits && <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.3} style={[styles.clockText, { fontSize: styles.clockText.fontSize * clockFontScale, color: boxTextColor }]}>{formatTime()}</Text>}
                  {showDate && !isSegmentDigits && <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.3} style={[styles.dateText, { fontSize: styles.dateText.fontSize * clockFontScale, color: boxTextColor }]}>{formatDate()}</Text>}
                </View>
              </View>
            </SafeAreaView>
          )}
            </TouchableOpacity>

            {/* Dedicated ad footer: the slideshow never extends behind it.
                The collage (paid version) has no ads and uses the whole screen. */}
            {!isCollage && (
            <View style={[styles.slideshowAdSlot, { height: slideshowAdHeight }]}>
              <AdBanner
                screenName="slideshow"
                mountToken={slideshowAdMountToken}
                onHeightChange={(nextHeight) => {
                  if (nextHeight > 0) setSlideshowAdHeight(nextHeight);
                }}
              />
            </View>
            )}
        </LinearGradient>
        </Modal>
    );
  };



  // 権限がない場合の表示
  if (showStartupSplash) {
    return (
      <View style={styles.startupSplashContainer}>
        <StatusBar barStyle="light-content" backgroundColor="#000" />
        <Text style={styles.startupSplashText}>SimplePhotoFrame</Text>
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <LinearGradient colors={matteGradients[matteColor]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.container}>
        <SafeAreaView style={styles.permissionContainer}>
          <View style={styles.permissionCard}>
            <Text style={styles.permissionTitle}>{t('permission.title')}</Text>
            <Text style={styles.permissionMessage}>{t('permission.message')}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={openAppSettings}
            >
              <Text style={styles.retryButtonText}>{t('button.openSettings')}</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <GestureHandlerRootView style={styles.container}>
      <LinearGradient colors={matteGradients[matteColor]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.container}>
        <SafeAreaView style={styles.container}>
          <StatusBar barStyle={theme.isLight ? 'dark-content' : 'light-content'} backgroundColor={matteColors[matteColor]} />
          
          {/* ヘッダー */}
          <View style={styles.header}>
            <View style={styles.headerTextGroup}>
              <Text style={styles.headerEyebrow}>{t('app.title')}</Text>
              <Text style={styles.title}>{t('Gallery')}</Text>
            </View>
            <View style={styles.headerButtons}>
              <TouchableOpacity
                style={styles.headerButton}
                onPress={() => {
                  setHelpAdMountToken((p) => p + 1);
                  setShowHelp(true);
                  InterstitialManager.preload().catch((e) => {
                    devWarn('[Interstitial] preload on help open failed', e);
                  });
                }}
              >
                <Text style={styles.headerButtonText}>❓</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.headerButton}
                onPress={() => {
                  setSettingsAdMountToken((p) => p + 1);
                  setShowSettings(true);
                  InterstitialManager.preload().catch((e) => {
                    devWarn('[Interstitial] preload on settings open failed', e);
                  });
                }}
              >
                <Text style={styles.headerButtonText}>⚙️</Text>
              </TouchableOpacity>
            </View>
          </View>
          
          {/* 選択状況とスライドショーボタン */}
          <View style={styles.controlPanel}>
            <View style={styles.controlTextGroup}>
              <Text style={styles.selectionLabel}>
                {t('app.selectPhotos', { count: selectedPhotos.length })}
              </Text>
              <Text style={styles.selectionText}>
                {selectedPhotos.length === 0 ? t('SelectPhoto') : t('button.startSlideshow')}
              </Text>
            </View>
            <View style={styles.controlActions}>
              <TouchableOpacity
                style={[
                  styles.secondaryControlButton,
                  !isLandscape && styles.secondaryControlButtonPortrait
                ]}
                onPress={reselectPhotos}
              >
                <Text style={styles.secondaryControlButtonText}>
                  {t('button.reselectPhotos')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.slideshowButton,
                  !isLandscape && styles.slideshowButtonPortrait,
                  selectedPhotos.length === 0 && styles.disabledButton
                ]}
                onPress={startSlideshow}
                disabled={selectedPhotos.length === 0}
              >
                <Text style={styles.slideshowButtonText}>
                  {t('button.startSlideshow')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
          
          {/* 写真ギャラリー */}
          {hasPermission === null ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.accent} />
              <Text style={styles.loadingText}>{t('loading.initializing')}</Text>
            </View>
          ) : (
            <FlatList
              key={`photo-grid-${photoColumns}`}
              data={photos}
              renderItem={renderPhotoItem}
              keyExtractor={(item) => item.id}
              numColumns={photoColumns}
              style={styles.photoGrid}
              contentContainerStyle={{ paddingBottom: 110 }}
              onLayout={(event) => {
                setPhotoGridWidth(event.nativeEvent.layout.width);
              }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    setRefreshing(true);
                    setEndCursor(null);
                    setHasNextPage(true);
                    loadPhotos();
                  }}
                  tintColor={theme.accent}
                />
              }
              onEndReached={() => {
                if (hasNextPage && !loading) {
                  loadPhotos(true);
                }
              }}
              onEndReachedThreshold={0.1}
              ListFooterComponent={
                loading && hasNextPage ? (
                  <View style={styles.loadingFooter}>
                    <ActivityIndicator size="small" color={theme.accent} />
                    <Text style={styles.loadingText}>{t('loading.morePhotos')}</Text>
                  </View>
                ) : null
              }
              ListEmptyComponent={
                !loading && hasPermission === true ? (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>{t('NoPhotos')}</Text>
                  </View>
                ) : null
              }
              removeClippedSubviews={false}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={10}
            />
          )}
          
          {/* Banner Ad - gallery/selection screen */}
          {!showSettings && !showHelp && !showSlideshow && (
            <AdBanner screenName="gallery" mountToken={galleryAdMountToken} style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }} />
          )}
          
          {renderSettings()}
          {renderHelp()}
          {renderSlideshow()}

        </SafeAreaView>
      </LinearGradient>
    </GestureHandlerRootView>
  );
}

  // 動的スタイル生成関数
  const getStyles = (screenOrientation, clockDateSize, theme) => StyleSheet.create({
    container: {
      flex: 1,
      minHeight: '100%',
      minWidth: '100%',
    },
    startupSplashContainer: {
      flex: 1,
      backgroundColor: '#000',
      justifyContent: 'center',
      alignItems: 'center',
    },
    startupSplashText: {
      color: '#fff',
      fontSize: 36,
      fontWeight: '700',
      letterSpacing: 1,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: screenOrientation === 'landscape' ? 40 : 20,
      paddingVertical: screenOrientation === 'landscape' ? 16 : 18,
      flexWrap: 'wrap',
      marginHorizontal: screenOrientation === 'landscape' ? 18 : 14,
      marginTop: screenOrientation === 'landscape' ? 16 : 12,
      marginBottom: 12,
      borderRadius: 24,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      shadowColor: theme.cardShadow,
      shadowOpacity: theme.isLight ? 0.12 : 0.28,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 14 },
      elevation: 10,
    },
    headerTextGroup: {
      flexShrink: 1,
      gap: 4,
    },
    headerEyebrow: {
      fontSize: 12,
      fontWeight: '700',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: theme.textMuted,
    },
    title: {
      fontSize: 28,
      fontWeight: '800',
      color: theme.textPrimary,
      letterSpacing: -0.5,
    },
    headerButtons: {
      flexDirection: 'row',
      gap: 10,
    },
    headerButton: {
      width: 46,
      height: 46,
      borderRadius: 23,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: theme.iconButtonBg,
      borderWidth: 1,
      borderColor: theme.iconButtonBorder,
    },
    headerButtonText: {
      fontSize: 20,
      color: theme.textPrimary,
    },
    controlPanel: {
      flexDirection: screenOrientation === 'landscape' ? 'row' : 'column',
      justifyContent: 'space-between',
      alignItems: screenOrientation === 'landscape' ? 'center' : 'stretch',
      paddingHorizontal: screenOrientation === 'landscape' ? 24 : 18,
      paddingVertical: 18,
      marginHorizontal: screenOrientation === 'landscape' ? 18 : 14,
      marginBottom: 10,
      borderRadius: 24,
      backgroundColor: theme.surfaceStrong,
      borderWidth: 1,
      borderColor: theme.border,
      shadowColor: theme.cardShadow,
      shadowOpacity: theme.isLight ? 0.10 : 0.22,
      shadowRadius: 22,
      shadowOffset: { width: 0, height: 12 },
      elevation: 8,
      gap: 14,
    },
    controlTextGroup: {
      flexShrink: 1,
      gap: 4,
    },
    controlActions: {
      flexDirection: screenOrientation === 'landscape' ? 'row' : 'column',
      gap: 10,
      alignItems: screenOrientation === 'landscape' ? 'center' : 'stretch',
      width: screenOrientation === 'landscape' ? 'auto' : '100%',
    },
    selectionLabel: {
      color: theme.textSecondary,
      fontSize: 13,
      fontWeight: '600',
      letterSpacing: 0.2,
    },
    selectionText: {
      color: theme.textPrimary,
      fontSize: 20,
      fontWeight: '800',
      letterSpacing: -0.3,
    },
    slideshowButton: {
      backgroundColor: theme.accent,
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderRadius: 18,
      minWidth: screenOrientation === 'landscape' ? 220 : 0,
      shadowColor: theme.cardShadow,
      shadowOpacity: theme.isLight ? 0.16 : 0.28,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 6,
    },
    slideshowButtonPortrait: {
      width: '100%',
    },
    secondaryControlButton: {
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderRadius: 18,
      backgroundColor: theme.surfaceSoft,
      borderWidth: 1,
      borderColor: theme.border,
      minWidth: screenOrientation === 'landscape' ? 200 : 0,
    },
    secondaryControlButtonPortrait: {
      width: '100%',
    },
    secondaryControlButtonText: {
      color: theme.textPrimary,
      fontWeight: '700',
      textAlign: 'center',
      letterSpacing: 0.2,
    },
    disabledButton: {
      backgroundColor: theme.disabled,
      shadowOpacity: 0,
      elevation: 0,
    },
    slideshowButtonText: {
      color: '#fff',
      fontWeight: '700',
      textAlign: 'center',
      letterSpacing: 0.2,
    },
    photoGrid: {
      flex: 1,
      paddingHorizontal: screenOrientation === 'landscape' ? 16 : 10,
      paddingVertical: screenOrientation === 'landscape' ? 6 : 4,
    },
    photoItem: {
      margin: 4,
      position: 'relative',
      borderRadius: 22,
      overflow: 'hidden',
      backgroundColor: theme.surfaceSoft,
      borderWidth: 1,
      borderColor: theme.border,
      shadowColor: theme.cardShadow,
      shadowOpacity: theme.isLight ? 0.12 : 0.24,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 6,
    },
    selectedPhoto: {
      borderWidth: 2,
      borderColor: theme.accent,
      transform: [{ scale: 0.985 }],
      shadowOpacity: theme.isLight ? 0.18 : 0.34,
    },
    photoThumbnail: {
      width: '100%',
      height: '100%',
      borderRadius: 22,
    },
    selectedOverlay: {
      position: 'absolute',
      top: 10,
      right: 10,
      backgroundColor: theme.accent,
      borderRadius: 14,
      width: 28,
      height: 28,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: theme.cardShadow,
      shadowOpacity: 0.22,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 4,
    },
    selectedText: {
      color: '#fff',
      fontSize: 16,
      fontWeight: '800',
    },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  loadingText: {
    color: theme.textSecondary,
    marginTop: 12,
    fontSize: 16,
  },
  loadingFooter: {
    padding: 20,
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
    paddingHorizontal: 24,
  },
  emptyText: {
    color: theme.textSecondary,
    fontSize: 18,
    textAlign: 'center',
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  permissionCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: theme.surfaceStrong,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 24,
    paddingVertical: 28,
    shadowColor: theme.cardShadow,
    shadowOpacity: theme.isLight ? 0.12 : 0.28,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 16 },
    elevation: 10,
  },
  permissionTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: theme.textPrimary,
    textAlign: 'center',
    marginBottom: 16,
  },
  permissionMessage: {
    fontSize: 16,
    color: theme.textSecondary,
    textAlign: 'center',
    marginBottom: 30,
    lineHeight: 24,
  },
  retryButton: {
    backgroundColor: theme.accent,
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 16,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  // 設定画面のスタイル
  settingsContainer: {
    flex: 1,
  },
  settingsContent: {
    flex: 1,
    paddingTop: 8,
  },
  settingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: screenOrientation === 'landscape' ? 40 : 20,
    paddingVertical: screenOrientation === 'landscape' ? 14 : 16,
    flexWrap: 'wrap',
    marginHorizontal: screenOrientation === 'landscape' ? 18 : 14,
    marginBottom: 12,
    borderRadius: 24,
    backgroundColor: theme.surfaceStrong,
    borderWidth: 1,
    borderColor: theme.border,
  },
  settingsTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  closeButtonPill: {
    backgroundColor: theme.iconButtonBg,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: theme.iconButtonBorder,
  },
  closeButton: {
    fontSize: 15,
    color: theme.accent,
    fontWeight: '700',
  },
  settingsScroll: {
    flex: 1,
    paddingHorizontal: screenOrientation === 'landscape' ? 18 : 14,
    paddingVertical: screenOrientation === 'landscape' ? 10 : 0,
  },
  settingSection: {
    marginBottom: screenOrientation === 'landscape' ? 18 : 20,
    borderRadius: 24,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 18,
  },
  settingLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.textPrimary,
    marginBottom: 15,
  },
  languageButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: screenOrientation === 'landscape' ? 'flex-start' : 'center',
    gap: screenOrientation === 'landscape' ? 8 : 8,
  },
  languageButton: {
    backgroundColor: theme.surfaceSoft,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 18,
    marginRight: 4,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: theme.border,
  },
  activeLanguageButton: {
    backgroundColor: theme.accentSoft,
    borderColor: theme.accent,
  },
  languageButtonText: {
    color: theme.textPrimary,
    fontWeight: '700',
  },
  activeLanguageButtonText: {
    color: theme.accentStrong,
  },
  clockColorSwatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 4,
    marginBottom: 4,
    borderWidth: 2,
    borderColor: theme.border,
  },
  activeClockColorSwatch: {
    borderWidth: 4,
    borderColor: theme.accent,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  colorButton: {
    width: ((width - 60) / 4) * 0.95,
    height: 72,
    marginBottom: 8,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  activeColorButton: {
    borderWidth: 3,
    borderColor: theme.accent,
    transform: [{ scale: 0.98 }],
  },
  colorButtonText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  intervalButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  intervalButton: {
    backgroundColor: theme.surfaceSoft,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  activeIntervalButton: {
    backgroundColor: theme.accentSoft,
    borderColor: theme.accent,
  },
  intervalButtonText: {
    color: theme.textPrimary,
    fontWeight: '700',
  },
  activeIntervalButtonText: {
    color: theme.accentStrong,
  },
  clockMovementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  clockMovementBox: {
    width: 26,
    height: 26,
    marginRight: 12,
    borderWidth: 2,
    borderColor: theme.accent,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockMovementHint: {
    color: theme.textPrimary,
    fontSize: 13,
    marginTop: 8,
  },
  resetButton: {
    backgroundColor: theme.surfaceSoft,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#D9534F',
    paddingVertical: 14,
    alignItems: 'center',
  },
  resetButtonText: {
    color: '#D9534F',
    fontWeight: '700',
    fontSize: 16,
  },
  nightTimeRows: {
    marginTop: 12,
  },
  nightTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  nightTimeLabel: {
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
    marginRight: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.surfaceSoft,
    borderWidth: 1,
    borderColor: theme.border,
  },
  stepperButtonText: {
    color: theme.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 24,
  },
  stepperValue: {
    color: theme.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    minWidth: 68,
    textAlign: 'center',
  },
  // スライドショー画面のスタイル
  slideshowContainer: {
    flex: 1,
  },
  slideshowTouchArea: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  slideshowAdSlot: {
    width: '100%',
    flexShrink: 0,
    minHeight: 50,
    backgroundColor: theme.surfaceStrong,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  slideshowCloseButton: {
    position: 'absolute',
    top: screenOrientation === 'landscape' ? 20 : 50,
    right: screenOrientation === 'landscape' ? 30 : 20,
    zIndex: 10,
    backgroundColor: theme.closeButtonBg,
    borderRadius: 28,
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  slideshowCloseText: {
    color: theme.closeButtonText,
    fontSize: 26,
    fontWeight: '700',
  },
  slideshowImage: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
  },
  slideshowImageFrame: {
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.26,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 18 },
    elevation: 14,
  },
  slideshowImagePortrait: {
    maxWidth: '95%',
    maxHeight: '85%',
  },
  slideshowImageLandscape: {
    maxWidth: '90%',
    maxHeight: '90%',
  },
  slideshowLeftArea: {
    position: 'absolute',
    left: 0,
    top: screenOrientation === 'landscape' ? 60 : 100,
    bottom: 0,
    width: '50%',
    zIndex: 2,
  },
  slideshowRightArea: {
    position: 'absolute',
    right: 0,
    top: screenOrientation === 'landscape' ? 60 : 100,
    bottom: 0,
    width: '40%',
    zIndex: 2,
  },
  slideshowIndicator: {
    position: 'absolute',
    bottom: screenOrientation === 'landscape' ? 70 : 50,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 15,
    zIndex: 3,
  },
  slideshowIndicatorText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  slideshowHint: {
    position: 'absolute',
    top: 100,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
    paddingVertical: 8,
    zIndex: 3,
  },
  slideshowHintText: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
    opacity: 0.8,
  },
  // 時計・日付オーバーレイのスタイル
  clockSafeArea: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5,
  },
  clockMovementArea: {
    flex: 1,
    marginHorizontal: 16,
    // Keep top positions below the close button, even while controls are visible.
    marginTop: screenOrientation === 'landscape' ? 64 : 96,
    marginBottom: 16,
  },
  clockOverlay: {
    position: 'absolute',
    maxWidth: '90%',
    backgroundColor: theme.overlayStrong,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 22,
    zIndex: 5,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  // Collage: the same plate as the box clock, placed by CollageSlideshow.
  collageClockPlate: {
    position: 'relative',
    maxWidth: '100%',
  },
  clockText: {
    color: '#fff',
    fontSize: (screenOrientation === 'landscape' ? 96 : 108) * (clockDateSize === 'small' ? 0.55 : clockDateSize === 'medium' ? 0.72 : clockDateSize === 'large' ? 1.18 : 1.42),
    fontWeight: '700',
    letterSpacing: 1,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', web: 'monospace' }),
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
  },
  dateText: {
    color: '#fff',
    fontSize: (screenOrientation === 'landscape' ? 54 : 60) * (clockDateSize === 'small' ? 0.52 : clockDateSize === 'medium' ? 0.68 : clockDateSize === 'large' ? 1.05 : 1.30),
    marginTop: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
  },
  // バー型の時計・日付（写真領域の上下に配置）
  slideshowStack: {
    flex: 1,
    width: '100%',
  },
  slideshowPhotoRegion: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  barClockTopSlot: {
    width: '100%',
    paddingTop: screenOrientation === 'landscape' ? 72 : 100,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  barClockBottomSlot: {
    width: '100%',
    paddingBottom: 12,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  barClockPlate: {
    maxWidth: '100%',
    backgroundColor: theme.overlayStrong,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  barClockPlateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  barClockPlateStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  barClockText: {
    fontWeight: '700',
    letterSpacing: 1,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', web: 'monospace' }),
  },
  barClockDate: {
    fontWeight: '600',
  },
  // 警告モーダルのスタイル
  warningOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  warningModal: {
    backgroundColor: '#fff',
    margin: 20,
    padding: 20,
    borderRadius: 15,
    maxWidth: 350,
  },
  warningTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 15,
  },
  warningMessage: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: 20,
  },
  warningButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    borderRadius: 10,
  },
  warningButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  // スライドショーエラー表示のスタイル
  slideshowErrorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  slideshowErrorText: {
    color: theme.textPrimary,
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 20,
  },
  slideshowNextButton: {
    backgroundColor: theme.accent,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 16,
  },
  slideshowNextButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  // 写真情報表示のスタイル
  photoInfo: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    backgroundColor: theme.photoLabelBg,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
  },
  photoInfoText: {
    color: theme.textPrimary,
    fontSize: 11,
    textAlign: 'center',
    fontWeight: '600',
  },
  helpBodyText: {
    color: theme.textSecondary,
    fontSize: 15,
    lineHeight: 24,
    paddingHorizontal: 2,
  },
  aboutCard: {
    backgroundColor: theme.surfaceSoft,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
  },
  aboutTitle: {
    color: theme.textPrimary,
    fontSize: 16,
    marginBottom: 6,
    fontWeight: '700',
  },
  aboutMeta: {
    color: theme.textSecondary,
    fontSize: 14,
  },
  legalContent: {
    padding: 2,
  },
  secondaryActionButton: {
    marginTop: 20,
    paddingVertical: 13,
    paddingHorizontal: 14,
    backgroundColor: theme.surfaceSoft,
    borderRadius: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  secondaryActionButtonText: {
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  });
