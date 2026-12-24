/**
 * JSON-LD 構造化データを <script> タグとして出力するサーバーコンポーネント
 */
export default function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        // 値の中の "</script>" でタグが閉じないようにする
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
