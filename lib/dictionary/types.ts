export type DefinitionExample = {
  id: string;
  portuguese: string;
  english: string;
};

export type DefinitionTranslation = {
  id: string;
  text: string;
  context: string | null;
  examples: readonly DefinitionExample[];
};

export type DefinitionSense = {
  id: string;
  order: number;
  text: string;
  translations: readonly DefinitionTranslation[];
  examples: readonly DefinitionExample[];
};
