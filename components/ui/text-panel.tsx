type TextPanelProps = {
  title: string;
  body: string;
};

const TextPanel = ({ body, title }: TextPanelProps) => (
  <div className="mt-5 rounded-lg border border-stone-300 bg-white p-5 text-sm shadow-sm">
    <h3 className="font-semibold text-stone-950">{title}</h3>
    <p className="mt-2 leading-6 text-stone-700">{body}</p>
  </div>
);

export default TextPanel;
