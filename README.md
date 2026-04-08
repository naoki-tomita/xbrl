# XBRL Extractor (Deno)

XBRL instance (`*.xbrl`) から、fact (concept / value / context / unit) を抽出して JSON 出力する試験用CLIです。

## ディレクトリ構造

```text
xbrl-parser/
	data/
		xbrl/                # ユーザーが配置するXBRLデータ
	resources/
		taxonomy/
			bundles/
				2024/            # 年度別タクソノミバンドル
				2025/
				2026/
	scripts/
		extract_xbrl.ts
```

## 使い方

### 1) ソニーのXBRLを試す

```bash
deno task extract "data/xbrl/ソニーグループ_2024年度有価証券報告書/S100W19Q/XBRL/PublicDoc/jpcrp030000-asr-001_E01777-000_2025-03-31_01_2025-06-20.xbrl"
```

### 2) 任天堂のXBRLを試す

```bash
deno task extract "data/xbrl/任天堂_2024年度有価証券報告書/S100W73A/XBRL/PublicDoc/jpcrp030000-asr-001_E02367-000_2025-03-31_01_2025-06-26.xbrl"
```

### 3) ファイル出力

```bash
deno task extract "data/xbrl/任天堂_2024年度有価証券報告書/S100W73A/XBRL/PublicDoc/jpcrp030000-asr-001_E02367-000_2025-03-31_01_2025-06-26.xbrl" --output out.json
```

## オプション

- `--output <path>`: 標準出力ではなくファイルに保存

## 出力内容

1件のfactは以下の要素を持ちます。

- `concept`: 要素名（QName）
- `label`: 日本語ラベル（取得できた場合）
- `value`: 値
- `contextRef`: コンテキストID
- `unitRef`: 単位ID（ある場合）
- `decimals`: 精度指定（ある場合）
- `context`: contextRefを解決した期間・ディメンション情報
- `unit`: unitRefを解決した単位情報

このスクリプトは「まず抽出して確認する」ための最小実装です。次の段階で、タクソノミラベル解決や特定帳票への絞り込みを追加できます。

タクソノミは `resources/taxonomy/bundles/*` から自動探索されます。
