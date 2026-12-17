const STEPS = [
  {
    id: "receive",
    label: "Receive",
    title: "Log inbound with photos",
    body: "Truck shows up with client scenic or props. Record the receipt, attach photos, bump stored qty, and note rack location — before it disappears into the building.",
  },
  {
    id: "stage",
    label: "Stage",
    title: "Pull, pack, and dispatch",
    body: "Build the job run sheet: reserved gear, fleet, crew, COI and venue checklist. Print pull lists for the floor. Today and tomorrow dispatch keeps drivers aligned.",
  },
  {
    id: "deliver",
    label: "Deliver",
    title: "Execute on site",
    body: "Crew sees assigned work only. Log loaded quantities, actual hours, and proof-of-delivery photos. Gear stays locked to the job until load-out ends.",
  },
  {
    id: "strike",
    label: "Strike",
    title: "Return check-in",
    body: "After strike, check pieces back in as returned, missing, or damaged. Out-now and returning-late lists show what still has not hit the dock.",
  },
  {
    id: "bill",
    label: "Bill",
    title: "Storage and handling",
    body: "Draft monthly storage invoices and handling lines from receiving. Export invoice CSV for your bookkeeper. Clients see balances and stored gear in your portal.",
  },
] as const;

/** Linear onboarding-style flow — no glossy stepper. */
export function CommercialFlow() {
  return (
    <ol className="m-flow">
      {STEPS.map((step, i) => (
        <li key={step.id} className="m-flow-step">
          <FlowIndex index={i} />
          <p className="m-flow-kicker">{step.label}</p>
          <h3 className="m-flow-title">{step.title}</h3>
          <p className="m-flow-body">{step.body}</p>
        </li>
      ))}
    </ol>
  );
}

function FlowIndex({ index }: { index: number }) {
  return (
    <span className="m-flow-index" aria-hidden>
      <span className="m-flow-num">{String(index + 1).padStart(2, "0")}</span>
    </span>
  );
}