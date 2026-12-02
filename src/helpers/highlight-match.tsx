// Helper to highlight matching text in search results
export function highlightMatch(text: string, query: string) {
  if (!query.trim()) return text;
  const regex = new RegExp(
    `(${query.replace(/[.*+?^${}()|[\]]/g, '\\$&')})`,
    'gi'
  );
  const parts = text.split(regex);
  return parts.map((part, i) =>
    regex.test(part) ? (
      <mark className="bg-transparent text-primary dark:text-pick" key={i}>
        {part}
      </mark>
    ) : (
      part
    )
  );
}
