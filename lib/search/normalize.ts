export function normalizeSearchTerm(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("pt")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}
