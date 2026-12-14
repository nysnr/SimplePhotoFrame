# Unity 入札0件の原因を3つに絞る

調査日: 2026-12-14 / 対象: SimplePhotoFrame（iOS）、AdMob 入札メディエーションの Unity Ads（バナー）

**結論から言うと、今回の「AdMob では入札リクエスト 10,675 件、マッチ 0 件。Unity の管理画面ではリクエスト 0 件」は、管理画面の設定ミスでは説明できません。** AdMob と Unity の両方の設定は、公式手順の必須項目をほぼすべて満たしていることを確認済みです。「Unity 側が 0 なのは正常か」への答えは「半分だけ正常」です。入札の収益は Google から支払われるので、Unity の支払い画面が 0 なのは正常です。ただし Unity の公式資料には、入札の表示回数や推定収益が Unity のレポートにも出ることがある、と書かれています。今回は表示が 0 件なので、Unity 側も 0 で矛盾はありません。でも「Unity 側が 0 だから問題ない」とは言えません。残る原因の候補は3つです。(1) アプリの中で Unity の SDK が正しく起動せず、入札に必要な情報（トークン）を作れていない。(2) Unity 側でこのアプリの配信が止められている、または入札の対象から外されている。(3) Unity の広告主がこのアプリのバナーをほとんど欲しがっていない。ただし 10,675 回中ちょうど 0 回という数字は、(3) だけでは説明しにくいです。(1) か (2) の「どこかで止まっている」問題の可能性が高いと考えます。Mac がなくても、AdMob レポートの別の指標、Unity 管理画面の配信状態、Ad Inspector（AdMob の診断画面）でかなり絞り込めます。次の版には「原因が見える仕組み」と SDK の更新を入れ、Unity サポートには Unity 側でしか見えない情報を聞くのがよいでしょう。

## 公式手順の必須項目は、両方の管理画面でほぼすべて満たしている

まず「設定の抜け」を消しておきます。Unity の公式資料が挙げる入札の前提条件は、次のとおりです。Unity Ads SDK 4.11.3 以上、Google Mobile Ads SDK（以下 GMA）iOS 11.5.0 以上、アダプタ 4.11.3.1 以上、Mediation Partner を Google にすること、入札専用の Placement ID を使うこと。さらに **安全なシグナル共有（secure signal sharing）と SDK Bidding が両方オンでないと Unity は入札しない**、米国州の個人データ処理もオンにしておく、とあります（[Unity: Bidding in Google](https://docs.unity.com/en-us/grow/dashboard/bidding/google)）。シグナルとは、入札のときに SDK が集めて送る端末側の情報のことです。

1.0.13（ビルド 52）の EAS ビルドログで、入っている SDK を確認しました。GMA 13.5.0、Unity アダプタ 4.22.0.0、UnityAds 4.22.0 です。どれも最低条件を大きく上回っています。AdMob 側も確認済みです。パートナー契約は有効、Game ID 800395314 と `BP_Banner_iOS` / `BP_Interstitial_iOS` の対応付け（マッピング）は正しく、「非パーソナライズ・制限付きリクエストでも安全なシグナルを共有」は許可、米国州の設定は「有効な広告パートナー（352）」を使っています。Unity 側も、App Store ID 6792314431 との紐付け、両プレースメントが Active、一般向け（子ども向けではない）、app-ads.txt は最新でした。

これで、調査メモで「一番怪しい」としていた候補の多くが消えます。特に大きいのが **非パーソナライズ（npa=1）のリクエストにシグナルが付かない問題** です。このアプリは ATT（トラッキング許可）が拒否されると `requestNonPersonalizedAdsOnly` を送ります。AdMob では、この設定がオフだと非パーソナライズのリクエストにシグナルが付きません（[AdMob ヘルプ: 安全なシグナル](https://support.google.com/admob/answer/11556288?hl=en)）。でも今回は許可済みなので、原因ではありません。さらに Unity の資料には、マッピングがずれたリクエストでも Unity は無視せず「Automatic_Banner」として埋める、と書かれています（[Unity: Bidding in Google](https://docs.unity.com/en-us/grow/dashboard/bidding/google)）。つまり **リクエストが Unity に届いていれば、マッピングのずれだけで完全な 0 にはなりにくい** ということです。

一つだけ確認できていない項目があります。**Unity 側の「Mediation Partner = Google」の設定欄が、見た画面では見つかりませんでした。** 公式資料は「プロジェクトの Settings で Mediation Partner を Google (AdMob/Ad Manager) にする」と書いています（[Unity: Google での入札](https://docs.unity.com/en-us/monetization/bidding/in-app-bidding/google)）。画面が変わって欄がなくなったのか、別の場所にあるのかは分かりません。これは Unity サポートに確かめるべき点です。なお、組織の「Developer ID」が空なのは、入札の条件として書かれた資料が見つかりませんでした。API キーや Organization core ID も、ウォーターフォールの最適化やレポート用で、入札には不要と Google は書いています（[Google: Unity 連携（Android）](https://developers.google.com/admob/android/mediation/unity?hl=en)）。

## 「Unity 側 0 件」は届いていない証拠にも、届いている証拠にもならない

CLAUDE.md には「Unity ダッシュボードでリクエスト・収益が 0 表示なのは正常」とあります。これは **支払いについては正しい** です。入札の収益は Google が払い、Unity の支払いには含まれません（[Unity: Bidding in Google](https://docs.unity.com/en-us/grow/dashboard/bidding/google)）。一方で、同じページには「Unity のレポートには、この入札トラフィックの表示回数と推定収益が出ることがある」とも書かれています。なので、入札が正常に動き始めれば、Unity 側にも表示回数が出てくるはずです。CLAUDE.md の書き方は、「支払いは 0 で正常。ただし表示回数は Unity 側にも出ることがある」と直しておくとよいでしょう。

難しいのは「リクエスト」の数え方です。Unity が、入札しなかった問い合わせを「リクエスト」に数えるかどうかは、公式資料に書かれていません。Unity の SDK が広告を読み込みに行くのは入札に勝ったあとなので、負け続けていれば Unity 側のリクエストも 0 のまま、という可能性があります（これは推測です）。逆に、AdMob の「入札リクエスト」は「入札ソースに送ったリクエストの数」としか定義されていません（[AdMob ヘルプ: レポート指標](https://support.google.com/admob/answer/10979428?hl=en)）。シグナルが空のまま数えられているのかどうかも分かりません。つまり **10,675 件という数字は「AdMob が Unity を入札に呼ぼうとした回数」であって、「Unity がちゃんと受け取った回数」ではありません。**

同じ症状の報告は、ほかにもあります。2026年8月ごろの AdMob コミュニティでは、AdMob 側でバナーのリクエストが 14,000 件以上あるのに、Unity 側の本番リクエストは約5件だけ、という報告がありました。解決策は書かれていません（[AdMob コミュニティ](https://support.google.com/admob/thread/457617567/unity-ads-mediation-receives-almost-no-production-requests-while-admob-mediation-reports-thousands-o?hl=en)）。2026年11月には、ある iOS ゲームだけで Unity が AdMob の入札に応答しなくなった、という報告がありました。同じ設定のほかのゲームは正常で、サポートは12日間返事がなかったそうです（[Unity Discussions](https://discussions.unity.com/t/unity-ads-stopped-responding-to-admob-bidding-requests-on-ios-no-support-response-for-12-days/1741605)）。2024年には、LevelPlay で Unity への入札リクエストが100万件以上あるのに Unity 側は 0 件、という例もあり、返信では設定の問題を疑ってサポートに回していました（[Unity Discussions](https://discussions.unity.com/t/ad-requests-not-getting-recorded-in-unity/950371)）。どの例も公開された解決策はありません。**「設定は正しいのに Unity だけ 0」は珍しくない症状ですが、決まった直し方はない** というのが現状です。

## 残る原因は3つ、本命はアプリ内の起動失敗と Unity 側の配信停止

**候補1: アプリの中で Unity の SDK が起動していない、またはトークンが空。** 入札では、Unity の SDK がアプリの中で起動し、「入札トークン」（この端末で入札するための鍵のようなデータ）を作って AdMob に渡します。起動に失敗するとトークンができず、Unity は入札できません。アダプタ 4.20.0.0 以降は、トークンが空だとエラー 112 で失敗する仕組みになっています（[Google: Unity 連携（iOS）](https://developers.google.com/admob/ios/mediation/unity)）。問題は、**このアプリは `mobileAds().initialize()` の結果を捨てているので、Unity が起動できたかどうかを今は誰も見ていない** ことです。もう一つ気になる点もあります。アダプタ 4.22.0.0 は GMA 13.13.0 との組み合わせで作られ、テストされています。でもアプリに入っているのは 13.5.0 です（[Unity アダプタ変更履歴](https://raw.githubusercontent.com/googleads/googleads-mobile-ios-mediation/main/adapters/Unity/CHANGELOG.md)）。依存関係のルール（`~>13.3`）上は組み合わせてよいことになっていますし、同じ条件の Liftoff は動いています。なので「GMA が古いから全部壊れている」わけではありません。ただ、4.22.0.0 では「シグナルを集める前に情報を書き込む」という変更が入っています。Unity だけがこの組み合わせでうまく動かない可能性は残ります（裏付けはありません）。

**候補2: Unity 側でこのアプリの配信が止まっている、または入札の対象外になっている。** Unity は不正なトラフィックを自動で見張っていて、違反があると判断するとプロジェクト単位で広告配信を止めます（[Unity サポート](https://support.unity.com/hc/en-us/articles/217262566-Why-don-t-I-see-ads-in-my-game)）。止まる例として公式 FAQ に挙がっているのが「特定のユーザー群で異常に続く広告の利用パターン」と「本番広告でのテスト」です（[Unity Ads FAQ](https://docs.unity.com/en-us/grow/ads/references/faq)）。このアプリには当てはまりそうな事情が2つあります。開発者用テスト広告スイッチができる前は、自分の端末で本番の Unity 広告が出ていたこと。そしてフォトフレームとして24時間つけっぱなしで、同じ端末がバナーを延々と表示し続けること。2022年には、AdMob 経由の Unity の配信率が一晩で 0 になり、原因はこの配信停止だった、という例もあります（[Unity Discussions](https://discussions.unity.com/t/unity-ads-stopped-serving-ads-all-of-a-sudden-fill-rate-dropped-to-0/875485)）。配信が止まると、プロジェクト設定に「Ad delivery disabled（広告配信が無効）」と表示されます（[Unity Discussions](https://discussions.unity.com/t/unity-ads-operate-dashboard-ad-delivery-disabled-and-cant-enable-anymore/874385)）。今回見た画面では「Ad delivery」の欄が見つかっていないので、まだ白とも黒とも言えません。

**候補3: そもそも Unity の広告主が、このバナーにほぼ入札しない。** Unity の広告主の多くは、ゲームのインストールを増やしたいゲーム会社です。フォーラムでは「アプリでも使えるが、ゲームの方が成果が出やすい」（[Unity Discussions](https://discussions.unity.com/t/unity-ads-in-non-unity-game/627257)）、「バナーの在庫は主に Tier 1 の国（米国など広告単価の高い国）向けで、それ以外は少ない」（[Unity Discussions](https://discussions.unity.com/t/no-fill-for-banner-ads/870375)）という声があります。これらは公式発表ではありません。Unity 自身も、広告の在庫は地域のキャンペーンの数次第だと書いています（[Unity Ads FAQ](https://docs.unity.com/en-us/grow/ads/references/faq)）。このアプリの利用者は日本・中国・コロンビアが中心で、ATT を拒否する人が多く、ゲームではなく、つけっぱなしの端末です。広告主から見て「インストールしてくれそうな人」には見えにくいでしょう。さらに今回 AdMob のブロック設定をオンにし、上限を PG にしているので、入札できる広告はもう少し減ります（[AdMob ヘルプ: マッチ率が低い](https://support.google.com/admob/answer/9655701?hl=en-GB)）。ただ、Liftoff は 458 件中 2 件（約 0.4%）マッチしています。同じ割合なら、Unity でも 10,675 件で数十件くらいは勝っていてもおかしくありません。**需要の弱さは「入札が少ない」理由にはなりますが、「ちょうど 0」の理由としては弱いです。**

「SKAdNetwork ID が足りない」という Unity の警告も、0 の直接の原因ではなさそうです。SKAdNetwork ID は、ATT を拒否した人の広告効果を Apple の仕組みで測るための ID です。Unity は、この ID があると広告主が「安心して入札できる」と説明しています（[Unity: ネットワーク ID の設定](https://docs.unity.com/en-us/monetization/privacy/ios14/configure-ad-network-ids)）。足りなければ入札額は下がりますが、完全な 0 にするという資料は見つかりませんでした。1.0.13 で推奨の 76 件を入れたあとも警告が消えないのは、Unity 側にトラフィックがほとんど届いておらず、警告が更新されていないだけかもしれません。

## Mac がなくても、今日から確かめられること

下の表は、上から順にやるのがおすすめです。どれも Windows とブラウザ、それに手元の iPhone / iPad だけでできます。

| 順 | どこで | 何を見るか | 結果の読み方 |
|---|---|---|---|
| 1 | AdMob レポート（メディエーション、Unity Ads 入札） | 「入札リクエスト」に加えて「オークションでの入札数（Bids in auction）」「落札数（Winning bids）」 | 入札数が 0 なら、Unity は一度も入札していない（起動・トークン・配信停止の問題）。入札はあるのに落札が 0 なら、値段や競争で負けている（需要の問題）|
| 2 | Unity 管理画面のプロジェクト設定 | 「Ad delivery（広告配信）」が有効か、「Publisher Fraud Appeal（不正判定への異議申し立て）」の表示がないか、Mediation Partner の欄があるか | 「Ad delivery disabled」なら候補2で決まり。異議申し立ては1週間以上かかる（[Unity サポート](https://support.unity.com/hc/en-us/articles/14315075759636-How-do-I-appeal-if-my-organization-is-blocked-for-a-violation-of-Unity-s-Terms-of-Service)）|
| 3 | Unity 管理画面 > Missing SKAdNetwork IDs | 「足りない ID をコピー」で一覧を出し、`app.config.js` と見比べる | 1.0.13 に入っていれば、警告は古い情報。入っていなければ次の版で足す |
| 4 | AdMob の設定 > テストデバイス | 自分の端末をテストデバイスに登録し、Ad Inspector を開く操作（シェイクなど）を設定する | アプリを作り直さなくても、App Store 版で Ad Inspector を開ける（[invertase: Ad Inspector](https://docs.page/invertase/react-native-google-mobile-ads/ad-inspector)）|
| 5 | 端末の Ad Inspector | アダプタの初期化状態の一覧と、直前のリクエストで Unity Ads（Bidding）がどうなったか。「単一の広告ソースのテスト」で Unity Ads（Bidding）だけを試す | 下のエラーコード表で判定する |

Ad Inspector を使うときは、**開発者用テスト広告スイッチをオフにしてください。** オンのままだと Google のデモ広告ユニットに切り替わり、そこには Unity のマッピングがないので、何も分かりません。Ad Inspector に出る主なエラーコードの意味は次のとおりです（[Google: Unity 連携（iOS）](https://developers.google.com/admob/ios/mediation/unity)）。

| コード | 意味 | 当てはまる候補 |
|---|---|---|
| 101 | Game ID / Placement ID の設定がない、または不正 | 設定（確認済みなので出ないはず）|
| 110 | Unity SDK の初期化エラー | 候補1 |
| 112 | 入札トークンが空 | 候補1 |
| 107 | プレースメントが無効 | 候補2 |
| エラーなしで「広告なし」 | リクエストは届いたが入札がない | 候補2 または 3 |

Unity の行が初期化一覧にそもそも出てこなければ、アダプタがアプリに組み込まれていません。ただしビルドログでは組み込まれていることを確認済みなので、その可能性は低いです。

## 次の版に入れるのは「原因が見える仕組み」と SDK の更新

次の版は、まず「Unity がアプリの中でどうなっているか」が見えるようにするのが一番大事です。`utils/attManager.js` で `await mobileAds().initialize()` の戻り値を保存し、ヘルプ画面の開発者エリア（バージョンを7回タップで出る場所）に表示します。戻り値はアダプタごとの `{ name, state, description }` の一覧で、`state` が 1 なら Ready（準備完了）、0 なら NotReady（未完了）です。同じエリアに `mobileAds().openAdInspector()` を呼ぶボタンと、バナー読み込み失敗時のエラーコード・メッセージも表示します。これで、次に同じ問題が起きたときも自分の端末ですぐ確かめられます。Google の入札トラブルシューティングも、広告を読み込む前にアダプタが READY か確認するよう勧めています（[Google: 入札のトラブルシューティング](https://developers.google.com/admob/ios/troubleshoot-bidding)）。

SDK の更新も入れます。GMA を 13.13.0 以上に上げると、アダプタ 4.22.0.0 がテストされた組み合わせと同じになります。方法は、react-native-google-mobile-ads を新しい GMA を使う版に上げるか、Podfile の `$RNGoogleMobileAdsSDKVersion` で指定するかです。あわせて、`app.config.js` の `extraPods` にアダプタのバージョンを固定で書きます。今はバージョン指定がないので、ビルドのたびに入る版が変わる可能性があります。注意点として、CocoaPods の公開リポジトリは 2026-12-02 に読み取り専用になりました。UnityAds 4.22 より新しい版は Swift Package Manager でしか配布されず、Google も新しいアダプタを CocoaPods に出さないと案内しています（[Google: Unity 連携（iOS）](https://developers.google.com/admob/ios/mediation/unity)）。Unity アダプタは 4.22 系が CocoaPods で取れる最後の版になる見込みなので、今のうちに固定しておく意味があります。

余裕があれば、テスト用の広告ユニットを1つ作り、アダプティブバナーではなく固定サイズ 320x50 で読み込む比較もできます。入札ではアダプタはバナーのサイズを確認しませんが（[Google: Unity 連携（iOS）](https://developers.google.com/admob/ios/mediation/unity)）、iPad の横長バナーを Unity の広告主がどれだけ欲しがるかは分かりません。ATT 拒否時に npa=1 を送る今の作りは、シグナル共有を許可したので急いで変える必要はありません。そもそも npa はヨーロッパなどの同意の仕組み向けの印で、ATT が必須にしているものではありません。変えるならプライバシーポリシーとの整合を確かめてからにしてください。どの変更も、CLAUDE.md のルールどおりほかの修正とまとめて、TestFlight で確かめてから出します。

## Unity サポートには、Unity 側でしか見えないことを聞く

Unity サポートに聞くべきなのは、こちらの画面ではどうやっても見えないことです。Game ID 800395314 と、確認済みの設定（SDK の版、AdMob のマッピング、シグナル共有の許可）を添えて、次の点を聞きます。一つ目は、このプロジェクトの広告配信が有効かどうか、不正・品質の判定や配信制限がかかっていないか。二つ目は、Mediation Partner が Google として登録されているか。画面に欄が見つからないことも伝えます。三つ目は、AdMob からの入札リクエストやトークンが Unity のサーバーに届いているか、届いているなら入札しなかった理由は何か。四つ目は、ATT 拒否・非パーソナライズのバナーリクエストや、ゲームではないアプリに入札するか。五つ目は、SKAdNetwork の警告は実際のトラフィックから出しているのか。最後に、組織の Developer ID が空なことが影響するか。Ad Inspector の画面写真やエラーコードを添えると、話が早く進みます。2026年11月の似た例では返事に12日以上かかっているので（[Unity Discussions](https://discussions.unity.com/t/unity-ads-stopped-responding-to-admob-bidding-requests-on-ios-no-support-response-for-12-days/1741605)）、返事を待つ間に上の確認と次の版の準備を進めるのが現実的です。

## まとめ

今回の調査で考え方が一つ変わりました。「Unity 側 0 件は正常」と思っていたことが、問題に気づくのを遅らせていました。支払いが 0 なのは正常ですが、表示回数まで 0 が続くのは正常ではありません。そしてこのアプリには、Unity が起動したかどうかを知る手段が一つもありませんでした。設定はもう十分に確認できています。次に効くのは、設定をさらに見直すことではなく、AdMob の「入札数」と Unity の「配信状態」で、問題が Unity の手前にあるのか、Unity の中にあるのかを切り分けることです。

もう一つの気づきは、つけっぱなしのフォトフレームというアプリの性質そのものが、Unity から見ると「不自然なトラフィック」に見えるかもしれない点です。もし候補2が当たっていれば、配信停止が解けても同じ判定がまたかかる可能性があります。Unity は収益の柱ではなく、入札に参加する一社にすぎません。原因が Unity 側にあると分かった場合は、Unity に深追いするより、インタースティシャルの有効化や Liftoff・AdMob Network の改善に時間を回す方が、収益への効果は大きいでしょう。
