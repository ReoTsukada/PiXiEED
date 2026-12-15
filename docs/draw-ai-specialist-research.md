# PiXiEEDraw 専門AI 技術調査と統合報告

## 調査範囲

2026年12月15日調査。リンクは調査時の既定ブランチ先頭コミット。各リポジトリのルートLICENSE、READMEと、取得できたSKILL.md、代表ソース、依存定義、テスト、通知を確認した。全ファイルの監査や各プロジェクトの実行検証は未実施。未取得の資料は未確認として扱った。指定のX投稿は取得できず、内容は未確認。

| 資料 | 判断 | ルートのライセンス | 根拠と制約 |
|---|---|---|---|
| [Gamezxz/pixel-art-studio](https://github.com/Gamezxz/pixel-art-studio/tree/f8c246635c4621a6c2b427833149afdc3dc3c719) | 採用した考え方 | MIT | pixelstudio.py の図形・階調・レイヤー、study.py の解析と pixelpipe.py の後処理を確認。Python依存とLPC素材は不採用。 |
| [MalloyTheDev/aseprite-mcp](https://github.com/MalloyTheDev/aseprite-mcp/tree/c1270d37574bd01b44986f713d0407940197a0f7) | 不採用 | MIT | manifest.py の操作記録と tests/test_oplib.py の入力検証を参考。PythonとAseprite実行系は不採用。 |
| [Shanghaitech-DataTech/PixelSkill](https://github.com/Shanghaitech-DataTech/PixelSkill/tree/eadc7a1bf318a3b49b9c1bbab02c146c372b17b4) | 採用した考え方 | MIT | SKILL.md と AGENTS.md の工程、独立デコーダによる検証を参考。Python CLI、フォント、ベンチ素材は不採用。THIRD_PARTY_NOTICES に PixelBench と Fusion Pixel Font の条件あり。 |
| [with-pebbly/aseprite-ai-artist](https://github.com/with-pebbly/aseprite-ai-artist/tree/7f8e757722e84277f645aeae34e5425f48683ca2) | 採用した考え方 | MIT | skills/draw と review の役割分離、src/lib/skills.ts の選択可能な知識構造。Aseprite拡張とMCP実行は不採用。 |
| [jcscocca/aseprite-mcp](https://github.com/jcscocca/aseprite-mcp/tree/a04d18a6f97ecd7c05c7b2f6391034eba66bd10e) | 不採用 | MIT | FastMCP の stdio とツール登録を確認。デスクトップAsepriteへの依存が必要。 |
| [xikhar/pixelcore](https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42) | 採用した考え方 | MIT | SKILL.md の段階的な参照、look.mjs の指標と selftest.mjs を確認。ヘッドレスChromeや外部スクリプト実行は不採用。 |
| [Don-Enone/pixel-art-skill-toolkit](https://github.com/Don-Enone/pixel-art-skill-toolkit/tree/2356465dd88f9ff2c62361eb85cce17a8ed61c06) | 採用した考え方 | MIT | SKILL.md、JSON Schema、renderer テストを確認。短い宣言的操作を既存エンジンに接続。Python/Tkinterは不採用。 |
| [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx/tree/5294518ce7c72e48b6100a744596e0acf57f2826) | 限定採用 | MIT | src/core/sim.js の決定的な粒子表現を参考に独自の火花を実装。ゲーム実行系は不採用。NOTICE に第三者由来と対象外フォントの記載あり。 |
| [HappyOnigiri/PixelRefiner](https://github.com/HappyOnigiri/PixelRefiner/tree/347c671ba3bc3b62df31bbf52620cc4d4759738d) | 限定採用 | MIT | detector.ts の走査線、oklab-kmeans.ts の重み付き色処理を確認。OKLab補間を独自実装。自動グリッド推定とK-meansは未統合。 |
| [junyudev/pixel-art](https://github.com/junyudev/pixel-art/tree/cf962ac96943d49b36f60ef5a747c154c01a48cb) | 限定採用 | MIT | SKILL.md のサイズ別グリッドと構造化描画を参考。Eastward の画像・スタイルデータは許諾対象が限定されるため不採用。 |
| [Shilo/pixilate](https://github.com/Shilo/pixilate/tree/736ef44a457cdf576036abbb4eacc2e7588b9fcc) | 限定採用 | MIT | prototype README と algorithm-reference を確認。決定的出力と比較検証を参考。試験段階の変換エンジンとUIは不採用。 |
| [bamboo-b/palette-pixel-snapper](https://github.com/bamboo-b/palette-pixel-snapper/tree/a34d86bc02655b8cfc6e0afae5dfdc39be6865b9) | 限定採用 | MIT | src/lib.rs と Cargo.toml の色処理・固定シードを確認。Rust/WASM全体の導入は保守負担のため不採用。 |
| [Retro-Diffusion/pixel-bench](https://github.com/Retro-Diffusion/pixel-bench/tree/779cfc2548ac0da5957514e76d77d8f878ecb513) | 限定採用 | MIT | 復元ベンチの README と依存定義を確認。構造・色・位置を分ける評価方針を参考。Pythonベンチと画像素材は不採用。 |
| [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent/tree/c2f2935cd260fe55ab21ec337f94089749dbd8c4) | 不採用 | MIT | pixel_art.py と SKILL.md の縮小・減色手順を確認。PillowとPython依存があるため実装は不採用。 |
| [sorawit-w/agent-skills](https://github.com/sorawit-w/agent-skills/tree/13bcb417b4a854e8affb40387be44ca83d90766d) | 限定採用 | MIT | SKILL.md と quantize.py の処理順を確認。Pillow実行と既存スキル文書の転載は不採用。 |

ルートのMITは第三者素材への一律の許諾を意味しない。上記の外部コード、画像、フォント、スキル本文は同梱していない。個別の通知や素材の許諾を必要とするため。色空間の数式は [Björn Ottosson の公開資料](https://bottosson.github.io/posts/oklab/) を参照し独自実装した。[PixelBench 論文](https://arxiv.org/abs/2611.20628) は検索結果の概要を確認した。本文取得は失敗し、研究結果の再現は未確認。

## 選定基準

描画品質と指示理解は独立レビューとネイティブ画素の検証を組み合わせる。速度とトークン効率は実装経路と命令量を比較する。API費用は既存の利用量計測を使用する。汎用性、ブラウザとスマートフォン、既存エンジンとの互換性、保守性、セキュリティと商用利用条件を評価した。各外部製品の同一条件での品質、速度、費用の実測比較は未実施。上表の判断はソースに基づく設計上の判断。

## 統合内容

- 25種類のサーバー管理スキルから指示と選択範囲に応じ最大4種類を選ぶ。各スキルに適用条件、知識、手順、操作、品質基準、修正方針を定義。バージョン1.0.0と基礎スキルへの依存を応答に含める。
- 文字グリッド、対称反転、輪郭、三次ベジェ曲線、固定シードの火花、OKLab補間を既存の描画操作に接続。多角形、選択、レイヤー、フレーム操作は既存実装を利用。
- 実画素の差分、選択範囲外変更、透明化、色数、孤立画素を計測。小さなタイムラインでは隣接フレームとループ境界の差分も計測。レビューは制作履歴を除き、実画像と依頼、計測値を別の呼び出しに渡す。再修正時は前候補も比較する。
- レビューは最大2回、全体は既存の12段階・既存予算管理内。未改善、失敗、キャンセルでは一時編集を確定しない。既存の確認操作は維持。外部指示の取得やコード実行は行わない。
- スキル利用と費用をセッション内の計測コールバックで取得できる。個人情報を含む永続集計は追加していない。UI、料金プラン、利用枠は変更していない。

## 検証と制約

ローカルの決定的比較は `node scripts/benchmark-draw-ai-specialists.mjs`。8種類の小さな図案で従来の画素列とグリッドを同じ画素結果に照合する。各10回の中央値を出力する。モデルの品質を示す測定ではない。

実API比較用に `node scripts/evaluate-draw-ai-specialists.mjs --live` を用意した。8課題、スキル、描画方式、レビュー、推論設定の6条件を比較する。キーは DRAW_OPENAI_API_KEY、費用上限は PIXIEED_EVAL_CAP_NANOUSD。画像保存は PIXIEED_EVAL_OUTPUT を指定する。実行にはAPI料金が発生する。今回の環境にAPIキーがなく、実モデルの品質・指示達成率・費用の比較は未確認。模擬応答で48条件の実行経路を確認した。意味的な品質の最終判定には画像の人手評価も必要。

自動グリッド復元、画像全体の減色、材質の物理シミュレーション、骨格による自動アニメーションは未統合。既存のフレーム編集で動作を作成できる。新しい外部スキルを動的に実行する仕組みは設けていない。選択条件と依存関係の拡張時にはサーバーのスキル定義と回帰テストを更新する。

## 実測結果

Node.js 24.24.0 のローカル環境で全体テスト3,886件成功、公開用ビルド成功。ChromiumのPC幅1280とモバイル幅390で模擬AI応答、編集、Undoを確認した。専門AIの回帰テストは16件成功。

次の時間は8×8の小図案について、10回の中央値をミリ秒で記録した。初回は除外した。測定値は環境によって変動する。すべての出力画素は一致した。

| 課題 | 画素列 ms | グリッド ms |
|---|---:|---:|
| character | 0.294 | 0.395 |
| landscape | 0.235 | 0.202 |
| item | 0.155 | 0.164 |
| architecture | 0.137 | 0.132 |
| creature | 0.176 | 0.153 |
| animation | 0.133 | 0.176 |
| effects | 0.099 | 0.107 |
| partial-edit | 0.108 | 0.112 |

グリッド方式の速度優位はこの小図案では一貫していない。採用理由は短い命令で画素を明示できること。トークン削減率は実APIで未測定。ブラウザ検証は自動化したデスクトップ相当のChromiumで実施し、実機スマートフォンは未検証。
