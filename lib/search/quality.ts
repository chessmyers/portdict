export type SearchQuality = {
  confidence: number;
  sourceQuality: number;
  isManualOverride: boolean;
};

export function compareSearchQuality(a: SearchQuality, b: SearchQuality) {
  const manualDifference =
    Number(b.isManualOverride) - Number(a.isManualOverride);

  if (manualDifference !== 0) {
    return manualDifference;
  }

  const confidenceDifference = b.confidence - a.confidence;

  if (confidenceDifference !== 0) {
    return confidenceDifference;
  }

  return b.sourceQuality - a.sourceQuality;
}
