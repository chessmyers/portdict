type SectionHeadingProps = {
  id: string;
  title: string;
};

const SectionHeading = ({ id, title }: SectionHeadingProps) => (
  <h2 id={id} className="mb-4 font-serif text-2xl text-foreground">
    {title}
  </h2>
);

export default SectionHeading;
