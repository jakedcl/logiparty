import {
  LegalEmail,
  LegalLink,
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/marketing/legal-page";
import { marketingMetadata } from "@/lib/marketing/metadata";

export const metadata = marketingMetadata({
  title: "Privacy — Logiparty",
  description:
    "What personal data Logiparty collects, why, who handles it, and how to have it corrected or deleted.",
  path: "/privacy",
});

export const revalidate = 3600;

// Keep this page true to the code: see "Integrations" and "Errors and health
// checks" in docs/how-it-works.md when a provider or cookie changes.
export default function PrivacyPage() {
  return (
    <LegalPage
      active="privacy"
      title="Privacy"
      updated="December 31, 2026"
      intro="What we collect, why, who handles it, and how to have it corrected or deleted."
    >
      <LegalSection title="Who this covers">
        <p>
          Logiparty is operations software for event-logistics companies. Each
          company has its own workspace, where its team and its clients sign
          in. This policy covers this website, the live demo and those
          workspaces. We are based in Staten Island, New York. Questions:{" "}
          <LegalEmail />.
        </p>
        <p>
          The company that runs a workspace decides what goes into it and who
          can see it. We store and process that data for them. If you sign in
          to a company’s workspace or client portal, ask that company first
          about your data. We will help them answer.
        </p>
      </LegalSection>

      <LegalSection title="What we collect">
        <LegalList
          items={[
            [
              "Accounts",
              "name, email, role, email preferences, and a scrambled (hashed) password. We never store the password itself.",
            ],
            [
              "Work data",
              "what a company and its clients enter: jobs, addresses, on-site contacts, inventory, vehicles, crew assignments, hours and time off, notes, quotes and invoices, photos and documents.",
            ],
            [
              "Activity",
              "who did what and when, so a company can see the history of a job.",
            ],
            [
              "Requests from this website",
              "the name, email, company and message you send us.",
            ],
            [
              "Technical data",
              "our hosting provider logs basic details of each request, such as IP address and browser. To slow down password guessing and spam, we also keep short-lived counters keyed by a scrambled form of your IP address or email.",
            ],
          ]}
        />
        <p>
          Card numbers never reach us. When a company takes card payments,
          Stripe collects them on its own page and tells us the payment’s
          amount and status.
        </p>
      </LegalSection>

      <LegalSection title="How we use it">
        <LegalList
          items={[
            [null, "To run the workspaces and keep them secure."],
            [
              null,
              "To send service emails: invitations, password resets, and updates about jobs, files and time off. People can turn off activity emails in their profile.",
            ],
            [null, "To reply to you and set up new workspaces."],
            [null, "To find and fix problems."],
          ]}
        />
        <p>
          We do not sell personal data, use it for advertising, or use it to
          train AI models.
        </p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>
          We use cookies only to make the site work. A sign-in cookie keeps you
          signed in for up to 7 days, along with small security cookies used
          while signing in. The live demo adds one that remembers your demo
          copy for 7 days, and stores in your browser which tips you have
          closed. There are no advertising or analytics trackers.
        </p>
      </LegalSection>

      <LegalSection title="Who handles data for us">
        <p>These companies process data so we can run the service:</p>
        <LegalList
          items={[
            ["Vercel", "website and app hosting"],
            ["Neon", "database"],
            ["Cloudflare", "domain, and storage for photos and documents"],
            ["Resend", "sending email"],
            [
              "Sentry",
              "error reports, with emails, form contents and sign-in details removed",
            ],
            ["Stripe", "payments, where they are used"],
          ]}
        />
        <p>
          Our main database is in the United States. We may also share data
          when the law requires it, or with a new owner if the business is ever
          sold. In that case this policy still applies to the data.
        </p>
      </LegalSection>

      <LegalSection title="Security">
        <p>
          Connections are encrypted. Each workspace’s data is kept separate in
          the database, and clients see only their own company’s records.
          Uploaded files open through links that expire after a few minutes. No
          system is perfectly secure. If a breach affects your data, we will
          tell the companies affected without undue delay.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <LegalList
          items={[
            [
              "Workspaces",
              "for as long as the workspace is open. When a company closes its workspace, we delete its data on request.",
            ],
            [
              "People who leave",
              "a company can remove someone’s access at any time. Their name stays on past work, so the company’s records stay complete.",
            ],
            [
              "Website requests",
              "until we have dealt with them, or until you ask us to delete them.",
            ],
            [
              "Demo copies",
              "deleted automatically after about two hours without use. Please don’t put real information in the demo.",
            ],
          ]}
        />
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          You can ask for a copy of your personal data, or ask us to correct or
          delete it. Email <LegalEmail />. We may need to check who you are,
          and to involve the company whose workspace holds the data. Some
          records, such as invoices, may have to be kept by law.
        </p>
        <p>The service is for businesses and is not meant for children.</p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          If we change this policy, we will update this page and its date. For
          a change that matters to existing customers, we will email the
          workspace’s admins first. See also our{" "}
          <LegalLink href="/terms">Terms</LegalLink>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
