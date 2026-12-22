# PHYSIOS（作り直し版）

knowledge の `fsnz/PHYSIOS/plan.md` の範囲で作る PHYSIOS。清水の一日のうち二つの流れをスマホで最後まで通す。

- 記録: 音声メモ → 文字起こし（Deepgram・EU）→ 選手ごとの下書き（Claude API）→ 夜の「今日のダイジェスト」で要確認だけ答えて一括で確定 → カルテ
- 処方: 確定した今の時期（清水のプロトコルの表1の行）→ 翌日のメニュー → 朝のブリーフィング → 選手の画面で実施を付ける

選手は専用リンク（`/p/<token>`）からブラウザで開く。ホーム画面用のアイコンとマニフェストがある。オフライン動作と Web Push は未対応。

## 守っていること

- 臨床の中身（プロトコル・種目・本数・A/B 日）はコードに書かない。全て DB から読む。メニューを採る規則は既存の physios の `dailyPick.ts` / `abDay.ts` を写した（`src/lib/generation/fill.ts`）
- 時期（表1の行）は暦や週数で自動に進めない。トレーナーが確定したものだけで動く
- AI の出力は `draft` に入るだけで、ダイジェストで確定するまでカルテ・怪我・時期・日程に書かない
- 清水のプロトコルはこのリポジトリに置かない。既存の physios の seeds から DB に直接写す
- 全テーブルで RLS を有効にし、ポリシーを作らない。読み書きはサーバ側（service role）だけで、処理の前に担当関係を確かめる
- 見た目は既存の physios の `docs/DESIGN_SYSTEM.md` §0〜§3 のトークン（`tailwind.config.ts` と `globals.css` は §3-10・§3-11 の写し）

## 環境変数

`.env.example` を見る。Vercel にも同じ名前で入れる（`SUPABASE_DB_URL` は不要）。動画の配信元はビルド時に `SUPABASE_URL` の origin から決まる。URL を変更した場合は再ビルドする。

## 立ち上げの手順

```bash
# 1. 器（5432 につながらない環境では、Dashboard の SQL Editor に貼って Run）
psql "$SUPABASE_DB_URL" -f supabase/migrations/0001_init.sql
# 2. 清水のプロトコル（既存の physios の seeds を作業用の DB に入れてから写す）
bash scripts/build-source-db.sh ../physios "$SOURCE_DB_URL"
bash scripts/import-shimizu.sh "$SOURCE_DB_URL" "$SUPABASE_DB_URL"
#    5432 につながらない環境（クラウドのセッション）では HTTPS で写す
SOURCE_DB_URL=... node scripts/import-shimizu-rest.mjs
# 3. トレーナーと架空の選手（ユーザーは先に Dashboard の Authentication → Users → Add user で作る）
node scripts/create-trainer.mjs --email ... --name '清水 遼'
```

## 検査

```bash
npm run typecheck
npm test
npm run build
```

## 選手報告の履歴

選手画面の新版を公開する前に `supabase/migrations/0012_field_reports.sql` を一度適用します。日別の condition_report を維持し、時刻別の player_report_event と同じトランザクションで保存します。移行前の日別の値は次の更新時に前回の記録として残します。既存の日別データに過去の変更履歴を補完することはできません。運用手順は docs/first-day.md を参照してください。

## リハビリ配信

事前に 0013_rehab.sql を適用する。アプリの実行先はDBと同じフランクフルト。日付は各担当者の時間帯で決める。選手とトレーナーと実施記録は rehab_target を共有し、適用日を迎えた時期のうち開始日・設定日時が新しいものを使う。過去の処方と実施済みの種目は保持する。

rehab_pick は generation/fill.ts の規則をSQLで計算する。規則を変更する際は双方を照合する。rehab_digest は確認時にロールバックし、確定時に同じ計算を行い、プレビューと差があれば保存しない。DB側の回帰テストは移行済みの使い捨てDBで supabase/tests/rehab.sql を実行する。
