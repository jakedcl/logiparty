const FAQ = [
  {
    q: "What does it cost?",
    a: "We quote each warehouse after a short call. Requesting a pilot doesn’t start a subscription.",
  },
  {
    q: "Will my clients see Logiparty?",
    a: "No. They see your logo, your colors and your own web address.",
  },
  {
    q: "Who can see what?",
    a: "Clients only see their own company. Crew only see the jobs they’re assigned to.",
  },
] as const;

export function MarketingFaq() {
  return (
    <div className="m-split">
      <h2 className="m-section-title">Questions</h2>
      <dl className="divide-y divide-[var(--m-line)]">
        {FAQ.map((item) => (
          <div key={item.q} className="py-5 first:pt-0 last:pb-0">
            <dt className="font-semibold text-[var(--m-fg)]">{item.q}</dt>
            <dd className="mt-1.5 leading-relaxed text-[var(--m-muted)]">
              {item.a}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
