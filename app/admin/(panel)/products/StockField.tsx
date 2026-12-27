"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { editStock, stockFields, type StockDraft } from "@/lib/admin/stock-draft";

/** 在庫の入力欄。開いた時の在庫（loadedStock）も一緒に送る */
export default function StockField({ stock, className }: { stock: number; className: string }) {
  const [draft, setDraft] = useState<StockDraft | null>(null);
  const { pending } = useFormStatus();
  const [wasPending, setWasPending] = useState(pending);

  // 保存が終わったら、ほかの欄と同じく今の内容に戻す
  if (pending !== wasPending) {
    setWasPending(pending);
    if (!pending) setDraft(null);
  }

  const fields = stockFields(draft, stock);
  return (
    <>
      <input type="hidden" name="loadedStock" value={fields.loadedStock} />
      <input
        id="stock"
        name="stock"
        type="number"
        min={0}
        required
        value={fields.stock}
        onChange={(e) => setDraft(editStock(draft, e.target.value, stock))}
        className={className}
      />
    </>
  );
}
