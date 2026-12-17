/**
 * Static fixture definitions for Northline rich seed (see seed-northline.ts).
 * Day offsets are relative to the sandbox fixture reference instant.
 */

export type NorthlineClientSeed = {
  name: string;
  contacts: { email: string; first: string; last: string; title: string }[];
};

export const NORTHLINE_EXTRA_CLIENTS: NorthlineClientSeed[] = [
  {
    name: "Metro Events Group",
    contacts: [
      {
        email: "nina@metroevents.test",
        first: "Nina",
        last: "Okafor",
        title: "POC",
      },
      {
        email: "omar@metroevents.test",
        first: "Omar",
        last: "Velez",
        title: "Producer",
      },
    ],
  },
  {
    name: "Luna Hospitality NYC",
    contacts: [
      {
        email: "tessa@luna.test",
        first: "Tessa",
        last: "Morales",
        title: "POC",
      },
    ],
  },
  {
    name: "Vantage Experiential",
    contacts: [
      {
        email: "marco@vantage.test",
        first: "Marco",
        last: "Silva",
        title: "POC",
      },
    ],
  },
  {
    name: "Brightline Activations",
    contacts: [
      {
        email: "priya@brightline.test",
        first: "Priya",
        last: "Shah",
        title: "POC",
      },
    ],
  },
];

export type NorthlineJobSeed = {
  name: string;
  client: string;
  status: string;
  poc: string;
  start: number;
  end: number;
  liS: number;
  liE: number;
  loS: number;
  loE: number;
  venue: string;
  notes: string;
  createdDaysAgo: number;
};

export const NORTHLINE_JOBS: NorthlineJobSeed[] = [
  {
    name: "Outdoor Patio Activation",
    client: "Summit Brands",
    status: "draft",
    poc: "Alex Chen",
    start: 28,
    end: 29,
    liS: 27,
    liE: 28,
    loS: 29,
    loE: 30,
    venue: "440 Lafayette St, New York, NY",
    notes: "Client request — awaiting manager accept.",
    createdDaysAgo: 2,
  },
  {
    name: "Newark Convention Pop-Up",
    client: "Brightline Activations",
    status: "draft",
    poc: "Priya Shah",
    start: 21,
    end: 22,
    liS: 20,
    liE: 21,
    loS: 22,
    loE: 23,
    venue: "1 Gateway Center, Newark, NJ",
    notes: "Portal draft — waiting on SKU confirmation.",
    createdDaysAgo: 1,
  },
  {
    name: "Campus Pop-Up",
    client: "Summit Brands",
    status: "upcoming",
    poc: "Alex Chen",
    start: 14,
    end: 15,
    liS: 1,
    liE: 2,
    loS: 3,
    loE: 4,
    venue: "1 University Pl, New York, NY",
    notes: "Partial load — coolers still on the pull list.",
    createdDaysAgo: 12,
  },
  {
    name: "Javits Vendor Alley",
    client: "Vantage Experiential",
    status: "upcoming",
    poc: "Marco Silva",
    start: 1,
    end: 2,
    liS: 0,
    liE: 1,
    loS: 1,
    loE: 2,
    venue: "Javits Center, New York, NY",
    notes: "Deck modules staged — fleet assignment pending.",
    createdDaysAgo: 8,
  },
  {
    name: "Hudson Lounge Install",
    client: "Luna Hospitality NYC",
    status: "upcoming",
    poc: "Tessa Morales",
    start: 2,
    end: 3,
    liS: 1,
    liE: 2,
    loS: 3,
    loE: 4,
    venue: "350 Hudson St, New York, NY",
    notes: "Tomorrow load-in — COI on file.",
    createdDaysAgo: 6,
  },
  {
    name: "Waterfront Festival",
    client: "Summit Brands",
    status: "ready",
    poc: "Jordan Lee",
    start: 5,
    end: 6,
    liS: 4,
    liE: 5,
    loS: 6,
    loE: 7,
    venue: "Pier 76, New York, NY",
    notes: "Fully staged — auto-ready.",
    createdDaysAgo: 20,
  },
  {
    name: "LIC Truss Pre-Rig",
    client: "Metro Events Group",
    status: "ready",
    poc: "Nina Okafor",
    start: 0,
    end: 2,
    liS: -1,
    liE: 0,
    loS: 1,
    loE: 2,
    venue: "5-25 46th Ave, Long Island City, NY",
    notes: "Truss and LED cases loaded — out to LIC warehouse rig.",
    createdDaysAgo: 9,
  },
  {
    name: "Showroom Load-In",
    client: "Harbor Co.",
    status: "ready",
    poc: "Sam Rivera",
    start: 0,
    end: 1,
    liS: -1,
    liE: 0,
    loS: 0,
    loE: 1,
    venue: "550 Washington St, New York, NY",
    notes: "Harbor showroom — risers on truck for today's install.",
    createdDaysAgo: 7,
  },
  {
    name: "SoHo Mirror Pop-Up",
    client: "Harbor Co.",
    status: "ready",
    poc: "Sam Rivera",
    start: -5,
    end: -4,
    liS: -6,
    liE: -5,
    loS: -4,
    loE: -3,
    venue: "72 Spring St, New York, NY",
    notes: "Strike complete; two mirror panels not checked in yet.",
    createdDaysAgo: 14,
  },
  {
    name: "Trade Show Wrap",
    client: "Summit Brands",
    status: "completed",
    poc: "Alex Chen",
    start: -14,
    end: -12,
    liS: -15,
    liE: -14,
    loS: -12,
    loE: -11,
    venue: "Javits Center, New York, NY",
    notes: "Wrapped. Locks released.",
    createdDaysAgo: 25,
  },
  {
    name: "Governors Ball Archive",
    client: "Summit Brands",
    status: "completed",
    poc: "Jordan Lee",
    start: -21,
    end: -19,
    liS: -22,
    liE: -21,
    loS: -19,
    loE: -18,
    venue: "Flushing Meadows, Queens, NY",
    notes: "Strike invoiced — NL-INV-2388 sent.",
    createdDaysAgo: 30,
  },
];