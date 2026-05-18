type Conjugation = {
  id: string;
  form: string;
  mood: string;
  tense: string;
  person: string | null;
  number: string | null;
  description: string | null;
};

type ConjugationTableProps = {
  conjugations: Conjugation[];
};

export function ConjugationTable({ conjugations }: ConjugationTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-stone-200 text-stone-600">
            <th className="py-2 pr-4 font-semibold">Form</th>
            <th className="py-2 pr-4 font-semibold">Mood</th>
            <th className="py-2 pr-4 font-semibold">Tense</th>
            <th className="py-2 pr-4 font-semibold">Person</th>
            <th className="py-2 pr-4 font-semibold">Number</th>
            <th className="py-2 pr-4 font-semibold">Pattern</th>
          </tr>
        </thead>
        <tbody>
          {conjugations.map((conjugation) => (
            <tr key={conjugation.id} className="border-b border-stone-100">
              <td className="py-2 pr-4 font-medium text-stone-950">
                {conjugation.form}
              </td>
              <td className="py-2 pr-4 text-stone-700">
                {conjugation.mood}
              </td>
              <td className="py-2 pr-4 text-stone-700">
                {conjugation.tense}
              </td>
              <td className="py-2 pr-4 text-stone-700">
                {conjugation.person ?? "-"}
              </td>
              <td className="py-2 pr-4 text-stone-700">
                {conjugation.number ?? "-"}
              </td>
              <td className="py-2 pr-4 text-stone-700">
                {conjugation.description ?? "-"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
