import {
  LegalEmail,
  LegalLink,
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/marketing/legal-page";
import { marketingMetadata } from "@/lib/marketing/metadata";

export const metadata = marketingMetadata({
  title: "Terms — Logiparty",
  description:
    "The terms for using Logiparty workspaces, client portals and the live demo.",
  path: "/terms",
});

export const revalidate = 3600;

export default function TermsPage() {
  return (
    <LegalPage
      active="terms"
      title="Terms"
      updated="December 31, 2026"
      intro="The terms for using Logiparty workspaces, client portals and the live demo."
    >
      <LegalSection title="The agreement">
        <p>
          By using Logiparty you agree to these terms. If you use it for a
          company, you agree on that company’s behalf and confirm you are
          allowed to. If we have a signed agreement with your company and it
          says something different, the signed agreement wins.
        </p>
        <p>
          Logiparty is an independent business run by its owner from Staten
          Island, New York. “We” and “us” mean that business.
        </p>
      </LegalSection>

      <LegalSection title="Getting a workspace">
        <p>
          We set up each workspace with you; there is no self-serve signup.
          Asking for a pilot does not guarantee a workspace and does not start
          a subscription. We agree the price and billing with you in writing
          before you pay anything.
        </p>
      </LegalSection>

      <LegalSection title="Your responsibilities">
        <LegalList
          items={[
            [
              null,
              "Keep sign-in details private, invite only people who should have access, and remove them when they leave.",
            ],
            [
              null,
              "Only add data you are allowed to use, including contact details for your crew and clients.",
            ],
            [
              null,
              "Check anything important before you rely on it, such as counts, schedules, taxes and invoice totals.",
            ],
            [
              null,
              "Do not break the law with the service, try to reach another company’s data, upload malware, scrape it, or disrupt it.",
            ],
          ]}
        />
        <p>
          You are responsible for what people do through the accounts you
          invite. If you think an account has been misused, email{" "}
          <LegalEmail /> right away.
        </p>
      </LegalSection>

      <LegalSection title="Your data">
        <p>
          Your data stays yours. You let us host, process and display it only
          to provide and support the service. Our{" "}
          <LegalLink href="/privacy">Privacy</LegalLink> page explains how we
          handle personal data.
        </p>
        <p>
          You can export inventory and invoices as spreadsheets at any time.
          Keep your own copies of records you cannot afford to lose, because we
          cannot promise to recover lost data.
        </p>
      </LegalSection>

      <LegalSection title="Your clients and payments">
        <p>
          Jobs, quotes, invoices and payments in a workspace are between that
          company and its clients. We are not a party to them. Card payments
          are handled by Stripe under Stripe’s own terms.
        </p>
      </LegalSection>

      <LegalSection title="The live demo">
        <p>
          The demo is for trying the product with sample data. Do not enter
          real information. Copies are deleted without notice.
        </p>
      </LegalSection>

      <LegalSection title="Our service">
        <p>
          We work to keep Logiparty running well, but we offer it as it is and
          as available. During the pilot, uptime and support are best effort,
          and features may change or be removed. As far as the law allows, we
          make no other promises about the service, stated or implied.
        </p>
        <p>
          The software, design and Logiparty name belong to us. You may use
          them only as part of the service. If you send us ideas, we may use
          them without owing you anything.
        </p>
      </LegalSection>

      <LegalSection title="Ending">
        <p>
          You can stop using the service at any time by emailing us. We may
          suspend or close a workspace that breaks these terms, goes unpaid, or
          puts others at risk. We will give notice first unless it is urgent.
          If we close a workspace, or end the service, we will give you a
          reasonable chance to export your data, unless the law prevents it.
        </p>
      </LegalSection>

      <LegalSection title="Liability">
        <p>
          As far as the law allows, neither of us owes the other for lost
          profits, lost business or other indirect losses. Our total liability
          for any claim about the service is limited to what your company paid
          us in the 12 months before the claim. Nothing here limits liability
          that cannot legally be limited, or your duty to pay what you owe.
        </p>
      </LegalSection>

      <LegalSection title="Governing law">
        <p>
          New York State law governs these terms, and any dispute goes to the
          state or federal courts in New York City. If you have a problem,
          please email us first so we can try to sort it out.
        </p>
      </LegalSection>

      <LegalSection title="Changes and contact">
        <p>
          If we change these terms, we will update this page and its date. For
          a change that matters to existing customers, we will email the
          workspace’s admins before it takes effect. Questions: <LegalEmail />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
