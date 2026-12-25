import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Screenshot } from "@/components/Screenshot";
import teacherScreen from "@/screens/teacher.webp";
import parentScreen from "@/screens/parent.webp";
import directorScreen from "@/screens/director.webp";

export const metadata: Metadata = {
  title: "Nahia（ナヒア）| モンゴルの幼稚園向け連絡アプリ",
  description:
    "出欠、日々の記録、写真、メッセージを1か所で扱う、モンゴルの幼稚園向け連絡アプリです。",
};

const SCREENS = [
  {
    src: teacherScreen,
    title: "先生",
    text: "名前を押すと出欠が切り替わります。食事、昼寝、写真、メモは右下のボタンから、複数の子どもにまとめて記録できます。",
  },
  {
    src: parentScreen,
    title: "保護者",
    text: "自分の子どもの出欠と一日の記録が見えます。欠席の連絡もここから送れます。",
  },
];

/**
 * A short Japanese introduction. The product itself is Mongolian only; this
 * page is for people in Japan who want to know what it is.
 */
export default function JapanesePage() {
  return (
    <div lang="ja" className="bg-white">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2.5 text-lg font-bold">
          <Logo className="size-8" />
          Nahia
        </div>
        <Link
          href="/"
          lang="mn"
          className="text-sm text-stone-600 hover:text-stone-900"
        >
          Монгол
        </Link>
      </header>

      <main className="mx-auto w-full max-w-4xl px-5 pb-20 pt-10 leading-relaxed text-stone-700">
        <h1 className="text-3xl font-bold leading-snug text-stone-900 sm:text-4xl sm:leading-snug">
          モンゴルの幼稚園と保護者をつなぐ連絡アプリ
        </h1>
        <p className="mt-6 max-w-2xl">
          モンゴルの幼稚園では、保護者への連絡にFacebookのグループがよく使われています。Nahia（ナヒア）は、その代わりとして出欠、日々の記録、写真、メッセージを1か所で扱うWebアプリです。画面はモンゴル語で、スマートフォンでの利用を前提にしています。
        </p>
        <p className="mt-3 max-w-2xl">
          個人で開発し、公開しています。導入している幼稚園はまだありません。
        </p>

        <div className="mt-14 grid gap-12 sm:grid-cols-2">
          {SCREENS.map((s) => (
            <figure key={s.title}>
              <Screenshot
                src={s.src}
                alt={`${s.title}の画面`}
                sizes="300px"
                className="w-full max-w-[300px]"
              />
              <figcaption className="mt-4 max-w-[300px] text-sm">
                <span className="font-bold text-stone-900">{s.title}</span>
                <br />
                {s.text}
              </figcaption>
            </figure>
          ))}
        </div>
        <figure className="mt-14">
          <Screenshot
            src={directorScreen}
            alt="園長の画面"
            sizes="(min-width: 896px) 856px, 100vw"
            className="w-full"
          />
          <figcaption className="mt-4 text-sm">
            <span className="font-bold text-stone-900">園長</span>
            <br />
            クラスごとの当日の出欠と、保護者の登録状況が分かります。月ごとの出欠は印刷やCSV出力もできます。
          </figcaption>
        </figure>

        <h2 className="mt-16 text-xl font-bold text-stone-900">仕組み</h2>
        <dl className="mt-5 max-w-2xl space-y-5">
          <div>
            <dt className="font-semibold text-stone-900">閲覧できる範囲</dt>
            <dd>
              保護者に見えるのは自分の子どもの情報だけです。この制限は画面ではなくデータベース（PostgreSQLの行単位アクセス制御）で行っています。
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-stone-900">写真</dt>
            <dd>
              非公開で保存し、権限のある人にだけ期限付きのURLを発行します。
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-stone-900">使用技術</dt>
            <dd>TypeScript、Next.js、Supabase（PostgreSQL）、Vercel</dd>
          </div>
        </dl>
        <p className="mt-10">
          <a
            href="https://github.com/4lskittta/nahia"
            className="font-semibold text-brand-700 underline underline-offset-4"
          >
            GitHubでソースコードを見る
          </a>
        </p>
      </main>
    </div>
  );
}
