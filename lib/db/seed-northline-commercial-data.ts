/**
 * Extra quotes and invoices for Northline commercial seed.
 * Status values must match quote_status / invoice_status enums.
 */

export type NorthlineExtraQuoteSeed = {
  quoteNumber: string;
  client: string;
  title: string;
  status:
    | "draft"
    | "sent"
    | "approved"
    | "declined"
    | "expired"
    | "void";
  jobName?: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  createdDaysAgo: number;
  lines: readonly {
    kind: string;
    description: string;
    quantity: string;
    unit: string;
    unitPriceCents: number;
    lineTotalCents: number;
  }[];
};

export type NorthlineExtraInvoiceSeed = {
  invoiceNumber: string;
  client: string;
  status:
    | "draft"
    | "sent"
    | "partially_paid"
    | "paid"
    | "void"
    | "overdue";
  jobName?: string;
  quoteNumber?: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  dueDaysFromReference: number;
  issueDaysAgo?: number;
  sentDaysAgo?: number;
  amountPaidCents?: number;
  payments?: readonly { amountCents: number; method: string; daysAgo: number }[];
  lines: readonly {
    kind: string;
    description: string;
    quantity: string;
    unit: string;
    unitPriceCents: number;
    lineTotalCents: number;
  }[];
};

export const NORTHLINE_EXTRA_QUOTES: NorthlineExtraQuoteSeed[] = [
  {
    quoteNumber: "NL-Q-2415",
    client: "Metro Events Group",
    title: "Industry City Block Party — kit",
    status: "approved",
    jobName: "Industry City Block Party",
    subtotalCents: 210_000,
    taxCents: 18_375,
    totalCents: 228_375,
    createdDaysAgo: 9,
    lines: [
      {
        kind: "equipment",
        description: "Truss + LED package",
        quantity: "2",
        unit: "day",
        unitPriceCents: 65_000,
        lineTotalCents: 130_000,
      },
      {
        kind: "labor",
        description: "Load-in crew",
        quantity: "12",
        unit: "hour",
        unitPriceCents: 6_500,
        lineTotalCents: 78_000,
      },
    ],
  },
  {
    quoteNumber: "NL-Q-2416",
    client: "Harbor Co.",
    title: "Midtown Retail Window",
    status: "sent",
    jobName: "Midtown Retail Window",
    subtotalCents: 88_000,
    taxCents: 7_700,
    totalCents: 95_700,
    createdDaysAgo: 5,
    lines: [
      {
        kind: "equipment",
        description: "Mirror wall modules",
        quantity: "8",
        unit: "each",
        unitPriceCents: 8_500,
        lineTotalCents: 68_000,
      },
      {
        kind: "fee",
        description: "After-hours surcharge",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 20_000,
        lineTotalCents: 20_000,
      },
    ],
  },
  {
    quoteNumber: "NL-Q-2417",
    client: "Vantage Experiential",
    title: "Hudson Yards Preview",
    status: "sent",
    subtotalCents: 124_000,
    taxCents: 10_850,
    totalCents: 134_850,
    createdDaysAgo: 4,
    lines: [
      {
        kind: "equipment",
        description: "Staging deck samples",
        quantity: "16",
        unit: "each",
        unitPriceCents: 5_500,
        lineTotalCents: 88_000,
      },
      {
        kind: "labor",
        description: "Site survey labor",
        quantity: "4",
        unit: "hour",
        unitPriceCents: 9_000,
        lineTotalCents: 36_000,
      },
    ],
  },
  {
    quoteNumber: "NL-Q-2418",
    client: "Brightline Activations",
    title: "Flatiron Product Seed",
    status: "draft",
    subtotalCents: 56_000,
    taxCents: 4_900,
    totalCents: 60_900,
    createdDaysAgo: 2,
    lines: [
      {
        kind: "equipment",
        description: "Brand crate pallet handling",
        quantity: "3",
        unit: "day",
        unitPriceCents: 12_000,
        lineTotalCents: 36_000,
      },
      {
        kind: "labor",
        description: "Sampling counter setup",
        quantity: "8",
        unit: "hour",
        unitPriceCents: 2_500,
        lineTotalCents: 20_000,
      },
    ],
  },
  {
    quoteNumber: "NL-Q-2419",
    client: "Capitol Collective",
    title: "Capitol Lobby Install",
    status: "approved",
    jobName: "Capitol Lobby Install",
    subtotalCents: 142_500,
    taxCents: 12_469,
    totalCents: 154_969,
    createdDaysAgo: 6,
    lines: [
      {
        kind: "equipment",
        description: "Podium + stanchion package",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 95_000,
        lineTotalCents: 95_000,
      },
      {
        kind: "labor",
        description: "Install crew",
        quantity: "10",
        unit: "hour",
        unitPriceCents: 4_750,
        lineTotalCents: 47_500,
      },
    ],
  },
  {
    quoteNumber: "NL-Q-2420",
    client: "Riverside Attractions",
    title: "Riverside Beer Garden",
    status: "declined",
    subtotalCents: 72_000,
    taxCents: 6_300,
    totalCents: 78_300,
    createdDaysAgo: 8,
    lines: [
      {
        kind: "equipment",
        description: "Pub tables + keg carts",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 72_000,
        lineTotalCents: 72_000,
      },
    ],
  },
  {
    quoteNumber: "NL-Q-2421",
    client: "Atlas Brandworks",
    title: "Union Square Sampling",
    status: "approved",
    jobName: "Union Square Sampling",
    subtotalCents: 48_000,
    taxCents: 4_200,
    totalCents: 52_200,
    createdDaysAgo: 3,
    lines: [
      {
        kind: "equipment",
        description: "Sampling counters",
        quantity: "4",
        unit: "each",
        unitPriceCents: 9_000,
        lineTotalCents: 36_000,
      },
      {
        kind: "labor",
        description: "Event labor",
        quantity: "6",
        unit: "hour",
        unitPriceCents: 2_000,
        lineTotalCents: 12_000,
      },
    ],
  },
  {
    quoteNumber: "NL-Q-2422",
    client: "Pier 17 Events",
    title: "Brooklyn Holiday Market",
    status: "expired",
    subtotalCents: 165_000,
    taxCents: 14_438,
    totalCents: 179_438,
    createdDaysAgo: 20,
    lines: [
      {
        kind: "equipment",
        description: "Vendor row tent kit",
        quantity: "5",
        unit: "day",
        unitPriceCents: 22_000,
        lineTotalCents: 110_000,
      },
      {
        kind: "labor",
        description: "Dock labor",
        quantity: "20",
        unit: "hour",
        unitPriceCents: 2_750,
        lineTotalCents: 55_000,
      },
    ],
  },
  {
    quoteNumber: "NL-Q-2423",
    client: "Summit Brands",
    title: "Campus Pop-Up add-on",
    status: "void",
    subtotalCents: 18_000,
    taxCents: 1_575,
    totalCents: 19_575,
    createdDaysAgo: 15,
    lines: [
      {
        kind: "fee",
        description: "Rush delivery (voided)",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 18_000,
        lineTotalCents: 18_000,
      },
    ],
  },
];

export const NORTHLINE_EXTRA_INVOICES: NorthlineExtraInvoiceSeed[] = [
  {
    invoiceNumber: "NL-INV-2405",
    client: "Metro Events Group",
    status: "sent",
    jobName: "Industry City Block Party",
    quoteNumber: "NL-Q-2415",
    subtotalCents: 210_000,
    taxCents: 18_375,
    totalCents: 228_375,
    dueDaysFromReference: 21,
    sentDaysAgo: 2,
    lines: [
      {
        kind: "equipment",
        description: "Truss + LED package",
        quantity: "2",
        unit: "day",
        unitPriceCents: 65_000,
        lineTotalCents: 130_000,
      },
      {
        kind: "labor",
        description: "Load-in crew",
        quantity: "12",
        unit: "hour",
        unitPriceCents: 6_500,
        lineTotalCents: 78_000,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2406",
    client: "Harbor Co.",
    status: "overdue",
    jobName: "Midtown Retail Window",
    subtotalCents: 95_700,
    taxCents: 0,
    totalCents: 95_700,
    dueDaysFromReference: -7,
    sentDaysAgo: 14,
    lines: [
      {
        kind: "equipment",
        description: "Mirror wall modules",
        quantity: "8",
        unit: "each",
        unitPriceCents: 8_500,
        lineTotalCents: 68_000,
      },
      {
        kind: "fee",
        description: "After-hours surcharge",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 20_000,
        lineTotalCents: 20_000,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2407",
    client: "Capitol Collective",
    status: "paid",
    jobName: "Capitol Lobby Install",
    subtotalCents: 154_969,
    taxCents: 0,
    totalCents: 154_969,
    dueDaysFromReference: 14,
    sentDaysAgo: 10,
    amountPaidCents: 154_969,
    payments: [{ amountCents: 154_969, method: "ach", daysAgo: 3 }],
    lines: [
      {
        kind: "equipment",
        description: "Podium + stanchion package",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 95_000,
        lineTotalCents: 95_000,
      },
      {
        kind: "labor",
        description: "Install crew",
        quantity: "10",
        unit: "hour",
        unitPriceCents: 4_750,
        lineTotalCents: 47_500,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2408",
    client: "Atlas Brandworks",
    status: "partially_paid",
    jobName: "Union Square Sampling",
    subtotalCents: 52_200,
    taxCents: 0,
    totalCents: 52_200,
    dueDaysFromReference: 10,
    sentDaysAgo: 5,
    amountPaidCents: 26_000,
    payments: [{ amountCents: 26_000, method: "check", daysAgo: 2 }],
    lines: [
      {
        kind: "equipment",
        description: "Sampling counters",
        quantity: "4",
        unit: "each",
        unitPriceCents: 9_000,
        lineTotalCents: 36_000,
      },
      {
        kind: "labor",
        description: "Event labor",
        quantity: "6",
        unit: "hour",
        unitPriceCents: 2_000,
        lineTotalCents: 12_000,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2409",
    client: "Riverside Attractions",
    status: "draft",
    jobName: "Riverside Beer Garden",
    subtotalCents: 78_300,
    taxCents: 0,
    totalCents: 78_300,
    dueDaysFromReference: 30,
    issueDaysAgo: 1,
    lines: [
      {
        kind: "equipment",
        description: "Pub tables + keg carts",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 72_000,
        lineTotalCents: 72_000,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2410",
    client: "Vantage Experiential",
    status: "overdue",
    jobName: "NJ Expo Hall Setup",
    subtotalCents: 118_000,
    taxCents: 0,
    totalCents: 118_000,
    dueDaysFromReference: -12,
    sentDaysAgo: 25,
    lines: [
      {
        kind: "equipment",
        description: "Deck tile transport",
        quantity: "16",
        unit: "each",
        unitPriceCents: 5_000,
        lineTotalCents: 80_000,
      },
      {
        kind: "labor",
        description: "Expo hall labor",
        quantity: "16",
        unit: "hour",
        unitPriceCents: 2_375,
        lineTotalCents: 38_000,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2411",
    client: "Brightline Activations",
    status: "partially_paid",
    jobName: "Queens Night Market",
    subtotalCents: 64_500,
    taxCents: 0,
    totalCents: 64_500,
    dueDaysFromReference: 7,
    sentDaysAgo: 8,
    amountPaidCents: 32_250,
    payments: [
      { amountCents: 20_000, method: "ach", daysAgo: 6 },
      { amountCents: 12_250, method: "ach", daysAgo: 1 },
    ],
    lines: [
      {
        kind: "fee",
        description: "Collateral handling",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 44_500,
        lineTotalCents: 44_500,
      },
      {
        kind: "labor",
        description: "Strike crew",
        quantity: "8",
        unit: "hour",
        unitPriceCents: 2_500,
        lineTotalCents: 20_000,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2412",
    client: "Luna Hospitality NYC",
    status: "paid",
    jobName: "Battery Park Gala",
    subtotalCents: 86_400,
    taxCents: 0,
    totalCents: 86_400,
    dueDaysFromReference: 5,
    sentDaysAgo: 12,
    amountPaidCents: 86_400,
    payments: [{ amountCents: 86_400, method: "stripe", daysAgo: 4 }],
    lines: [
      {
        kind: "equipment",
        description: "Lounge modules",
        quantity: "6",
        unit: "each",
        unitPriceCents: 12_000,
        lineTotalCents: 72_000,
      },
      {
        kind: "labor",
        description: "Gala load-in",
        quantity: "6",
        unit: "hour",
        unitPriceCents: 2_400,
        lineTotalCents: 14_400,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2413",
    client: "Pier 17 Events",
    status: "sent",
    jobName: "Brooklyn Holiday Market",
    subtotalCents: 132_000,
    taxCents: 0,
    totalCents: 132_000,
    dueDaysFromReference: 18,
    sentDaysAgo: 3,
    lines: [
      {
        kind: "equipment",
        description: "Tent + railing package",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 98_000,
        lineTotalCents: 98_000,
      },
      {
        kind: "labor",
        description: "Install labor",
        quantity: "12",
        unit: "hour",
        unitPriceCents: 2_833,
        lineTotalCents: 34_000,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2414",
    client: "Summit Brands",
    status: "void",
    subtotalCents: 12_000,
    taxCents: 0,
    totalCents: 12_000,
    dueDaysFromReference: 30,
    sentDaysAgo: 20,
    lines: [
      {
        kind: "fee",
        description: "Cancelled rush fee (void)",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 12_000,
        lineTotalCents: 12_000,
      },
    ],
  },
  {
    invoiceNumber: "NL-INV-2415",
    client: "Metro Events Group",
    status: "paid",
    jobName: "LGA Charter Show",
    subtotalCents: 245_000,
    taxCents: 0,
    totalCents: 245_000,
    dueDaysFromReference: -3,
    sentDaysAgo: 30,
    amountPaidCents: 245_000,
    payments: [{ amountCents: 245_000, method: "ach", daysAgo: 28 }],
    lines: [
      {
        kind: "equipment",
        description: "Airport charter kit",
        quantity: "1",
        unit: "flat",
        unitPriceCents: 180_000,
        lineTotalCents: 180_000,
      },
      {
        kind: "labor",
        description: "Badge escort labor",
        quantity: "25",
        unit: "hour",
        unitPriceCents: 2_600,
        lineTotalCents: 65_000,
      },
    ],
  },
];