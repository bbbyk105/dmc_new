/**
 * 商品の編集で、入力中の在庫（StockField.tsx）。
 * loaded は入力を始めた時点の在庫。編集のあいだに画面が再読み込みされて今の在庫（current）が変わっても、
 * 入力した値と loaded を残し、保存のときに在庫が変わったことに気づけるようにする
 */
export type StockDraft = { value: string; loaded: number };

export function editStock(draft: StockDraft | null, value: string, current: number): StockDraft {
  return { value, loaded: draft?.loaded ?? current };
}

/** 入力欄に出す値と、保存のときに送る「開いた時の在庫」。触っていなければ、どちらも今の在庫 */
export function stockFields(draft: StockDraft | null, current: number): { stock: string; loadedStock: number } {
  return { stock: draft?.value ?? String(current), loadedStock: draft?.loaded ?? current };
}
