/** 150000 -> "150,000₮" */
export function formatTugrik(amount: number): string {
  return `${Math.trunc(amount).toLocaleString('en-US')}₮`;
}
