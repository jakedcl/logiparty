export type CapturedQuery = { text: string; params: unknown[] };

export function createQueryRecorder() {
  const queries: CapturedQuery[] = [];
  const recorder = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    values.forEach((_, i) => {
      text += `$${i + 1}${strings[i + 1] ?? ""}`;
    });
    queries.push({ text, params: values });
    return [];
  };
  return { queries, recorder };
}