# サービス移行の手順

## 保管しておくもの

- GitHubリポジトリ、または `yohaku-diary-transfer.zip`：アプリのHTML・CSS・JavaScript・アイコン・データベース設定SQL
- アプリの設定画面からダウンロードしたCSV：日記本文のバックアップ
- SupabaseのProject URLとpublishable key：今のデータベースを使い続ける場合に必要

CSVには日記の内容がそのまま入ります。自分だけがアクセスできる場所に保管してください。定期的に新しいCSVをダウンロードしてください。

## Cloudflare Pagesだけが使えなくなった場合

1. ZIPを展開し、`index.html`、`style.css`、`app.js`、`sw.js`、`manifest.webmanifest`、`icon.svg` を別の静的サイト公開サービスへアップロードします。
2. 新しい公開URLを開き、これまで使っていたSupabaseのProject URLとpublishable keyを入力します。
3. 同じメールアドレスとパスワードでログインします。Supabaseが動いていれば、日記データはそのまま表示されます。

## Supabaseも使えなくなった場合

1. 事前にダウンロードしたCSVを保管します。
2. 新しいSupabaseプロジェクトを作り、同梱の `supabase.sql` をSQL Editorで実行します。
3. 移行先の静的サイトで新しいProject URLとpublishable keyを設定し、新規登録します。
4. アプリの設定画面からCSVを読み込みます。

CSVだけでも表計算ソフトで閲覧できます。別のアプリへの移行時も、CSVの各列 `entry_date`、`title`、`body`、`mood` を利用できます。

## 大切な制限

Cloudflare Pagesが停止した後にCSVを取り出すには、Supabaseにアクセスできる必要があります。両方が利用できなくなる前に、CSVを手元へ保存してください。アプリのファイルだけでは日記本文は復元できません。
