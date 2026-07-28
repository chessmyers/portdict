type PillProps = {
  text: string;
};

const Pill = ({ text }: PillProps) => (
  <span className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
    {text}
  </span>
);

export default Pill;
