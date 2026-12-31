import Link from "next/link";

export type UnderlineTab = {
  id: string;
  href: string;
  label: string;
  /** Second line, such as a count. */
  detail?: string;
  active: boolean;
  /** Set when something under this tab needs fixing. Read aloud and shown as a red dot. */
  alert?: string;
};

type Props = {
  label: string;
  tabs: UnderlineTab[];
};

/** Text tabs on a single rule. Each tab is a link, so the view has its own URL. */
export function UnderlineTabs({ label, tabs }: Props) {
  return (
    <nav aria-label={label} className="lp-utabs">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          scroll={false}
          aria-current={tab.active ? "page" : undefined}
          className="lp-utab"
        >
          <span className="lp-utab-label">
            {tab.label}
            {tab.alert ? (
              <>
                <span className="lp-utab-dot" aria-hidden />
                <span className="sr-only">, {tab.alert}</span>
              </>
            ) : null}
          </span>
          {tab.detail ? (
            <span className="lp-utab-detail">{tab.detail}</span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
