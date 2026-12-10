/* Section frame: a dashed rule with corner nodes that draws in, a mono label and a heading. */
export function Section({ id, label, title, lead, children, className = "" }: { id?: string; label?: string; title?: React.ReactNode; lead?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`relative ${className}`}>
      <div className="mx-auto max-w-[1200px]">
        <div className="qg-rule" data-reveal />
      </div>
      <div className="qg-wrap py-16 md:py-24">
        {label || title || lead ? (
          <div className="mb-10 max-w-[760px]" data-reveal>
            {label ? <p className="qg-label mb-4">{label}</p> : null}
            {title ? <h2 className="qg-h2">{title}</h2> : null}
            {lead ? <p className="qg-lead mt-4">{lead}</p> : null}
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}

/** Page header for inner pages. */
export function PageHead({ label, title, lead, children }: { label: string; title: React.ReactNode; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="qg-wrap pb-10 pt-14 md:pt-20">
      <p className="qg-label mb-4" data-reveal>
        {label}
      </p>
      <h1 className="qg-display max-w-[900px]" data-reveal style={{ ["--i" as string]: 1 }}>
        {title}
      </h1>
      {lead ? (
        <p className="qg-lead mt-5 max-w-[760px]" data-reveal style={{ ["--i" as string]: 2 }}>
          {lead}
        </p>
      ) : null}
      {children}
    </div>
  );
}
