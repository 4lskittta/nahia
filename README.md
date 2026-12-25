# Nahia (Нахиа)

モンゴルの幼稚園向け連絡アプリです。出欠、日々の記録、写真、メッセージを、Facebookグループの代わりに1か所で扱います。

A private communication app for Mongolian kindergartens, replacing the Facebook groups they use today.

[nahia.net](https://nahia.net)（公開中。導入実績はまだありません / live, no customers yet）

## できること

| 役割 | 主な機能 |
| --- | --- |
| 先生 | 出欠の一括入力、活動と写真の記録、保護者とのメッセージ |
| 保護者 | 自分の子どもの記録の閲覧、欠席連絡、プッシュ通知 |
| 園長 | クラスと園児の管理、お知らせ、月次の出欠レポート |

## 構成

- Next.js 16（App Router）、React 19、TypeScript、Tailwind CSS 4
- Supabase（PostgreSQL、Auth、Storage、Realtime）
- Vercel（データベースと同じシンガポールで実行）

## 設計で重視したこと

**アクセス制御はデータベースで行う。** 全テーブルにRow Level Securityを設定しています。画面を通さずにAPIを呼んでも、他の子どもや他園のデータは返りません。`scripts/test-rls.mjs` では、実際にユーザーを作成してこれを確かめます。

**バックアップは復元して確かめる。** 最初のJSON形式のバックアップでは、ログイン情報を復元できないことが分かりました。PostgreSQLの`COPY`を使う方式に作り直し、別のプロジェクトに復元して全24テーブルの件数が一致することを確認しました。詳細は [docs/backup.md](docs/backup.md) にあります。

**遅い回線でも使える。** 写真は送信前に端末側で圧縮します。署名付きURLは1枚ずつではなく、まとめて発行します。

そのほかの判断と理由は [docs/decisions.md](docs/decisions.md) に記録しています。

## 動かし方

```bash
npm install
cp .env.local.example .env.local   # Supabaseの接続情報を記入
# supabase/migrations/ のSQLを番号順に実行
npm run dev
```

テストは接続先のデータベースにユーザーを作成します。本番ではなく、テスト用のSupabaseプロジェクトで実行してください。

```bash
npm run test:rls
```

## AIの利用について

実装にはClaude Codeを使いました。仕様の判断と動作の確認は自分で行っています。
