const LOOP_STAGES = [
  { num: "01", label: "Receive" },
  { num: "02", label: "Store" },
  { num: "03", label: "Stage" },
  { num: "04", label: "Deliver" },
  { num: "05", label: "Strike" },
  { num: "06", label: "Return" },
  { num: "07", label: "Bill" },
] as const;

export function WarehouseLoopStrip({ className }: { className?: string }) {
  return (
    <div className={className}>
      <p className="m-loop-kicker">Built for your warehouse loop</p>
      <div className="m-loop" role="list">
        {LOOP_STAGES.map((stage) => (
          <div key={stage.label} className="m-loop-cell" role="listitem">
            <span className="m-loop-num num">{stage.num}</span>
            <span className="m-loop-label">{stage.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}