"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { editStock, stockFields, type StockDraft } from "@/lib/admin/stock-draft";

/** 在庫の入力欄。開いた時の在庫（loadedStock）も一緒に送る。rejected は、保存に失敗して戻った入力 */
export default function StockField({ stock, rejected = null, className }: { stock: number; rejected?: StockDraft | null; className: string }) {
  const [draft, setDraft] = useState<StockDraft | null>(rejected);
  const { pending } = useFormStatus();
  const [wasPending, setWasPending] = useState(pending);
  const [saves, setSaves] = useState(0);

  // 保存が終わったら、今の内容に戻す。入力欄は key で作り直す
  // （フォーカスのある number の欄は value 属性が古いままで、保存後のフォームのリセットで古い数に戻るため）
  if (pending !== wasPending) {
    setWasPending(pending);
    if (!pending) {
      setDraft(rejected);
      setSaves(saves + 1);
    }
  }

  const fields = stockFields(draft, stock);
  const changed = fields.loadedStock !== stock;
  return (
    <>
      <input type="hidden" name="loadedStock" value={fields.loadedStock} />
      <input
        key={saves}
        id="stock"
        name="stock"
        type="number"
        min={0}
        required
        value={fields.stock}
        onChange={(e) => setDraft(editStock(draft, e.target.value, stock))}
        aria-describedby={changed ? "stock-now" : undefined}
        className={className}
      />
      {changed && (
        <p id="stock-now" className="mt-1 text-xs text-text-muted">
          今の在庫は {stock} です
        </p>
      )}
    </>
  );
}
