type TextPanelProps = {
  title: string;
  body: string;
};

const TextPanel = ({ body, title }: TextPanelProps) => (
  <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
    <h3 className="font-serif text-lg text-card-foreground">{title}</h3>
    <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
  </div>
);

export default TextPanel;
