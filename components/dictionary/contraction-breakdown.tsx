type ContractionBreakdownProps = {
  parts: readonly string[];
  result: string;
};

export default function ContractionBreakdown({ parts, result }: ContractionBreakdownProps) {
  if (parts.length < 2) return null;

  return (
    <div className="min-w-0">
      <p className="text-sm text-muted-foreground">Formed from</p>
      <p lang="pt" className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-(family-name:--font-serif) text-3xl leading-relaxed">
        {parts.map((part, index) => (
          <span key={index} className="contents">
            {index > 0 ? <span className="text-muted-foreground">+</span> : null}
            <span className="min-w-0 wrap-break-word">{part}</span>
          </span>
        ))}
        <span className="text-muted-foreground" aria-label="forms">→</span>
        <span className="min-w-0 wrap-break-word text-primary">{result}</span>
      </p>
    </div>
  );
}
