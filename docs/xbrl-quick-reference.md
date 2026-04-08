# XBRL CLI Reference

このドキュメントは、現在のCLI実装だけに絞ったメモです。

## 対象コード

- `scripts/extract_xbrl.ts`
- `deno.json` の `extract` task

## 前提ディレクトリ

- ユーザー入力XBRL: `data/xbrl/`
- アプリ同梱タクソノミ: `resources/taxonomy/bundles/<year>/`

## CLI仕様

### 実行コマンド

```bash
deno task extract <path-to-xbrl> [--output output.json]
```

### 引数

- 第1引数: XBRLインスタンスファイル（必須）
- `--output <path>`: JSONをファイルに保存（省略時は標準出力）

## 出力フォーマット

```json
{
  "source": "...xbrl",
  "totalFacts": 1880,
  "facts": [
    {
      "concept": "jpdei_cor:NumberOfSubmissionDEI",
      "label": "提出回数",
      "contextRef": "FilingDateInstant",
      "unitRef": "pure",
      "decimals": "0",
      "value": "1",
      "context": { "...": "..." },
      "unit": { "...": "..." }
    }
  ]
}
```

## factフィールド

- `concept`: 元の要素名（QName）
- `label`: ラベルリンクベースから解決した表示名（取れない場合は未設定）
- `contextRef`: factが参照するcontext ID
- `unitRef`: factが参照するunit ID（非数値factは未設定のことがある）
- `decimals`: XBRLの精度指定
- `value`: factの値（文字列として出力）
- `context`: `contextRef` を展開した内容
- `unit`: `unitRef` を展開した内容

## 処理フロー（main）

1. 引数を解析する（`parseArgs`）
2. XBRLファイルを読み込む
3. XMLをパースして `xbrli:xbrl` を検証
4. `xbrli:context` / `xbrli:unit` を構造化
5. `loadLabelMapForXbrl` でラベル辞書を構築
6. `extractFacts` でfact配列を作成
7. `source` / `totalFacts` / `facts` をJSON化
8. 標準出力または `--output` に保存

## ラベル解決の実装ポイント

`loadLabelMapForXbrl` は以下を実施する。

1. インスタンスの `schemaRef` から会社別XSDを特定
2. XSDの `link:linkbaseRef` から `*_lab.xml`（英語版は除外）を収集
3. ローカルの `resources/taxonomy/bundles/*` を優先してURL対応パスを解決
4. （互換）旧 `taxonomy_*` 直下配置にもフォールバック
5. `labelLink` / `loc` / `labelArc` / `label` から `conceptId -> label` を生成

## 制約と注意点

- JSONはコンパクト出力（整形オプションなし）
- 出力件数制限オプションなし（常に全fact出力）
- XMLの値は文字列として出力（型変換はしない）
- 参照先ラベルファイルが見つからない場合、`label` は空になる

## 最小実行例

```bash
deno task extract "data/xbrl/ソニーグループ_2024年度有価証券報告書/S100W19Q/XBRL/PublicDoc/jpcrp030000-asr-001_E01777-000_2025-03-31_01_2025-06-20.xbrl"
```

```bash
deno task extract "data/xbrl/任天堂_2024年度有価証券報告書/S100W73A/XBRL/PublicDoc/jpcrp030000-asr-001_E02367-000_2025-03-31_01_2025-06-26.xbrl" --output out.json
```
