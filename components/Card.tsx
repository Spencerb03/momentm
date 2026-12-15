// Reusable content container. Future features (habit lists, workout cards,
// charts) will sit inside Cards so spacing and styling stay consistent.
//
// `placeholder` marks the card as "not built yet" with a dashed border and a
// "Coming soon" badge, so placeholders are never confused with real features.

export default function Card({
  title,
  children,
  placeholder = false,
  id,
}: {
  title?: string;
  /** Lets other parts of the page link or scroll to this card (e.g. settings search). */
  id?: string;
  children?: React.ReactNode;
  placeholder?: boolean;
}) {
  return (
    <section id={id} className={placeholder ? "card card-placeholder" : "card"}>
      {(title || placeholder) && (
        <div className="card-header">
          {title && <h2>{title}</h2>}
          {placeholder && <span className="badge">Coming soon</span>}
        </div>
      )}
      {children && <div className="card-body">{children}</div>}
    </section>
  );
}
