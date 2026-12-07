# SimplePhotoFrame（PhotoFrameNew）

古い iPad / iPhone をフォトフレームとして使う iOS アプリ。Expo（SDK 54）/ React Native。
2026-12-07 に Trae から Claude Code へ移行した。それ以前の経緯は Trae のメモリから要点だけをここに移している。

## 基本情報

- App Store ID: 6792314431 / GitHub: nysnr/SimplePhotoFrame
- 現行バージョン: 1.0.12（リリースノートは `release-notes/`）
- 対応 OS の下限: iOS 15.1（iOS 12 以前の対応は現実的でないと判断済み）
- Expo CNG 構成。`ios/` はコミットしない。ネイティブ設定は `app.config.js` と config plugin で行う。
- `.env` に秘密情報がある。中身を表示・コミットしない。

## 構成

- `App.js` … 画面と設定のほぼすべて（スライドショー、時計・日付表示、設定、ヘルプ）
- `components/ads/` … `AdBanner.js`（バナー）、`InterstitialManager.js`（インタースティシャル、未有効）
- `config/adsConfig.js` … 広告ユニット ID、本番/テスト切替
- `utils/` … `adRetryPolicy`（No Fill 時の再試行）、`attManager`（ATT 許可）、`useClockMovement`（焼き付き防止の位置移動）、`usePersistedState`（AsyncStorage 保存）など
- `site/` … LP（Vercel、多言語: en / ja / es / zh-Hans、全言語で同じデザイン）
- `docs/` … privacy / support / terms
- 仕様書: `.trae/documents/`（時計バー型表示の仕様、収益化最適化プラン）

## コマンド

```powershell
npm run test:ad-retry
npm run test:datetime-bar
npx expo start
npx expo install <package>   # npm install ではなくこちらで追加する
```

ビルドは EAS（無料枠は月15回、毎月1日リセット）。枠を節約するため、Windows で開発・push → MacBook M1 で pull して `eas build --local` や Xcode Archive でビルドする運用もある。

## 広告（AdMob + Unity Ads メディエーション）

- AdMob パブリッシャー ID: pub-3457277467592299
- Unity Ads iOS Game ID: 800395314 / Bidding Placement: `BP_Banner_iOS`、`BP_Interstitial_iOS`
- Unity Ads は入札（Bidding）のみ。同じネットワークでウォーターフォールとの併用はしない。
- 入札の収益は Google 側で計上されるため、Unity ダッシュボードでリクエスト・収益が 0 表示なのは正常。
- 入札に必要なもの: AdMob で Ads Data Processing Terms の承認、SDK Bidding と Secure signal sharing を有効化、Unity 側の Mediation Partner を Google (AdMob/Ad Manager) にする、Bidding 専用 Placement ID を使う。
- 家庭向けなので広告の上限は `maxAdContentRating: 'PG'`。出会い系・性的・暴力的な広告は除外する。
- 自己トラフィックに注意。本番広告での実機確認は短時間にし、常用端末ではテスト ID か広告無効で使う。

## 進行中の課題（2026-12-07 時点）

1. **1.0.12 以降、広告のマッチ率が低い**（約 0.28〜5.5%）。
   - 済: app-ads.txt に不足エントリ追加（853ca50）、SKAdNetwork ID 76件を `app.config.js` に追加（341646d、次のビルドで反映）。
   - 済: AdMob で Unity Ads のパートナーシップ有効、直近7日で 468 表示 / $0.08 を確認。
   - 済（2026-12-07）: AdMob「Banner iOS Mediation」（ID 6244540939）の入札に Unity Ads があり、パートナーシップは有効。マッピングは Game ID 800395314 / Placement ID `BP_Banner_iOS` で正しい。ウォーターフォールは空。直近7日 519 表示 / $0.07。
   - 「Interstitial iOS Mediation」は 0 表示（インタースティシャルはアプリ側で未有効のため想定どおり）。
   - 設定面の確認は完了。改善は v1.0.13（SKAdNetwork ID 反映）のリリース後に AdMob のマッチ率で判断する。
2. **v1.0.13 のビルド準備**（SKAdNetwork ID の反映）。頻繁な更新は避け、修正をまとめてから出す。
3. 収益化の今後: AdMob 広告に加え、買い切りの IAP（既存機能は制限せず、プレミアム機能を追加する形）を検討中。インタースティシャルはバナーより後回し。

## 作業ルール

- 新機能は main を最新にしてから作業ブランチで開発する。
- 仕様書など重要な文書はリポジトリにコミットして残す。
- 本番リリース前に TestFlight で検証する（AdMob の「テストアプリ（ベータ版）」機能を使う）。
- 設定変更は可能ならアプリの再ビルドではなく管理画面側（AdMob など）で行う。
