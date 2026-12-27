/**
 * 商品の編集で、入力中の在庫（StockField.tsx）。
 * loaded は入力を始めた時点の在庫。編集のあいだに画面が再読み込みされて今の在庫（current）が変わっても、
 * 入力した値と loaded を残し、保存のときに在庫が変わったことに気づけるようにする
 */
export type StockDraft = { value: string; loaded: number; /** 保存に失敗して戻った入力 */ rejected?: boolean };

export function editStock(draft: StockDraft | null, value: string, current: number): StockDraft {
  // 失敗のあとの入力し直しは、画面に出ている今の在庫をもとにする
  return { value, loaded: draft && !draft.rejected ? draft.loaded : current };
}

/** 保存に失敗して戻った画面の URL から、入力していた在庫を読む。無い・読めないときは null */
export function rejectedStock(params: { error?: unknown; stock?: unknown; loadedStock?: unknown }): StockDraft | null {
  const { error, stock, loadedStock } = params;
  if (!error || typeof stock !== "string" || typeof loadedStock !== "string") return null;
  if (!/^\d{1,9}$/.test(stock) || !/^\d{1,9}$/.test(loadedStock)) return null;
  return { value: stock, loaded: Number(loadedStock), rejected: true };
}

/** 入力欄に出す値と、保存のときに送る「開いた時の在庫」。触っていなければ、どちらも今の在庫 */
export function stockFields(draft: StockDraft | null, current: number): { stock: string; loadedStock: number } {
  return { stock: draft?.value ?? String(current), loadedStock: draft?.loaded ?? current };
}
