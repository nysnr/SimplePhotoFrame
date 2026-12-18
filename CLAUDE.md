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
- `components/UpdatePromptHost.js` と `utils/updateCheck.js` … アップデート案内（次の版で追加予定）。起動時（ATT の画面の後）と24時間ごとに iTunes Lookup API で App Store の版を調べ、新しければ閉じられる案内を出す（「App Store を開く」「あとで」＝3日後にまた出す、「このバージョンはスキップ」）。60秒で自動的に閉じる。強制はしない。入れた版より前の版（1.0.11 など）には届かない。
- `components/CollageSlideshow.js` と `utils/collageLayout.js` … コラージュ表示（有料機能、次の課金版で公開予定）。写真2枚と時計を1画面に並べる。配置の計算は `collageLayout.js`、仕様は `.trae/documents/collage-spec.md`。
- `utils/premium.js` … 有料版かどうか（コラージュ＋広告なし）。RevenueCat をつなぐまでは、ヘルプの開発者用の欄の「Premium (dev)」でだけ解放できる。有料版ではバナーもインタースティシャルも出さない。
- `components/ads/` … `AdBanner.js`（バナー）、`InterstitialManager.js`（インタースティシャル、次の版で有効化。下の「インタースティシャル」参照）
- `config/adsConfig.js` … 広告ユニット ID、本番/テスト切替
- `utils/` … `adRetryPolicy`（No Fill 時の再試行）、`attManager`（ATT の状態）、`devTestAds`（開発者用テスト広告スイッチ）、`useClockMovement`（焼き付き防止の位置移動）、`usePersistedState`（AsyncStorage 保存）など
- `site/` … LP（Vercel、多言語: ルート=英語 / en / ja / es / zh-Hans、全言語で同じデザイン）
- `docs/` … privacy / support / terms
- 仕様書: `.trae/documents/`（時計バー型表示の仕様、収益化最適化プラン、コラージュ表示の仕様 `collage-spec.md` と見本 `collage-preview.html`）

## コマンド

```powershell
npm run test:ad-retry
npm run test:datetime-bar
npm run test:update-check
npm run test:interstitial
npm run test:collage
npx expo start
npx expo install <package>   # npm install ではなくこちらで追加する
```

ビルドは EAS（無料枠は月15回、毎月1日リセット）。枠を節約するため、Windows で開発・push → MacBook M1 で pull して `eas build --local` や Xcode Archive でビルドする運用もある。

## 広告（AdMob + 入札メディエーション）

- AdMob パブリッシャー ID: pub-3457277467592299
- 入札（Bidding）に参加しているネットワーク: AdMob Network、Unity Ads、Liftoff Monetize（1.0.13 で追加）。ウォーターフォールは使わない。
- Unity Ads: iOS Game ID 800395314 / Bidding Placement `BP_Banner_iOS`、`BP_Interstitial_iOS`
  - 入札の収益の支払いは Google 経由なので、Unity の Payments が 0 なのは正常。ただし Unity の公式ドキュメントでは、入札でも Unity のレポートに表示回数・推定収益が出ることがある。Unity のレポートが 0 のままなのは正常とは言えない。
  - **Unity は入札が1件も成立していない（2026-12-14 判明）。** AdMob では 30日間で入札リクエスト 10,675件・マッチ 0件、Unity のダッシュボードでもリクエスト 0件。調査結果は `.trae/documents/unity-bidding-zero-investigation.md`。
  - 入札に必要なもの: AdMob で Ads Data Processing Terms の承認、SDK Bidding と Secure signal sharing を有効化、Unity 側の Mediation Partner を Google (AdMob/Ad Manager) にする、Bidding 専用 Placement ID を使う、AdMob の「米国の州の規制」でデータ処理を制限しない。
- Liftoff Monetize（Vungle）: アダプタ `GoogleMobileAdsMediationVungle`、App ID は `app.config.js` のコメント参照。app-ads.txt に vungle.com を追加済み。
- 新しいネットワークを足すときは、アダプタ、SKAdNetwork ID（`app.config.js`）、`site/app-ads.txt` の3点をそろえる。
- 家庭向けなので広告の上限は `maxAdContentRating: 'PG'`。出会い系・性的・暴力的な広告は除外する。
- AdMob の「ブロックのコントロール」は、入札の広告ソースごとにオン・オフがある。2026-12-14 に Unity Ads と Liftoff Monetize の両方をオンにした（それまではオフで、AdMob でブロックしたカテゴリが外部ネットワークに効いていなかった）。新しいネットワークを足したら、これもオンにする。
- 自己トラフィックに注意。AdMob のテストデバイス設定は AdMob Network にしか効かず、Unity / Liftoff は本番広告を出してしまう。自分の端末では、ヘルプ画面の「バージョン」を4秒以内に7回タップして開発者用テスト広告スイッチをオンにする（その端末だけ Google のデモ広告ユニットになる）。

## 状況（2026-12-14 時点）

- 1.0.14（ビルド53）を 2026-12-15 に審査へ提出（手動リリース。承認後に自分で公開する）。TestFlight で「Ads SDK: done」、Mobile Ads・Unity・Vungle の3つが Ready を確認済み。新機能の文章は `release-notes/1.0.14.md`。
- 1.0.14 の修正: 広告 SDK の初期化が一度も動いていなかった不具合を修正。`mod.default?.mobileAds` を探していたが、react-native-google-mobile-ads 16.x の書き出しは `default` と `MobileAds` だけなので、`initialize()` も `setRequestConfiguration()` も呼ばれていなかった（Ad Inspector の Adapters が「No Adapters Found」になる原因）。初期化は `utils/mobileAdsInit.js` に移し、バナーは初期化の完了を待ってから読み込む。ヘルプの「バージョン」を7回タップすると、開発者用の欄（初期化結果、アダプタごとの状態、Ad Inspector を開くボタン）が出る。
  - 次の版で修正（PR #8）: 1.0.14 では広告の初期化が ATT の画面の流れの後に始まるため、説明画面や設定への案内画面で誰もボタンを押さないと、その起動中はバナーが1件もリクエストしない。次の版では ATT の画面を最大15秒（`ATT_WAIT_FOR_ADS_MS`）だけ待って初期化を始める。2026-12-18 の AdMob では 1.0.14 もリクエスト 11件・マッチ率 100% で、全面的には止まっていない。
  - 既知の不具合（次の版で直す）: 開発者用の欄の「Open Ad Inspector」は、ヘルプ画面（Modal）の裏に出ようとして表示されない。2回目は「already open」（エラー17）。当面はアプリを完全に終了し、最初の画面で AdMob 管理画面のジェスチャーで開く。
- 年齢区分の新しい質問（位置情報の共有など、期限 2027-01-15）は、1.0.14 の公開後に回答する（答えは「いいえ」、ほかは今のまま）。
- 1.0.14 の新機能: 時計・日付の「数字のスタイル」に「7セグメント」を追加（`components/SevenSegmentDisplay.js`、`utils/sevenSegment.js`）。ボックス型・バー型のどちらでも使える。7セグメントのときは、日付を端末の言語にかかわらず英語表記（`12-16-2026 WED` の形、曜日は3文字で、14セグメント表示）にする。桁はすべて同じ幅で、秒や日付が変わっても表示の幅は変わらない。
- 1.0.14 の新機能: 時計・日付の文字色を選べる（自動＋LED風の鮮やかな8色（赤・オレンジ・黄・緑・シアン・青・紫・ピンク）、`CLOCK_TEXT_COLORS`）。初期値「自動」は従来どおり（ボックス型は白、バー型はマットに合わせて白か黒）。標準・7セグメントの両方に効く。

- 1.0.13 を App Store で公開済み。内容: 写真の切り替え効果、日付の表示形式「月日と曜日のみ」（初期値は年あり）、ATT の説明画面、Liftoff Monetize の追加、Unity 推奨の SKAdNetwork ID 76件、開発者用テスト広告スイッチ。
- LP の「今回の新機能」を 1.0.13 に更新し、その下に「これまでのアップデート」（1.0.12・1.0.11 の要約）を追加した。次の版を出すときは、今の版をこの一覧の先頭に移して1行に要約する。
- 広告の分析（2026-12-14、AdMob の直近30日）:
  - 全体: リクエスト 16,918件、マッチ率 7.09%、表示 1,086回。
  - 版ごとのマッチ率: 1.0.11 が 3.99%、1.0.12 が 55.8%、1.0.13 が 22.7%。
  - 1.0.11 のリクエスト（約1.5万件、ほぼ日本）は、自動アップデートをオフにした日本の一般利用者の端末1台と考えられる。開発者の端末ではない（開発者の2台は 1.0.12 と 1.0.13）。表示回数の約半分を占める大事な利用者なので、止めずにそのままにする。広告の状態は、AdMob のレポートを「アプリのバージョン 1.0.12 以降」に絞って判断する。
  - 1.0.13 のマッチ率が低いのは、主にコロンビアのリクエスト。日本は 100%。
  - Liftoff は 458件中2件がマッチ。
- Unity の入札 0件の調査（2026-12-14、詳細は `.trae/documents/unity-bidding-zero-investigation.md`）:
  - 確認済みで問題なし: AdMob 側（パートナーシップ有効、マッピング、セキュアシグナル共有＝許可済み、米国の州の規制）、Unity 側（App Store ID のひもづけ、Game ID、プレースメント Active、一般向け、app-ads.txt）、ビルド（1.0.13 に GMA 13.5.0 / Unity アダプタ 4.22.0.0 / UnityAds 4.22.0 が入っている）。
  - 気になる点: Unity の組織設定の Developer ID が空欄。Unity に「SKAdNetwork ID が不足」の警告が出ている。
  - 原因の候補: (1) アプリ内で Unity の初期化か入札トークン作成が失敗、(2) Unity が不正判定などで配信を止めている、(3) Unity の広告主が入札しない。ちょうど0件なので (1)(2) が有力。
  - 次の確認: AdMob のレポートで Unity の「オークションの入札数」を見る。Unity サポートに問い合わせる（文案は未送信）。
  - 次の版（1.0.14）に入れる候補: `mobileAds().initialize()` の結果（アダプタごとの状態）を開発者用画面に表示、Ad Inspector を開くボタン、バナーの読み込みエラー表示、GMA を 13.13 以降に上げる、アダプタのバージョンを固定（CocoaPods は 2026-12-02 から新しいアダプタが出ない）。
- App Store Connect（12/8〜12/12）: 新規ダウンロードは1日あたり約3件。中国の割合が増えている（12/8 以降は 15件中8件）。流入はほぼ検索から。
- EU のデジタルサービス法（DSA）: トレーダーステータスが未申告のため、EU 27か国では現在「販売不可」。住所を公開したくないので、当面は EU を配信から外し「トレーダーではない」と申告する方針（Simple-StopWatch の審査提出時にあわせて行う）。法人化できたらトレーダーとして申告し直す。
- App Store Connect の「有料アプリ契約」は未締結（IAP を始めるなら必要）。年齢区分の新しい質問は 2027-01-15 までに回答が必要。
- インタースティシャル（画面全体の広告）: 次の版で有効化（PR、ブランチ feat/interstitial）。1.0.9 で本番に出したが、1.0.10 で「作り直しが必要」として止めていた（失敗の詳しい原因は記録なし）。
  - **絶対のルール: スライドショー中には出さない**（ユーザーの要望）。出すのは、ユーザーが設定・ヘルプを閉じたとき、スライドショーを止めたときだけ。タイマーでは出さない。
  - 守り: 読み込みを待たない（読み込み済みのときだけ出す）。表示の直前に App.js の画面ガード（スライドショー中・開始中でない、設定・ヘルプが閉じている）、アプリが前面、ATT・アップデート案内が出ていないことを確かめる。スライドショーを始めると、予約中の表示を取り消す。
  - 回数: 5分以上あけ、1日3回まで。最初の起動（この機能が入った版に更新した直後も含む）では出さない。回数は端末に保存（`utils/interstitialPolicy.js`）。
  - 開発者用テスト広告スイッチがオンの端末では Google のデモ広告。オン・オフは app.json の `extra.enableInterstitial`（TestFlight プロファイルは環境変数で true、テスト広告）。
  - AdMob の「Interstitial iOS Mediation」（広告ユニット「設定画面閉じ時 インタースティシャル」）の入札は AdMob Network と Unity だけ。Liftoff は入っていない（2026-12-18 確認）。足すには Liftoff 側でインタースティシャルのプレースメントを作り、AdMob で広告ソースを追加する。
- 収益化の今後: 買い切りの IAP（既存機能は制限せず、プレミアム機能を追加する形）を検討中。
  - **課金版に入れること（2026-12-18 ユーザー決定）: 広告が出せないときの「自前のお知らせ」。** Claude は、課金（IAP・RevenueCat・有料アプリ契約など）の設計や実装の話が始まったら、言われなくてもこの件を持ち出す。
    - 中身: オフラインのときや広告が読み込めないときに、バナーの枠に「アプリの応援のお願い」などを表示し、課金ページへ誘導する。
    - 理由: 2026-12-18 の分析で、1.0.9 の端末は ASC のセッションが30日で37回（全版で最多）あるのに、AdMob のリクエストは0件だった（全期間では 14,310件あった）。オフラインか広告ブロックの状態で使われている可能性が高い。こういう端末には広告もアップデート案内も届かない。買い切りの課金なら、購入時に一度つながればよい。
    - 課金が始まる前に入れても誘導先がなく効果が薄いので、課金とセットで出す。

## 作業ルール

- 新機能は main を最新にしてから作業ブランチで開発する。
- 仕様書など重要な文書はリポジトリにコミットして残す。
- 本番リリース前に TestFlight で検証する（AdMob の「テストアプリ（ベータ版）」機能を使う）。
- 設定変更は可能ならアプリの再ビルドではなく管理画面側（AdMob など）で行う。
- 短期間に何度も更新版を出さない。修正はまとめてからリリースする。
- LP は main に入ると Vercel で本番公開される。アプリの公開前に新機能を LP に載せない。
