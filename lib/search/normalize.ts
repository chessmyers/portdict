export function normalizeSearchTerm(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("pt")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, "")
    .replace(/\s+/g, " ");
}
