/** Paleta de identificação para contas, cartões, categorias e tags. */
export const PICKER_COLORS = [
  '#57a773', // verde
  '#4d9de0', // azul
  '#e07a5f', // terracota
  '#e8b04b', // âmbar
  '#8e7cc3', // violeta
  '#e5738f', // rosa
  '#66b2a0', // teal suave
  '#9a8c98', // malva
  '#a3b18a', // sálvia
  '#7f9cf5', // índigo
  '#c98bb9', // orquídea
  '#8b8b8b', // neutro
] as const;

export function pickerColor(index: number): string {
  return PICKER_COLORS[index % PICKER_COLORS.length];
}
