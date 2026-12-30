"use client";

import { ErrorNotice, type ErrorPageProps } from "@/components/error/error-notice";
import { Wordmark } from "@/components/ui/wordmark";

export default function MarketingError(props: ErrorPageProps) {
  return (
    <div className="marketing min-h-screen">
      <header className="m-header">
        <div className="m-site-wrap m-header-inner">
          <Wordmark href="/" />
        </div>
      </header>
      <main className="m-page-main">
        <div className="m-site-wrap m-legal-page">
          <ErrorNotice {...props} buttonClassName="m-btn-primary" />
        </div>
      </main>
    </div>
  );
}
