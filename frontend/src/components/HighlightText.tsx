import React from 'react';

interface HighlightTextProps {
  text: string;
  query?: string;
}

export const HighlightText: React.FC<HighlightTextProps> = ({ text, query = '' }) => {
  const trimmed = query.trim();
  if (!trimmed || !text) {
    return <>{text}</>;
  }

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={idx}
            className="px-1 py-0.5 rounded bg-[#FCE7F3] text-[#9D174D] dark:bg-[#FACC15]/25 dark:text-[#FACC15] font-medium"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
};
