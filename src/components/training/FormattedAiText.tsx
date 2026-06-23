import type { ReactNode } from "react";

export function FormattedAiText({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  const boldPattern = /\*\*([^*]+?)\*\*/g;
  let lastIndex = 0;
  let key = 0;

  const pushPlainText = (value: string) => {
    if (!value) {
      return;
    }

    value.split(/\n/).forEach((part, index) => {
      if (index > 0) {
        nodes.push(<br key={`br-${key++}`} />);
      }
      if (part) {
        nodes.push(part);
      }
    });
  };

  for (const match of text.matchAll(boldPattern)) {
    pushPlainText(text.slice(lastIndex, match.index));
    nodes.push(
      <strong key={`strong-${key++}`} className="training-ai-mark">
        {match[1]}
      </strong>
    );
    lastIndex = match.index + match[0].length;
  }

  pushPlainText(text.slice(lastIndex));
  return <>{nodes.length > 0 ? nodes : text}</>;
}
