type JobPanelProps = {
  id?: string;
  title: string;
  /** Link or button on the right of the heading. */
  action?: React.ReactNode;
  children: React.ReactNode;
};

/** Named section on the job detail page: a heading on a rule, no box. */
export function JobPanel({ id, title, action, children }: JobPanelProps) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-title` : undefined}
      className="lp-job-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={id ? `${id}-title` : undefined} className="lp-list-heading">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
