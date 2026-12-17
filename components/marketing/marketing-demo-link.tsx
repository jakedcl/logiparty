import Link from "next/link";
import {
  marketingDemoHref,
  marketingDemoIsExternal,
} from "@/lib/marketing/northline-public-demo-link";

type Props = {
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
};

/** Demo / try-it link for the marketing site (live sandbox or local scripted tour). */
export function MarketingDemoLink({ className, children, onClick }: Props) {
  const href = marketingDemoHref();
  if (marketingDemoIsExternal()) {
    return (
      <a href={href} className={className} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}