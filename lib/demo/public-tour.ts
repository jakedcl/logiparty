export type PublicDemoTourRole = "manager" | "staff" | "client";

export type PublicDemoTourStep = {
  href: string;
  target: string;
  title: string;
  body: string;
};

export const PUBLIC_DEMO_TOUR_DISMISSED_KEY = "lp-demo-tour-dismissed";
export const PUBLIC_DEMO_TOUR_PROGRESS_KEY = "lp-demo-tour-progress";

export type PublicDemoTourProgress = {
  active: boolean;
  step: number;
  done: boolean;
};

export function publicDemoTourRole(user: {
  isClient?: boolean;
  isManager?: boolean;
  isStaff?: boolean;
}): PublicDemoTourRole {
  if (user.isClient) return "client";
  if (user.isStaff && !user.isManager) return "staff";
  return "manager";
}

export function publicDemoTourSteps(
  role: PublicDemoTourRole,
  staffTags: readonly string[] = []
): readonly PublicDemoTourStep[] {
  if (role === "client") {
    return [
      {
        href: "/portal/jobs",
        target: "portal-jobs",
        title: "Your jobs",
        body: "Open a job to see the schedule, crew, and documents for your company.",
      },
      {
        href: "/portal/inventory",
        target: "portal-inventory",
        title: "Inventory in storage",
        body: "These are the pieces the warehouse is holding for you, with catalog photos and rack locations.",
      },
      {
        href: "/portal",
        target: "portal-home",
        title: "Portal home",
        body: "Use Switch role in the bottom bar to preview manager dispatch or warehouse load-out.",
      },
    ];
  }

  if (role === "staff") {
    const warehouse = staffTags.includes("warehouse");
    return [
      {
        href: "/dashboard/my-jobs",
        target: "my-jobs",
        title: "Assigned jobs",
        body: "My jobs lists today's load-ins and load-outs. Open a job to print the pull list.",
      },
      warehouse
        ? {
            href: "/dashboard/inventory?tab=client",
            target: "client-racks",
            title: "Client inventory",
            body: "Catalog photos and rack locations help you pick the right pieces before load-out.",
          }
        : {
            href: "/dashboard/inventory?tab=fleet",
            target: "fleet-list",
            title: "Fleet",
            body: "Check which truck is on today's runs before you leave the warehouse.",
          },
      {
        href: "/dashboard/my-jobs",
        target: "my-jobs",
        title: "Mark units loaded",
        body: "On a job, update quantity loaded as gear goes on the truck. Locks keep the same units from being booked twice.",
      },
    ];
  }

  return [
    {
      href: "/dashboard/dispatch",
      target: "dispatch-today",
      title: "Dispatch today",
      body: "Today's load-ins and load-outs show the truck, venue, and crew. Open a run to assign what is still missing.",
    },
    {
      href: "/dashboard/inventory?tab=client",
      target: "client-racks",
      title: "Client inventory on the racks",
      body: "Each SKU has a catalog photo and a rack location. Summit Brands is selected — scroll to Recent receipts for the inbound dock photo.",
    },
    {
      href: "/dashboard/invoices/storage",
      target: "storage-billing",
      title: "Storage billing",
      body: "Monthly storage and per-receipt handling sit here. Draft invoices stay drafts until you send them.",
    },
  ];
}

export function tourHrefMatches(
  stepHref: string,
  pathname: string,
  search: string
): boolean {
  const url = new URL(stepHref, "http://demo.local");
  if (url.pathname !== pathname) return false;
  if (![...url.searchParams.keys()].length) return true;
  const current = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search
  );
  for (const [key, value] of url.searchParams) {
    if (current.get(key) !== value) return false;
  }
  return true;
}
