# SimplePhotoFrame（PhotoFrameNew）

古い iPad / iPhone をフォトフレームとして使う iOS アプリ。Expo（SDK 54）/ React Native。
2026-12-07 に Trae から Claude Code へ移行した。それ以前の経緯は Trae のメモリから要点だけをここに移している。

## 基本情報

- App Store ID: 6792314431 / GitHub: nysnr/SimplePhotoFrame
- 現行バージョン: 1.0.13（App Store 公開済み）。リリースノートは `release-notes/<版>.md`（App Store の「新機能」文案を4言語で）。
- 対応 OS の下限: iOS 15.1（iOS 12 以前の対応は現実的でないと判断済み）。iOS 15.1 に上げられない古い iPad 向けには、別プロジェクトの Web 版（SimplePhotoFrame Web）を LP から案内している。
- Expo CNG 構成。`ios/` はコミットしない。ネイティブ設定は `app.config.js` と config plugin で行う。
- `.env` に秘密情報がある。中身を表示・コミットしない。

## 構成

- `App.js` … 画面と設定のほぼすべて（スライドショー、時計・日付表示、設定、ヘルプ）
- `components/SlideshowPhoto.js` … 写真の切り替え効果（なし／フェード／スライド／ズーム）。次の写真の読み込みを待ち、前の写真を残して空白のちらつきを防ぐ。
- `components/AttPromptHost.js` … ATT（トラッキング許可）の説明画面と、拒否時に設定へ案内する画面（4言語）
- `components/ads/` … `AdBanner.js`（バナー）、`InterstitialManager.js`（インタースティシャル、未有効）
- `config/adsConfig.js` … 広告ユニット ID、本番/テスト切替
- `utils/` … `adRetryPolicy`（No Fill 時の再試行）、`attManager`（ATT の状態）、`devTestAds`（開発者用テスト広告スイッチ）、`useClockMovement`（焼き付き防止の位置移動）、`usePersistedState`（AsyncStorage 保存）など
- `site/` … LP（Vercel、多言語: ルート=英語 / en / ja / es / zh-Hans、全言語で同じデザイン）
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

## 広告（AdMob + 入札メディエーション）

- AdMob パブリッシャー ID: pub-3457277467592299
- 入札（Bidding）に参加しているネットワーク: AdMob Network、Unity Ads、Liftoff Monetize（1.0.13 で追加）。ウォーターフォールは使わない。
- Unity Ads: iOS Game ID 800395314 / Bidding Placement `BP_Banner_iOS`、`BP_Interstitial_iOS`
  - 入札の収益は Google 側で計上されるため、Unity ダッシュボードでリクエスト・収益が 0 表示なのは正常。
  - 入札に必要なもの: AdMob で Ads Data Processing Terms の承認、SDK Bidding と Secure signal sharing を有効化、Unity 側の Mediation Partner を Google (AdMob/Ad Manager) にする、Bidding 専用 Placement ID を使う。
- Liftoff Monetize（Vungle）: アダプタ `GoogleMobileAdsMediationVungle`、App ID は `app.config.js` のコメント参照。app-ads.txt に vungle.com を追加済み。
- 新しいネットワークを足すときは、アダプタ、SKAdNetwork ID（`app.config.js`）、`site/app-ads.txt` の3点をそろえる。
- 家庭向けなので広告の上限は `maxAdContentRating: 'PG'`。出会い系・性的・暴力的な広告は除外する。
- 自己トラフィックに注意。AdMob のテストデバイス設定は AdMob Network にしか効かず、Unity / Liftoff は本番広告を出してしまう。自分の端末では、ヘルプ画面の「バージョン」を4秒以内に7回タップして開発者用テスト広告スイッチをオンにする（その端末だけ Google のデモ広告ユニットになる）。

## 状況（2026-12-09 時点）

- 1.0.13 を App Store で公開済み。内容: 写真の切り替え効果、日付の表示形式「月日と曜日のみ」（初期値は年あり）、ATT の説明画面、Liftoff Monetize の追加、Unity 推奨の SKAdNetwork ID 76件、開発者用テスト広告スイッチ。
- LP の「今回の新機能」を 1.0.13 に更新し、その下に「これまでのアップデート」（1.0.12・1.0.11 の要約）を追加した。次の版を出すときは、今の版をこの一覧の先頭に移して1行に要約する。
- 広告のマッチ率が低い問題（1.0.12 時点で約 0.28〜5.5%）: AdMob 側の設定は 2026-12-07 に確認済み（「Banner iOS Mediation」で Unity のマッピングは `BP_Banner_iOS` で正しい）。1.0.13 で SKAdNetwork ID と Liftoff が入ったので、公開後のマッチ率・eCPM を AdMob のレポートで見て判断する。
- インタースティシャル（「Interstitial iOS Mediation」）はアプリ側で未有効。バナーの後に取り組む。
- 収益化の今後: 買い切りの IAP（既存機能は制限せず、プレミアム機能を追加する形）を検討中。

## 作業ルール

- 新機能は main を最新にしてから作業ブランチで開発する。
- 仕様書など重要な文書はリポジトリにコミットして残す。
- 本番リリース前に TestFlight で検証する（AdMob の「テストアプリ（ベータ版）」機能を使う）。
- 設定変更は可能ならアプリの再ビルドではなく管理画面側（AdMob など）で行う。
- 短期間に何度も更新版を出さない。修正はまとめてからリリースする。
- LP は main に入ると Vercel で本番公開される。アプリの公開前に新機能を LP に載せない。
