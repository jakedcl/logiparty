/**
 * Rich seed for the public-demo narrative org: Northline Logistics.
 * Generic clients (Summit Brands, Harbor Co.) — matches /demo scenario.
 *
 * Called after base seedOrg(NORTHLINE). Safe to re-run.
 */
import {
  NORTHLINE_CLIENT_ITEM_PHOTOS,
  NORTHLINE_DAMAGE_PHOTO,
  NORTHLINE_RECEIPT_PHOTOS,
  NORTHLINE_RECEIVING_PHOTO,
} from "../demo/seed-photo-keys";
import {
  NORTHLINE_EXTRA_INVOICES,
  NORTHLINE_EXTRA_QUOTES,
} from "./seed-northline-commercial-data";
import { NORTHLINE_EXTRA_CLIENTS, NORTHLINE_JOBS } from "./seed-northline-data";
import { seedNorthlineWalkthrough } from "./seed-northline-walkthrough";
import { DEFAULT_TIME_ZONE, dateKeyIn } from "../time/zone";
import {
  fixtureDate,
  monthLabel,
  previousMonthKey,
  previousMonthLastDayKey,
} from "../northline-sandbox/fixture-date";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sql = any;

export type NorthlineSeedScope = {
  slug?: string;
  email?: (baseEmail: string) => string;
};

const WAREHOUSE = "1200 Dock Rd, Brooklyn, NY";

function resolveNorthlineSeedScope(scope?: NorthlineSeedScope) {
  const slug = scope?.slug ?? "northline";
  const email = scope?.email ?? ((base: string) => base);
  return { slug, email };
}

type CrewSeed = { email: string; phase: string; role: string; hours?: string };

async function seedJobCrew(
  sql: Sql,
  slug: string,
  jobName: string,
  assignments: CrewSeed[]
) {
  await sql`
    DELETE FROM job_assignments ja
    USING jobs j, organizations o
    WHERE ja.job_id = j.id AND j.org_id = o.id
      AND o.slug = ${slug} AND j.name = ${jobName}
  `;
  for (const c of assignments) {
    await sql`
      INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role)
      SELECT j.id, j.org_id, u.id, ${c.phase}, ${c.role}
      FROM jobs j
      JOIN organizations o ON o.id = j.org_id
      JOIN users u ON u.email = ${c.email}
      WHERE o.slug = ${slug} AND j.name = ${jobName}
      ON CONFLICT (job_id, user_id, phase) DO UPDATE SET
        assigned_role = EXCLUDED.assigned_role
    `;
    if (c.hours) {
      await sql`
        UPDATE job_assignments ja
        SET actual_hours = ${c.hours}::numeric
        FROM jobs j, organizations o, users u
        WHERE ja.job_id = j.id
          AND j.org_id = o.id
          AND o.slug = ${slug}
          AND j.name = ${jobName}
          AND ja.user_id = u.id
          AND u.email = ${c.email}
          AND ja.phase = ${c.phase}
      `;
    }
  }
}

async function seedJobFleet(
  sql: Sql,
  slug: string,
  jobName: string,
  vehicleNames: string[]
) {
  for (const truck of vehicleNames) {
    await sql`
      INSERT INTO job_fleet_assignments (job_id, fleet_vehicle_id, org_id)
      SELECT j.id, f.id, j.org_id
      FROM jobs j
      JOIN organizations o ON o.id = j.org_id
      JOIN fleet_vehicles f ON f.org_id = o.id AND f.name = ${truck}
      WHERE o.slug = ${slug} AND j.name = ${jobName}
      ON CONFLICT DO NOTHING
    `;
  }
}

async function ensureClientCompany(sql: Sql, slug: string, name: string) {
  await sql`
    INSERT INTO client_companies (org_id, name)
    SELECT o.id, ${name}
    FROM organizations o
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM client_companies c
        WHERE c.org_id = o.id AND c.name = ${name}
      )
  `;
}

export async function seedNorthlineRich(
  sql: Sql,
  passwordHash: string,
  reference: Date = new Date(),
  scope?: NorthlineSeedScope
) {
  const { slug, email: em } = resolveNorthlineSeedScope(scope);
  const harborSam = em("sam@harbor.test");
  const morgan = em("morgan@northline.test");
  const dana = em("dana@northline.test");
  const pat = em("pat@northline.test");
  const alex = em("alex@summit.test");

  await sql`
    INSERT INTO users (email, password_hash, first_name, last_name)
    VALUES (${harborSam}, ${passwordHash}, 'Sam', 'Rivera')
    ON CONFLICT (email) DO UPDATE SET
      password_hash = EXCLUDED.password_hash,
      first_name = EXCLUDED.first_name,
      last_name = EXCLUDED.last_name
  `;

  await sql`
    INSERT INTO client_companies (org_id, name)
    SELECT o.id, 'Harbor Co.'
    FROM organizations o
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM client_companies c
        WHERE c.org_id = o.id AND c.name = 'Harbor Co.'
      )
  `;

  await sql`
    INSERT INTO org_memberships (org_id, user_id, is_org_admin, is_manager, is_staff, is_client)
    SELECT o.id, u.id, false, false, false, true
    FROM organizations o, users u
    WHERE o.slug = ${slug} AND u.email = ${harborSam}
    ON CONFLICT (org_id, user_id) DO UPDATE SET is_client = true
  `;

  await sql`
    INSERT INTO client_users (org_id, user_id, client_company_id, title)
    SELECT o.id, u.id, c.id, 'POC'
    FROM organizations o
    JOIN users u ON u.email = ${harborSam}
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Harbor Co.'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM client_users cu
        WHERE cu.org_id = o.id AND cu.user_id = u.id
      )
  `;

  for (const client of NORTHLINE_EXTRA_CLIENTS) {
    await ensureClientCompany(sql, slug, client.name);
    for (const contact of client.contacts) {
      const contactEmail = em(contact.email);
      await sql`
        INSERT INTO users (email, password_hash, first_name, last_name)
        VALUES (${contactEmail}, ${passwordHash}, ${contact.first}, ${contact.last})
        ON CONFLICT (email) DO UPDATE SET
          password_hash = EXCLUDED.password_hash,
          first_name = EXCLUDED.first_name,
          last_name = EXCLUDED.last_name
      `;
      await sql`
        INSERT INTO org_memberships (org_id, user_id, is_org_admin, is_manager, is_staff, is_client)
        SELECT o.id, u.id, false, false, false, true
        FROM organizations o, users u
        WHERE o.slug = ${slug} AND u.email = ${contactEmail}
        ON CONFLICT (org_id, user_id) DO UPDATE SET is_client = true
      `;
      await sql`
        INSERT INTO client_users (org_id, user_id, client_company_id, title)
        SELECT o.id, u.id, c.id, ${contact.title}
        FROM organizations o
        JOIN users u ON u.email = ${contactEmail}
        JOIN client_companies c ON c.org_id = o.id AND c.name = ${client.name}
        WHERE o.slug = ${slug}
        ON CONFLICT (client_company_id, user_id) DO UPDATE SET title = EXCLUDED.title
      `;
    }
  }

  const summitItems = [
    [
      "SB-BAR-01",
      "Branded Bar",
      10,
      "Activation bar unit",
      "LIC · Rack B3 · Bay 2",
    ],
    [
      "SB-COOLER-24",
      "Rolling Cooler",
      36,
      "24-can rolling cooler",
      "Aisle C · Rack 1 · Shelf A",
    ],
    [
      "SB-HIGHBOY",
      "Highboy Table",
      20,
      "Cocktail highboy",
      "Aisle B · Rack 2 · Bay 1",
    ],
    [
      "SB-BANNER",
      "Backdrop Banner",
      12,
      "10ft tension backdrop",
      "Aisle D · Rack 6 · Shelf C",
    ],
    [
      "SB-LOUNGE",
      "Lounge Sofa",
      8,
      "Modular lounge",
      "Aisle A · Rack 3 · Bay 4",
    ],
    [
      "SB-TENT",
      "10x10 Tent Kit",
      6,
      "Pop-up tent frame + top",
      "Aisle D · Rack 7 · Bay 2",
    ],
    [
      "SB-COUNTER",
      "Sampling Counter",
      10,
      "Portable tasting counter",
      "Aisle B · Rack 4 · Shelf B",
    ],
  ] as const;

  for (const [sku, name, qty, description, warehouseLocation] of summitItems) {
    await sql`
      INSERT INTO client_inventory_items (
        org_id, client_company_id, sku, name, description, total_quantity
      )
      SELECT o.id, c.id, ${sku}, ${name}, ${description}, ${qty}
      FROM organizations o
      JOIN client_companies c ON c.org_id = o.id AND c.name = 'Summit Brands'
      WHERE o.slug = ${slug}
        AND NOT EXISTS (
          SELECT 1 FROM client_inventory_items i
          WHERE i.org_id = o.id AND i.client_company_id = c.id AND i.sku = ${sku}
        )
    `;
    await sql`
      UPDATE client_inventory_items i
      SET
        name = ${name},
        description = ${description},
        total_quantity = ${qty},
        warehouse_location = ${warehouseLocation},
        photo_storage_key = ${NORTHLINE_CLIENT_ITEM_PHOTOS[sku] ?? null}
      FROM organizations o, client_companies c
      WHERE i.org_id = o.id
        AND o.slug = ${slug}
        AND c.id = i.client_company_id
        AND c.name = 'Summit Brands'
        AND i.sku = ${sku}
    `;
  }

  const harborItems = [
    [
      "HC-RISER",
      "Riser Section",
      12,
      "4ft deck section",
      "LIC · Rack A2 · Level 2",
    ],
    [
      "HC-MIRROR",
      "Mirror Panel",
      16,
      "4x8 mirror panel",
      "Aisle E · Rack 5 · Shelf B",
    ],
    [
      "HC-CHAIR",
      "Lounge Chair",
      18,
      "Venue lounge chair",
      "Aisle A · Rack 1 · Bay 3",
    ],
    [
      "HC-TABLE",
      "Display Table",
      14,
      "4ft folding display",
      "Aisle E · Rack 4 · Shelf A",
    ],
    [
      "HC-CARPET",
      "Carpet Tile Bundle",
      24,
      "Branded carpet tiles",
      "Aisle E · Rack 6 · Bay 1",
    ],
  ] as const;

  for (const [sku, name, qty, description, warehouseLocation] of harborItems) {
    await sql`
      INSERT INTO client_inventory_items (
        org_id, client_company_id, sku, name, description, total_quantity
      )
      SELECT o.id, c.id, ${sku}, ${name}, ${description}, ${qty}
      FROM organizations o
      JOIN client_companies c ON c.org_id = o.id AND c.name = 'Harbor Co.'
      WHERE o.slug = ${slug}
        AND NOT EXISTS (
          SELECT 1 FROM client_inventory_items i
          WHERE i.org_id = o.id AND i.client_company_id = c.id AND i.sku = ${sku}
        )
    `;
    await sql`
      UPDATE client_inventory_items i
      SET
        warehouse_location = ${warehouseLocation},
        photo_storage_key = ${NORTHLINE_CLIENT_ITEM_PHOTOS[sku] ?? null}
      FROM organizations o, client_companies c
      WHERE i.org_id = o.id
        AND o.slug = ${slug}
        AND c.id = i.client_company_id
        AND c.name = 'Harbor Co.'
        AND i.sku = ${sku}
    `;
  }

  const extraClientCatalog: {
    company: string;
    items: readonly (readonly [string, string, number, string, string])[];
  }[] = [
    {
      company: "Metro Events Group",
      items: [
        ["ME-TRUSS", "Truss Crate", 14, "10ft box truss sections", "LIC · Rack C1 · Bay 4"],
        ["ME-LED", "LED Wall Case", 8, "2x2 panel road case", "LIC · Rack C2 · Shelf A"],
      ],
    },
    {
      company: "Luna Hospitality NYC",
      items: [
        ["LH-SOFA", "Modular Sofa", 10, "Velvet lounge module", "LIC · Rack D2 · Bay 1"],
        ["LH-TABLE", "Cocktail Table", 24, "30in highboy", "LIC · Rack D1 · Shelf B"],
      ],
    },
    {
      company: "Vantage Experiential",
      items: [
        ["VX-STAGE", "Staging Deck", 16, "4x4 deck tile", "LIC · Rack E3 · Floor"],
      ],
    },
    {
      company: "Brightline Activations",
      items: [
        ["BL-PALLET", "Brand Crate Pallet", 20, "Mixed POP collateral", "LIC · Rack F1 · Dock"],
        ["BL-TENT", "10x10 Pop-Up Tent", 8, "Branded canopy kit", "LIC · Rack F2 · Bay 2"],
      ],
    },
    {
      company: "Pier 17 Events",
      items: [
        ["P17-RAIL", "Deck Railing Kit", 12, "Modular railing sections", "LIC · Rack G1 · Dock"],
        ["P17-LIGHT", "String Light Case", 16, "LED string kits", "LIC · Rack G2 · Shelf A"],
      ],
    },
    {
      company: "Capitol Collective",
      items: [
        ["CC-PODIUM", "Branded Podium", 6, "Custom wrap podium", "LIC · Rack H1 · Bay 1"],
        ["CC-STANCH", "Velvet Stanchion", 40, "Queue stanchion sets", "LIC · Rack H2 · Floor"],
      ],
    },
    {
      company: "Riverside Attractions",
      items: [
        ["RA-KEG", "Keg Cooler Cart", 10, "Insulated keg cart", "LIC · Rack I1 · Bay 3"],
        ["RA-TABLE", "Folding Pub Table", 30, "High-top folding tables", "LIC · Rack I2 · Shelf B"],
      ],
    },
    {
      company: "Atlas Brandworks",
      items: [
        ["AB-SHELF", "Modular Shelf Unit", 14, "Retail shelving module", "LIC · Rack J1 · Bay 2"],
        ["AB-SAMPLE", "Sampling Counter", 8, "Counter with cold well", "LIC · Rack J2 · Dock"],
      ],
    },
  ];

  for (const group of extraClientCatalog) {
    for (const [sku, name, qty, description, warehouseLocation] of group.items) {
      await sql`
        INSERT INTO client_inventory_items (
          org_id, client_company_id, sku, name, description, total_quantity
        )
        SELECT o.id, c.id, ${sku}, ${name}, ${description}, ${qty}
        FROM organizations o
        JOIN client_companies c ON c.org_id = o.id AND c.name = ${group.company}
        WHERE o.slug = ${slug}
          AND NOT EXISTS (
            SELECT 1 FROM client_inventory_items i
            WHERE i.org_id = o.id AND i.client_company_id = c.id AND i.sku = ${sku}
          )
      `;
      await sql`
        UPDATE client_inventory_items i
        SET
          name = ${name},
          description = ${description},
          total_quantity = ${qty},
          warehouse_location = ${warehouseLocation},
          photo_storage_key = ${NORTHLINE_CLIENT_ITEM_PHOTOS[sku] ?? null}
        FROM organizations o, client_companies c
        WHERE i.org_id = o.id
          AND o.slug = ${slug}
          AND c.id = i.client_company_id
          AND c.name = ${group.company}
          AND i.sku = ${sku}
      `;
    }
  }

  const orgItems = [
    ["DOLLY-01", "Dolly", 40, "Warehouse dolly", "Main floor · Aisle A · Bay 1"],
    ["RAMP-01", "Load Ramp", 8, "Aluminum ramp", "Dock row · Bay 3"],
    ["CART-01", "Utility Cart", 12, "3-shelf cart", "Main floor · Aisle C"],
    [
      "STRAP-01",
      "Ratchet Strap Pack",
      50,
      "Pack of 4",
      "Aisle F · Rack 2 · Shelf A",
    ],
    [
      "HANDTRUCK-01",
      "Hand Truck",
      18,
      "Two-wheel",
      "Dock row · Bay 1 · Cage",
    ],
    ["BLANKET-01", "Moving Blanket Stack", 120, "Furniture blankets", "Aisle G · Rack 1"],
    ["PALLET-01", "Heat-Treated Pallet", 80, "48x40 pallet", "Dock row · Staging"],
    ["WRAP-01", "Shrink Wrap Roll", 36, "18in industrial wrap", "Aisle F · Shelf C"],
  ] as const;

  for (const [sku, name, qty, description, warehouseLocation] of orgItems) {
    await sql`
      INSERT INTO inventory_items (org_id, sku, name, description, total_quantity)
      SELECT o.id, ${sku}, ${name}, ${description}, ${qty}
      FROM organizations o
      WHERE o.slug = ${slug}
        AND NOT EXISTS (
          SELECT 1 FROM inventory_items i
          WHERE i.org_id = o.id AND i.sku = ${sku}
        )
    `;
    await sql`
      UPDATE inventory_items i
      SET
        name = ${name},
        description = ${description},
        total_quantity = ${qty},
        warehouse_location = ${warehouseLocation}
      FROM organizations o
      WHERE i.org_id = o.id AND o.slug = ${slug} AND i.sku = ${sku}
    `;
  }

  const fleet = [
    ["Box Truck 12", "NL-012", "26ft box"],
    ["Box Truck 18", "NL-018", "Liftgate"],
    ["Cargo Van 4", "NL-004", "High roof"],
    ["Sprinter 7", "NL-007", "Crew van"],
    ["Box Truck 22", "NL-022", "26ft with liftgate"],
    ["Cargo Van 9", "NL-009", "Low-roof van"],
    ["Stakebed 3", "NL-003", "Flatbed stakebed"],
  ] as const;

  for (const [name, plate, description] of fleet) {
    await sql`
      INSERT INTO fleet_vehicles (org_id, name, plate, description, is_active)
      SELECT o.id, ${name}, ${plate}, ${description}, true
      FROM organizations o
      WHERE o.slug = ${slug}
        AND NOT EXISTS (
          SELECT 1 FROM fleet_vehicles f
          WHERE f.org_id = o.id AND f.name = ${name}
        )
    `;
  }

  const jobs = NORTHLINE_JOBS;

  const jobRequirements: Record<
    string,
    {
      coiRequired: boolean;
      coiReceived: boolean;
      deliveryType: string | null;
      boothOrRoom: string | null;
      venueLogisticsNotes: string | null;
    }
  > = {
    "Outdoor Patio Activation": {
      coiRequired: true,
      coiReceived: false,
      deliveryType: "venue",
      boothOrRoom: "Patio 2",
      venueLogisticsNotes:
        "Elevator 9 ft max height; outdoor power drop at north entrance.",
    },
    "Campus Pop-Up": {
      coiRequired: true,
      coiReceived: false,
      deliveryType: "advance_warehouse",
      boothOrRoom: "Student Union lawn",
      venueLogisticsNotes:
        "Advance to campus receiving dock Mon 8–11 AM; marshaling on green.",
    },
    "Waterfront Festival": {
      coiRequired: true,
      coiReceived: true,
      deliveryType: "venue",
      boothOrRoom: "Pier deck A-12",
      venueLogisticsNotes:
        "Freight elevator to pier level; dock doors 4–6; no idling after 7 PM.",
    },
    "Showroom Load-In": {
      coiRequired: false,
      coiReceived: false,
      deliveryType: "marshaling_yard",
      boothOrRoom: "Showroom level 2",
      venueLogisticsNotes:
        "Service elevator max 1,200 lbs; stretch wrap remaining on risers.",
    },
    "Trade Show Wrap": {
      coiRequired: true,
      coiReceived: true,
      deliveryType: "venue",
      boothOrRoom: "Hall 2 · 204",
      venueLogisticsNotes: "Javits marshaling lot C — strike crew met dock 18.",
    },
    "Newark Convention Pop-Up": {
      coiRequired: true,
      coiReceived: false,
      deliveryType: "venue",
      boothOrRoom: "Hall A · 108",
      venueLogisticsNotes: "Freight dock B; marshaling before 6 AM.",
    },
    "Javits Vendor Alley": {
      coiRequired: true,
      coiReceived: true,
      deliveryType: "marshaling_yard",
      boothOrRoom: "Vendor aisle 14",
      venueLogisticsNotes: "Union crew on site after 10 AM.",
    },
    "Hudson Lounge Install": {
      coiRequired: true,
      coiReceived: true,
      deliveryType: "venue",
      boothOrRoom: "Penthouse lounge",
      venueLogisticsNotes: "Freight elevator booking #8841.",
    },
    "LIC Truss Pre-Rig": {
      coiRequired: false,
      coiReceived: false,
      deliveryType: "advance_warehouse",
      boothOrRoom: "Rig floor",
      venueLogisticsNotes: "LIC warehouse — harness inspection on file.",
    },
    "SoHo Mirror Pop-Up": {
      coiRequired: true,
      coiReceived: true,
      deliveryType: "venue",
      boothOrRoom: "Ground retail",
      venueLogisticsNotes: "Curbside load zone before 11 AM only.",
    },
    "Governors Ball Archive": {
      coiRequired: true,
      coiReceived: true,
      deliveryType: "venue",
      boothOrRoom: "Backstage compound",
      venueLogisticsNotes: "Strike completed; client signed release.",
    },
  };

  for (const job of jobs) {
    const jobStart = fixtureDate(reference, job.start, 10);
    const jobEnd = fixtureDate(reference, job.end, 22);
    const liStart = fixtureDate(reference, job.liS, 7);
    const liEnd = fixtureDate(reference, job.liE, 11);
    const loStart = fixtureDate(reference, job.loS, 18);
    const loEnd = fixtureDate(reference, job.loE, 22);
    const createdAt = fixtureDate(reference, -job.createdDaysAgo);

    await sql`
      INSERT INTO jobs (
        org_id, client_company_id, name, status,
        job_start, job_end, load_in_start, load_in_end,
        load_out_start, load_out_end, client_poc_name, notes, created_by, created_at
      )
      SELECT
        o.id, c.id, ${job.name}, ${job.status}::job_status,
        ${jobStart}, ${jobEnd}, ${liStart}, ${liEnd},
        ${loStart}, ${loEnd}, ${job.poc}, ${job.notes}, u.id, ${createdAt}
      FROM organizations o
      JOIN client_companies c ON c.org_id = o.id AND c.name = ${job.client}
      JOIN users u ON u.email = ${morgan}
      WHERE o.slug = ${slug}
        AND NOT EXISTS (
          SELECT 1 FROM jobs j WHERE j.org_id = o.id AND j.name = ${job.name}
        )
    `;

    await sql`
      UPDATE jobs j
      SET
        status = ${job.status}::job_status,
        job_start = ${jobStart},
        job_end = ${jobEnd},
        load_in_start = ${liStart},
        load_in_end = ${liEnd},
        load_out_start = ${loStart},
        load_out_end = ${loEnd},
        client_poc_name = ${job.poc},
        notes = ${job.notes},
        created_at = ${createdAt},
        updated_at = ${createdAt}
      FROM organizations o
      WHERE j.org_id = o.id AND o.slug = ${slug} AND j.name = ${job.name}
    `;

    await sql`
      INSERT INTO job_locations (job_id, org_id, label, address, sort_order)
      SELECT j.id, j.org_id, 'Warehouse', ${WAREHOUSE}, 0
      FROM jobs j
      JOIN organizations o ON o.id = j.org_id
      WHERE o.slug = ${slug} AND j.name = ${job.name}
        AND NOT EXISTS (
          SELECT 1 FROM job_locations l
          WHERE l.job_id = j.id AND l.label = 'Warehouse'
        )
    `;

    await sql`
      INSERT INTO job_locations (job_id, org_id, label, address, sort_order)
      SELECT j.id, j.org_id, 'Venue', ${job.venue}, 1
      FROM jobs j
      JOIN organizations o ON o.id = j.org_id
      WHERE o.slug = ${slug} AND j.name = ${job.name}
        AND NOT EXISTS (
          SELECT 1 FROM job_locations l
          WHERE l.job_id = j.id AND l.label = 'Venue'
        )
    `;

    const req = jobRequirements[job.name];
    if (req) {
      await sql`
        UPDATE jobs j
        SET
          coi_required = ${req.coiRequired},
          coi_received = ${req.coiReceived},
          delivery_type = ${req.deliveryType},
          booth_or_room = ${req.boothOrRoom},
          venue_logistics_notes = ${req.venueLogisticsNotes}
        FROM organizations o
        WHERE j.org_id = o.id AND o.slug = ${slug} AND j.name = ${job.name}
      `;
    }
  }

  const readyLines: {
    sku: string;
    type: "client" | "org";
    a: number;
    l: number;
  }[] = [
    { sku: "SB-BAR-01", type: "client", a: 3, l: 3 },
    { sku: "SB-HIGHBOY", type: "client", a: 8, l: 8 },
    { sku: "SB-LOUNGE", type: "client", a: 4, l: 4 },
    { sku: "DOLLY-01", type: "org", a: 10, l: 10 },
    { sku: "RAMP-01", type: "org", a: 2, l: 2 },
  ];

  for (const line of readyLines) {
    if (line.type === "client") {
      await sql`
        INSERT INTO job_inventory_lines (
          job_id, org_id, item_type, client_item_id, org_item_id,
          quantity_assigned, quantity_loaded
        )
        SELECT j.id, j.org_id, 'client', i.id, NULL, ${line.a}, ${line.l}
        FROM jobs j
        JOIN organizations o ON o.id = j.org_id
        JOIN client_inventory_items i ON i.org_id = o.id AND i.sku = ${line.sku}
        WHERE o.slug = ${slug} AND j.name = 'Waterfront Festival'
          AND NOT EXISTS (
            SELECT 1 FROM job_inventory_lines l
            WHERE l.job_id = j.id AND l.client_item_id = i.id
          )
      `;
      await sql`
        UPDATE job_inventory_lines l
        SET quantity_assigned = ${line.a}, quantity_loaded = ${line.l}
        FROM jobs j, organizations o, client_inventory_items i
        WHERE l.job_id = j.id
          AND j.org_id = o.id
          AND o.slug = ${slug}
          AND j.name = 'Waterfront Festival'
          AND l.client_item_id = i.id
          AND i.sku = ${line.sku}
      `;
    } else {
      await sql`
        INSERT INTO job_inventory_lines (
          job_id, org_id, item_type, client_item_id, org_item_id,
          quantity_assigned, quantity_loaded
        )
        SELECT j.id, j.org_id, 'org', NULL, i.id, ${line.a}, ${line.l}
        FROM jobs j
        JOIN organizations o ON o.id = j.org_id
        JOIN inventory_items i ON i.org_id = o.id AND i.sku = ${line.sku}
        WHERE o.slug = ${slug} AND j.name = 'Waterfront Festival'
          AND NOT EXISTS (
            SELECT 1 FROM job_inventory_lines l
            WHERE l.job_id = j.id AND l.org_item_id = i.id
          )
      `;
      await sql`
        UPDATE job_inventory_lines l
        SET quantity_assigned = ${line.a}, quantity_loaded = ${line.l}
        FROM jobs j, organizations o, inventory_items i
        WHERE l.job_id = j.id
          AND j.org_id = o.id
          AND o.slug = ${slug}
          AND j.name = 'Waterfront Festival'
          AND l.org_item_id = i.id
          AND i.sku = ${line.sku}
      `;
    }
  }

  for (const truck of ["Box Truck 12", "Sprinter 7"]) {
    await sql`
      INSERT INTO job_fleet_assignments (job_id, fleet_vehicle_id, org_id)
      SELECT j.id, f.id, j.org_id
      FROM jobs j
      JOIN organizations o ON o.id = j.org_id
      JOIN fleet_vehicles f ON f.org_id = o.id AND f.name = ${truck}
      WHERE o.slug = ${slug} AND j.name = 'Waterfront Festival'
      ON CONFLICT DO NOTHING
    `;
  }

  const crew: { email: string; phase: string; role: string }[] = [
    { email: morgan, phase: "LoadIn", role: "Lead" },
    { email: em("chris@northline.test"), phase: "LoadIn", role: "Driver" },
    { email: em("pat@northline.test"), phase: "LoadIn", role: "Laborer" },
    { email: dana, phase: "LoadOut", role: "Lead" },
    { email: em("jamie@northline.test"), phase: "LoadOut", role: "Driver" },
    { email: em("pat@northline.test"), phase: "LoadOut", role: "Laborer" },
  ];

  await sql`
    DELETE FROM job_assignments ja
    USING jobs j, organizations o
    WHERE ja.job_id = j.id AND j.org_id = o.id
      AND o.slug = ${slug} AND j.name = 'Waterfront Festival'
  `;

  for (const c of crew) {
    await sql`
      INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role)
      SELECT j.id, j.org_id, u.id, ${c.phase}, ${c.role}
      FROM jobs j
      JOIN organizations o ON o.id = j.org_id
      JOIN users u ON u.email = ${c.email}
      WHERE o.slug = ${slug} AND j.name = 'Waterfront Festival'
      ON CONFLICT (job_id, user_id, phase) DO UPDATE SET
        assigned_role = EXCLUDED.assigned_role
    `;
  }

  // Dual role: managers who appear on crew also need is_staff for My Jobs / picker realism
    await sql`
    UPDATE org_memberships m
    SET is_staff = true, is_manager = true
    FROM organizations o, users u
    WHERE m.org_id = o.id
      AND m.user_id = u.id
      AND o.slug = ${slug}
      AND u.email IN (${morgan}, ${dana})
  `;

  const crewHours: { email: string; phase: string; hours: string }[] = [
    { email: morgan, phase: "LoadIn", hours: "6.50" },
    { email: em("chris@northline.test"), phase: "LoadIn", hours: "8.00" },
    { email: pat, phase: "LoadIn", hours: "4.25" },
    { email: dana, phase: "LoadOut", hours: "5.50" },
    { email: em("jamie@northline.test"), phase: "LoadOut", hours: "7.00" },
  ];

  for (const row of crewHours) {
    await sql`
      UPDATE job_assignments ja
      SET actual_hours = ${row.hours}::numeric
      FROM jobs j, organizations o, users u
      WHERE ja.job_id = j.id
        AND j.org_id = o.id
        AND o.slug = ${slug}
        AND j.name = 'Waterfront Festival'
        AND ja.user_id = u.id
        AND u.email = ${row.email}
        AND ja.phase = ${row.phase}
    `;
  }

  const chris = em("chris@northline.test");
  const jamie = em("jamie@northline.test");

  await seedJobCrew(sql, slug, "Showroom Load-In", [
    { email: dana, phase: "LoadIn", role: "Lead", hours: "5.00" },
    { email: chris, phase: "LoadIn", role: "Driver", hours: "7.50" },
    { email: pat, phase: "LoadIn", role: "Laborer", hours: "6.00" },
    { email: morgan, phase: "LoadOut", role: "Lead", hours: "4.50" },
    { email: jamie, phase: "LoadOut", role: "Driver", hours: "6.25" },
  ]);
  await seedJobFleet(sql, slug, "Showroom Load-In", ["Box Truck 18"]);

  await seedJobCrew(sql, slug, "LIC Truss Pre-Rig", [
    { email: morgan, phase: "LoadIn", role: "Lead", hours: "6.00" },
    { email: pat, phase: "LoadIn", role: "Laborer", hours: "8.00" },
    { email: chris, phase: "LoadIn", role: "Driver", hours: "7.00" },
    { email: dana, phase: "LoadOut", role: "Lead" },
    { email: jamie, phase: "LoadOut", role: "Driver" },
  ]);
  await seedJobFleet(sql, slug, "LIC Truss Pre-Rig", ["Box Truck 12", "Sprinter 7"]);

  await seedJobFleet(sql, slug, "Industry City Block Party", ["Box Truck 18"]);
  await seedJobCrew(sql, slug, "Industry City Block Party", [
    { email: dana, phase: "LoadIn", role: "Lead" },
    { email: chris, phase: "LoadIn", role: "Driver" },
    { email: pat, phase: "LoadIn", role: "Laborer" },
  ]);

  await seedJobFleet(sql, slug, "Battery Park Gala", ["Sprinter 7", "Cargo Van 4"]);
  await seedJobCrew(sql, slug, "Battery Park Gala", [
    { email: morgan, phase: "LoadIn", role: "Lead" },
    { email: jamie, phase: "LoadIn", role: "Driver" },
  ]);

  await seedJobFleet(sql, slug, "NJ Expo Hall Setup", ["Box Truck 12"]);
  await seedJobFleet(sql, slug, "Javits Vendor Alley", ["Stakebed 3"]);
  await seedJobFleet(sql, slug, "Wall St Activation", ["Cargo Van 4"]);

  await seedJobCrew(sql, slug, "SoHo Mirror Pop-Up", [
    { email: dana, phase: "LoadOut", role: "Lead", hours: "5.75" },
    { email: pat, phase: "LoadOut", role: "Laborer", hours: "6.50" },
    { email: jamie, phase: "LoadOut", role: "Driver", hours: "7.25" },
  ]);

  type LineSeed = {
    jobName: string;
    sku: string;
    type: "client" | "org";
    assigned: number;
    loaded: number;
    returned?: number;
    missing?: number;
    damaged?: number;
    returnNotes?: string | null;
    returnCheckedInAt?: Date | null;
  };

  const extraLines: LineSeed[] = [
    {
      jobName: "Showroom Load-In",
      sku: "HC-RISER",
      type: "client",
      assigned: 6,
      loaded: 6,
    },
    {
      jobName: "Showroom Load-In",
      sku: "HC-MIRROR",
      type: "client",
      assigned: 4,
      loaded: 4,
    },
    {
      jobName: "Showroom Load-In",
      sku: "DOLLY-01",
      type: "org",
      assigned: 4,
      loaded: 4,
    },
    {
      jobName: "Campus Pop-Up",
      sku: "SB-COOLER-24",
      type: "client",
      assigned: 20,
      loaded: 12,
    },
    {
      jobName: "Campus Pop-Up",
      sku: "SB-HIGHBOY",
      type: "client",
      assigned: 10,
      loaded: 6,
    },
    {
      jobName: "Trade Show Wrap",
      sku: "SB-BANNER",
      type: "client",
      assigned: 8,
      loaded: 8,
      returned: 5,
      missing: 1,
      damaged: 1,
      returnNotes: "One banner frame bent — client notified at strike.",
      returnCheckedInAt: fixtureDate(reference, -13),
    },
    {
      jobName: "Trade Show Wrap",
      sku: "SB-LOUNGE",
      type: "client",
      assigned: 4,
      loaded: 4,
      returned: 4,
      missing: 0,
      damaged: 0,
      returnNotes: null,
      returnCheckedInAt: fixtureDate(reference, -13),
    },
    {
      jobName: "LIC Truss Pre-Rig",
      sku: "ME-TRUSS",
      type: "client",
      assigned: 8,
      loaded: 8,
    },
    {
      jobName: "LIC Truss Pre-Rig",
      sku: "ME-LED",
      type: "client",
      assigned: 4,
      loaded: 4,
    },
    {
      jobName: "LIC Truss Pre-Rig",
      sku: "DOLLY-01",
      type: "org",
      assigned: 6,
      loaded: 6,
    },
    {
      jobName: "Javits Vendor Alley",
      sku: "VX-STAGE",
      type: "client",
      assigned: 12,
      loaded: 8,
    },
    {
      jobName: "SoHo Mirror Pop-Up",
      sku: "HC-MIRROR",
      type: "client",
      assigned: 6,
      loaded: 6,
      returned: 4,
      missing: 0,
      damaged: 0,
      returnNotes: "Two panels still on truck — expected back tonight.",
      returnCheckedInAt: fixtureDate(reference, -3, 10),
    },
    {
      jobName: "Governors Ball Archive",
      sku: "SB-BAR-01",
      type: "client",
      assigned: 4,
      loaded: 4,
      returned: 4,
      missing: 0,
      damaged: 0,
      returnCheckedInAt: fixtureDate(reference, -18),
    },
  ];

  for (const line of extraLines) {
    const returned = line.returned ?? 0;
    const missing = line.missing ?? 0;
    const damaged = line.damaged ?? 0;
    if (line.type === "client") {
      await sql`
        INSERT INTO job_inventory_lines (
          job_id, org_id, item_type, client_item_id, org_item_id,
          quantity_assigned, quantity_loaded,
          quantity_returned, quantity_missing, quantity_damaged,
          return_notes, return_checked_in_at
        )
        SELECT j.id, j.org_id, 'client', i.id, NULL,
          ${line.assigned}, ${line.loaded},
          ${returned}, ${missing}, ${damaged},
          ${line.returnNotes ?? null}, ${line.returnCheckedInAt ?? null}
        FROM jobs j
        JOIN organizations o ON o.id = j.org_id
        JOIN client_inventory_items i ON i.org_id = o.id AND i.sku = ${line.sku}
        WHERE o.slug = ${slug} AND j.name = ${line.jobName}
          AND NOT EXISTS (
            SELECT 1 FROM job_inventory_lines l
            WHERE l.job_id = j.id AND l.client_item_id = i.id
          )
      `;
      await sql`
        UPDATE job_inventory_lines l
        SET
          quantity_assigned = ${line.assigned},
          quantity_loaded = ${line.loaded},
          quantity_returned = ${returned},
          quantity_missing = ${missing},
          quantity_damaged = ${damaged},
          return_notes = ${line.returnNotes ?? null},
          return_checked_in_at = ${line.returnCheckedInAt ?? null}
        FROM jobs j, organizations o, client_inventory_items i
        WHERE l.job_id = j.id
          AND j.org_id = o.id
          AND o.slug = ${slug}
          AND j.name = ${line.jobName}
          AND l.client_item_id = i.id
          AND i.sku = ${line.sku}
      `;
    } else {
      await sql`
        INSERT INTO job_inventory_lines (
          job_id, org_id, item_type, client_item_id, org_item_id,
          quantity_assigned, quantity_loaded,
          quantity_returned, quantity_missing, quantity_damaged,
          return_notes, return_checked_in_at
        )
        SELECT j.id, j.org_id, 'org', NULL, i.id,
          ${line.assigned}, ${line.loaded},
          ${returned}, ${missing}, ${damaged},
          ${line.returnNotes ?? null}, ${line.returnCheckedInAt ?? null}
        FROM jobs j
        JOIN organizations o ON o.id = j.org_id
        JOIN inventory_items i ON i.org_id = o.id AND i.sku = ${line.sku}
        WHERE o.slug = ${slug} AND j.name = ${line.jobName}
          AND NOT EXISTS (
            SELECT 1 FROM job_inventory_lines l
            WHERE l.job_id = j.id AND l.org_item_id = i.id
          )
      `;
      await sql`
        UPDATE job_inventory_lines l
        SET
          quantity_assigned = ${line.assigned},
          quantity_loaded = ${line.loaded},
          quantity_returned = ${returned},
          quantity_missing = ${missing},
          quantity_damaged = ${damaged},
          return_notes = ${line.returnNotes ?? null},
          return_checked_in_at = ${line.returnCheckedInAt ?? null}
        FROM jobs j, organizations o, inventory_items i
        WHERE l.job_id = j.id
          AND j.org_id = o.id
          AND o.slug = ${slug}
          AND j.name = ${line.jobName}
          AND l.org_item_id = i.id
          AND i.sku = ${line.sku}
      `;
    }
  }

  const inboundReceipts = [
    {
      client: "Summit Brands",
      sku: "SB-COOLER-24",
      qty: 12,
      carrier: "UPS Freight",
      conditionNotes:
        "Cartons intact — one pallet shrink wrap torn; counted at dock.",
      weightLbs: "412.00",
      daysAgo: 6,
      photoKey: NORTHLINE_RECEIPT_PHOTOS["summit-cooler-dock"],
    },
    {
      client: "Summit Brands",
      sku: "SB-BANNER",
      qty: 4,
      carrier: "Pilot Freight",
      conditionNotes: "Frames pre-assembled; minor scuff on one crate corner.",
      weightLbs: "186.50",
      daysAgo: 11,
      photoKey: NORTHLINE_RECEIPT_PHOTOS["summit-banner"],
    },
    {
      client: "Harbor Co.",
      sku: "HC-RISER",
      qty: 6,
      carrier: "Northline LTL",
      conditionNotes: "Deck sections nested; all corners padded.",
      weightLbs: "540.00",
      daysAgo: 3,
      photoKey: NORTHLINE_RECEIPT_PHOTOS["harbor-riser"],
    },
    {
      client: "Metro Events Group",
      sku: "ME-TRUSS",
      qty: 8,
      carrier: "ABF Freight",
      conditionNotes: "Truss crates banded; counted on arrival.",
      weightLbs: "920.00",
      daysAgo: 5,
      photoKey: NORTHLINE_RECEIPT_PHOTOS["metro-truss"],
    },
    {
      client: "Brightline Activations",
      sku: "BL-PALLET",
      qty: 20,
      carrier: "Local courier",
      conditionNotes: "Shrink-wrapped pallet — branding collateral.",
      weightLbs: "310.00",
      daysAgo: 4,
      photoKey: NORTHLINE_RECEIPT_PHOTOS["brightline-pallet"],
    },
  ] as const;

  type ReceiptSeed = (typeof inboundReceipts)[number] & {
    photoKey?: string;
  };

  for (const receipt of inboundReceipts as readonly ReceiptSeed[]) {
    const receivedAt = fixtureDate(reference, -receipt.daysAgo);
    await sql`
      INSERT INTO client_inventory_receipts (
        org_id, client_company_id, client_inventory_item_id,
        quantity_received, carrier, condition_notes, weight_lbs,
        received_by_user_id, created_at
      )
      SELECT o.id, c.id, i.id,
        ${receipt.qty}, ${receipt.carrier}, ${receipt.conditionNotes},
        ${receipt.weightLbs}::numeric, u.id, ${receivedAt}
      FROM organizations o
      JOIN client_companies c ON c.org_id = o.id AND c.name = ${receipt.client}
      JOIN client_inventory_items i
        ON i.org_id = o.id AND i.client_company_id = c.id AND i.sku = ${receipt.sku}
      JOIN users u ON u.email = ${pat}
      WHERE o.slug = ${slug}
        AND NOT EXISTS (
          SELECT 1 FROM client_inventory_receipts r
          WHERE r.org_id = o.id
            AND r.client_company_id = c.id
            AND r.client_inventory_item_id = i.id
            AND r.carrier = ${receipt.carrier}
            AND r.quantity_received = ${receipt.qty}
        )
    `;

    if (receipt.photoKey) {
      await sql`
        INSERT INTO client_inventory_receipt_photos (
          org_id, receipt_id, file_name, storage_key, file_size_bytes, mime_type
        )
        SELECT o.id, r.id, ${NORTHLINE_RECEIVING_PHOTO.fileName}, ${receipt.photoKey}, ${NORTHLINE_RECEIVING_PHOTO.fileSizeBytes}, ${NORTHLINE_RECEIVING_PHOTO.mimeType}
        FROM organizations o
        JOIN client_companies c ON c.org_id = o.id AND c.name = ${receipt.client}
        JOIN client_inventory_items i
          ON i.org_id = o.id AND i.client_company_id = c.id AND i.sku = ${receipt.sku}
        JOIN client_inventory_receipts r
          ON r.org_id = o.id
          AND r.client_company_id = c.id
          AND r.client_inventory_item_id = i.id
          AND r.carrier = ${receipt.carrier}
          AND r.quantity_received = ${receipt.qty}
        WHERE o.slug = ${slug}
          AND NOT EXISTS (
            SELECT 1 FROM client_inventory_receipt_photos p
            WHERE p.receipt_id = r.id
          )
      `;
      await sql`
        UPDATE client_inventory_receipt_photos p
        SET
          file_name = ${NORTHLINE_RECEIVING_PHOTO.fileName},
          storage_key = ${receipt.photoKey},
          file_size_bytes = ${NORTHLINE_RECEIVING_PHOTO.fileSizeBytes},
          mime_type = ${NORTHLINE_RECEIVING_PHOTO.mimeType}
        FROM client_inventory_receipts r, organizations o, client_companies c,
          client_inventory_items i
        WHERE p.receipt_id = r.id
          AND r.org_id = o.id
          AND o.slug = ${slug}
          AND c.id = r.client_company_id
          AND c.name = ${receipt.client}
          AND i.id = r.client_inventory_item_id
          AND i.sku = ${receipt.sku}
          AND r.carrier = ${receipt.carrier}
          AND r.quantity_received = ${receipt.qty}
      `;
    }
  }

  await sql`
    UPDATE job_inventory_lines l
    SET damage_photo_storage_key = ${NORTHLINE_DAMAGE_PHOTO}
    FROM jobs j, organizations o, client_inventory_items i
    WHERE l.job_id = j.id
      AND j.org_id = o.id
      AND o.slug = ${slug}
      AND j.name = 'Trade Show Wrap'
      AND l.client_item_id = i.id
      AND i.sku = 'SB-BANNER'
      AND l.quantity_damaged > 0
  `;

  const inboxAt = fixtureDate(reference, -1);
  await sql`
    INSERT INTO client_inventory_requests (
      org_id, client_company_id, requested_by_user_id, type,
      client_inventory_item_id, proposed_sku, proposed_name,
      proposed_quantity, reason, status, created_at
    )
    SELECT o.id, c.id, u.id, 'qty_change'::inventory_request_type,
      i.id, i.sku, i.name, 60, 'Need more coolers for fall activations',
      'pending'::inventory_request_status, ${inboxAt}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Summit Brands'
    JOIN users u ON u.email = ${alex}
    JOIN client_inventory_items i
      ON i.org_id = o.id AND i.client_company_id = c.id AND i.sku = 'SB-COOLER-24'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM client_inventory_requests r
        WHERE r.org_id = o.id AND r.status = 'pending'
          AND r.client_inventory_item_id = i.id
      )
  `;

  await sql`
    INSERT INTO client_notes (
      org_id, client_company_id, sent_by_user_id, subject, body, created_at
    )
    SELECT o.id, c.id, u.id,
      'Load-in map update',
      'Updated load-in map on Waterfront Festival — please confirm dock door.',
      ${inboxAt}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Summit Brands'
    JOIN users u ON u.email = ${alex}
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM client_notes n
        WHERE n.org_id = o.id
          AND n.client_company_id = c.id
          AND n.subject = 'Load-in map update'
          AND n.read_at IS NULL
      )
  `;

  await sql`
    UPDATE client_inventory_requests r
    SET created_at = ${inboxAt}
    FROM organizations o, client_inventory_items i
    WHERE r.org_id = o.id
      AND o.slug = ${slug}
      AND r.status = 'pending'
      AND r.client_inventory_item_id = i.id
      AND i.sku = 'SB-COOLER-24'
      AND r.reason = 'Need more coolers for fall activations'
  `;

  await sql`
    UPDATE client_notes n
    SET created_at = ${inboxAt}
    FROM organizations o
    WHERE n.org_id = o.id
      AND o.slug = ${slug}
      AND n.subject = 'Load-in map update'
      AND n.read_at IS NULL
  `;

  // Crew assignment notifications show job_assignments.created_at; keep them on the fixture day.
  await sql`
    UPDATE job_assignments ja
    SET created_at = ${inboxAt}
    FROM organizations o
    WHERE ja.org_id = o.id
      AND o.slug = ${slug}
  `;

  const activitySeeds = [
    {
      job: "Showroom Load-In",
      actor: pat,
      action: "Recorded loaded qty on HC-RISER",
      daysAgo: 0,
    },
    {
      job: "LIC Truss Pre-Rig",
      actor: morgan,
      action: "Assigned crew (Load-in / Lead)",
      daysAgo: 1,
    },
    {
      job: "SoHo Mirror Pop-Up",
      actor: dana,
      action: "Return check-in — partial",
      daysAgo: 3,
    },
    {
      job: "Waterfront Festival",
      actor: alex,
      action: "Client uploaded job document",
      daysAgo: 2,
      clientVisible: true,
    },
    {
      job: "Industry City Block Party",
      actor: pat,
      action: "Marked ME-LED loaded",
      daysAgo: 0,
    },
    {
      job: "Battery Park Gala",
      actor: dana,
      action: "Assigned Sprinter 7 to job",
      daysAgo: 0,
    },
    {
      job: "Astoria Food Fest",
      actor: em("hank@riverside.test"),
      action: "Client note on load-in window",
      daysAgo: 1,
      clientVisible: true,
    },
    {
      job: "Wall St Activation",
      actor: morgan,
      action: "Updated quote NL-Q-2421 approved",
      daysAgo: 2,
    },
    {
      job: "Trade Show Wrap",
      actor: dana,
      action: "Recorded payment on NL-INV-2388",
      daysAgo: 16,
    },
    {
      job: "Industry City Block Party",
      actor: em("nina@metroevents.test"),
      action: "Client approved COI upload",
      daysAgo: 1,
      clientVisible: true,
    },
  ] as const;

  for (const row of activitySeeds) {
    const createdAt = fixtureDate(reference, -row.daysAgo);
    await sql`
      INSERT INTO activity_logs (
        org_id, job_id, user_id, action, entity_type, entity_id,
        metadata, is_client_visible, created_at
      )
      SELECT
        j.org_id, j.id, u.id, ${row.action}, 'job', j.id,
        '{}'::jsonb, ${"clientVisible" in row ? row.clientVisible : false},
        ${createdAt}
      FROM jobs j
      JOIN organizations o ON o.id = j.org_id
      JOIN users u ON u.email = ${row.actor}
      WHERE o.slug = ${slug} AND j.name = ${row.job}
        AND NOT EXISTS (
          SELECT 1 FROM activity_logs a
          WHERE a.job_id = j.id AND a.action = ${row.action} AND a.user_id = u.id
        )
    `;
  }

  await seedNorthlineWalkthrough(sql, reference, scope);

  // Walkthrough inserts extra crew rows after the earlier assignment timestamp repair.
  await sql`
    UPDATE job_assignments ja
    SET created_at = ${fixtureDate(reference, -1)}
    FROM organizations o
    WHERE ja.org_id = o.id
      AND o.slug = ${slug}
  `;

  console.log(
    `  northline rich: ${NORTHLINE_EXTRA_CLIENTS.length + 2} clients, ${NORTHLINE_JOBS.length} jobs, dispatch, returns, activity`
  );
}

/** Sample quotes + invoice for marketing screenshots (Summit Brands / Waterfront Festival). */
export async function seedNorthlineCommercial(
  sql: Sql,
  reference: Date = new Date(),
  scope?: NorthlineSeedScope
) {
  const { slug, email: em } = resolveNorthlineSeedScope(scope);
  const quoteSentAt = fixtureDate(reference, -3);
  const quoteValidUntil = fixtureDate(reference, 11);
  const quoteDraftedAt = fixtureDate(reference, -5);
  const quoteApprovedAt = fixtureDate(reference, -2);
  const invoiceDueDate = dateKeyIn(fixtureDate(reference, 28), DEFAULT_TIME_ZONE);
  const invoiceIssueDate = dateKeyIn(fixtureDate(reference, -1), DEFAULT_TIME_ZONE);
  const invoiceSentAt = fixtureDate(reference, -1);
  const invoiceCreatedAt = fixtureDate(reference, -1);

  await sql`
    INSERT INTO rate_cards (org_id, name, is_default)
    SELECT o.id, 'Northline standard', true
    FROM organizations o
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM rate_cards rc WHERE rc.org_id = o.id AND rc.is_default
      )
  `;

  await sql`
    INSERT INTO rate_card_lines (
      org_id, rate_card_id, kind, description, unit, unit_price_cents
    )
    SELECT o.id, rc.id, 'equipment', 'Festival kit — day rate', 'day', 85000
    FROM organizations o
    JOIN rate_cards rc ON rc.org_id = o.id AND rc.is_default
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM rate_card_lines l
        WHERE l.org_id = o.id AND l.description = 'Festival kit — day rate'
      )
  `;

  await sql`
    INSERT INTO quotes (
      org_id, client_company_id, quote_number, title, status, version,
      subtotal_cents, tax_cents, total_cents, sent_at, valid_until,
      created_at, updated_at
    )
    SELECT o.id, c.id, 'NL-Q-2401', 'Waterfront Festival — full kit', 'approved', 1,
      420000, 36750, 456750, ${quoteSentAt}, ${quoteValidUntil},
      ${quoteDraftedAt}, ${quoteApprovedAt}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Summit Brands'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM quotes q WHERE q.org_id = o.id AND q.quote_number = 'NL-Q-2401'
      )
  `;

  await sql`
    INSERT INTO quote_lines (
      quote_id, org_id, sort_order, kind, description, quantity,
      unit, unit_price_cents, line_total_cents
    )
    SELECT q.id, q.org_id, 0, 'equipment', 'Bars, coolers, lounge — 3-day window', 3, 'day', 85000, 255000
    FROM quotes q
    JOIN organizations o ON o.id = q.org_id
    WHERE o.slug = ${slug} AND q.quote_number = 'NL-Q-2401'
      AND NOT EXISTS (SELECT 1 FROM quote_lines l WHERE l.quote_id = q.id)
  `;

  await sql`
    INSERT INTO quote_lines (
      quote_id, org_id, sort_order, kind, description, quantity,
      unit, unit_price_cents, line_total_cents
    )
    SELECT q.id, q.org_id, 1, 'labor', 'Load-in / load-out crew', 18, 'hour', 6500, 117000
    FROM quotes q
    JOIN organizations o ON o.id = q.org_id
    WHERE o.slug = ${slug} AND q.quote_number = 'NL-Q-2401'
      AND NOT EXISTS (
        SELECT 1 FROM quote_lines l WHERE l.quote_id = q.id AND l.sort_order = 1
      )
  `;

  await sql`
    UPDATE quotes q
    SET job_id = j.id, subtotal_cents = 372000, tax_cents = 32550, total_cents = 404550
    FROM jobs j, organizations o
    WHERE j.org_id = q.org_id AND j.name = 'Waterfront Festival'
      AND o.id = q.org_id AND o.slug = ${slug}
      AND q.quote_number = 'NL-Q-2401'
      AND q.job_id IS NULL
  `;

  await sql`
    UPDATE quotes q
    SET job_id = j.id
    FROM jobs j, organizations o
    WHERE j.org_id = q.org_id AND j.name = 'Waterfront Festival'
      AND o.id = q.org_id AND o.slug = ${slug}
      AND q.quote_number = 'NL-Q-2401'
  `;

  await sql`
    INSERT INTO invoices (
      org_id, client_company_id, job_id, quote_id, invoice_number, status,
      issue_date, due_date, subtotal_cents, tax_cents, total_cents, sent_at,
      created_at, updated_at
    )
    SELECT o.id, c.id, j.id, q.id, 'NL-INV-2401', 'sent',
      ${invoiceIssueDate}::date, ${invoiceDueDate}::date, 372000, 32550, 404550, ${invoiceSentAt},
      ${invoiceCreatedAt}, ${invoiceCreatedAt}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Summit Brands'
    JOIN jobs j ON j.org_id = o.id AND j.name = 'Waterfront Festival'
    JOIN quotes q ON q.org_id = o.id AND q.quote_number = 'NL-Q-2401'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM invoices i WHERE i.org_id = o.id AND i.invoice_number = 'NL-INV-2401'
      )
  `;

  await sql`
    UPDATE invoices i
    SET issue_date = ${invoiceIssueDate}::date,
        due_date = ${invoiceDueDate}::date,
        sent_at = ${invoiceSentAt},
        created_at = ${invoiceCreatedAt},
        updated_at = ${invoiceCreatedAt}
    FROM organizations o
    WHERE i.org_id = o.id AND o.slug = ${slug} AND i.invoice_number = 'NL-INV-2401'
  `;

  await sql`
    INSERT INTO invoice_lines (
      invoice_id, org_id, sort_order, kind, description, quantity,
      unit, unit_price_cents, line_total_cents, taxable
    )
    SELECT i.id, i.org_id, 0, 'equipment',
      'Festival kit — Waterfront', '1', 'flat', 255000, 255000, true
    FROM invoices i
    JOIN organizations o ON o.id = i.org_id
    WHERE o.slug = ${slug} AND i.invoice_number = 'NL-INV-2401'
      AND NOT EXISTS (SELECT 1 FROM invoice_lines l WHERE l.invoice_id = i.id)
  `;

  await sql`
    INSERT INTO invoice_lines (
      invoice_id, org_id, sort_order, kind, description, quantity,
      unit, unit_price_cents, line_total_cents, taxable
    )
    SELECT i.id, i.org_id, 1, 'labor',
      'Load-in / load-out crew', '18', 'hour', 6500, 117000, true
    FROM invoices i
    JOIN organizations o ON o.id = i.org_id
    WHERE o.slug = ${slug} AND i.invoice_number = 'NL-INV-2401'
      AND NOT EXISTS (
        SELECT 1 FROM invoice_lines l WHERE l.invoice_id = i.id AND l.sort_order = 1
      )
  `;

  const storageRates = [
    {
      client: "Summit Brands",
      flat: 18_000,
      perUnit: 275,
      handlingReceipt: 4_500,
      handlingPiece: 85,
    },
    {
      client: "Harbor Co.",
      flat: 9_500,
      perUnit: 150,
      handlingReceipt: 3_000,
      handlingPiece: 60,
    },
  ] as const;

  for (const rate of storageRates) {
    await sql`
      INSERT INTO client_company_storage_rates (
        org_id, client_company_id,
        monthly_flat_cents, monthly_per_unit_cents,
        handling_per_receipt_cents, handling_per_piece_cents
      )
      SELECT o.id, c.id,
        ${rate.flat}, ${rate.perUnit}, ${rate.handlingReceipt}, ${rate.handlingPiece}
      FROM organizations o
      JOIN client_companies c ON c.org_id = o.id AND c.name = ${rate.client}
      WHERE o.slug = ${slug}
      ON CONFLICT (org_id, client_company_id)
      DO UPDATE SET
        monthly_flat_cents = EXCLUDED.monthly_flat_cents,
        monthly_per_unit_cents = EXCLUDED.monthly_per_unit_cents,
        handling_per_receipt_cents = EXCLUDED.handling_per_receipt_cents,
        handling_per_piece_cents = EXCLUDED.handling_per_piece_cents,
        updated_at = ${reference}
    `;
  }

  await sql`
    INSERT INTO quotes (
      org_id, client_company_id, quote_number, title, status, version,
      subtotal_cents, tax_cents, total_cents, sent_at, valid_until,
      created_at, updated_at
    )
    SELECT o.id, c.id, 'NL-Q-2409', 'Hudson Lounge Install — quote', 'sent', 1,
      185000, 16187, 201187, ${quoteSentAt}, ${quoteValidUntil},
      ${quoteSentAt}, ${quoteSentAt}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Luna Hospitality NYC'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM quotes q WHERE q.org_id = o.id AND q.quote_number = 'NL-Q-2409'
      )
  `;

  await sql`
    INSERT INTO invoices (
      org_id, client_company_id, job_id, invoice_number, status,
      issue_date, due_date, subtotal_cents, tax_cents, total_cents,
      amount_paid_cents, sent_at, paid_at, created_at, updated_at
    )
    SELECT o.id, c.id, j.id, 'NL-INV-2388', 'paid',
      ${dateKeyIn(fixtureDate(reference, -17), DEFAULT_TIME_ZONE)}::date,
      ${dateKeyIn(fixtureDate(reference, -5), DEFAULT_TIME_ZONE)}::date, 298000, 26075, 324075,
      324075, ${fixtureDate(reference, -17)}, ${fixtureDate(reference, -16)},
      ${fixtureDate(reference, -17)}, ${fixtureDate(reference, -16)}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Summit Brands'
    JOIN jobs j ON j.org_id = o.id AND j.name = 'Governors Ball Archive'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM invoices i WHERE i.org_id = o.id AND i.invoice_number = 'NL-INV-2388'
      )
  `;

  await sql`
    UPDATE invoices i
    SET issue_date = ${dateKeyIn(fixtureDate(reference, -17), DEFAULT_TIME_ZONE)}::date,
        due_date = ${dateKeyIn(fixtureDate(reference, -5), DEFAULT_TIME_ZONE)}::date,
        amount_paid_cents = 324075,
        sent_at = ${fixtureDate(reference, -17)},
        paid_at = ${fixtureDate(reference, -16)},
        created_at = ${fixtureDate(reference, -17)},
        updated_at = ${fixtureDate(reference, -16)}
    FROM organizations o
    WHERE i.org_id = o.id AND o.slug = ${slug} AND i.invoice_number = 'NL-INV-2388'
  `;

  const storageMonth = previousMonthKey(reference);
  const storageMonthLabel = monthLabel(storageMonth);
  const storageIssueDate = previousMonthLastDayKey(reference);
  const storageDueDate = dateKeyIn(fixtureDate(reference, 6), DEFAULT_TIME_ZONE);
  const harborHandlingReceipts = 2 * 3_000;
  const harborHandlingPieces = 38 * 60;
  const harborOctoberSubtotal =
    9_500 + 46 * 150 + harborHandlingReceipts + harborHandlingPieces;

  await sql`
    INSERT INTO invoices (
      org_id, client_company_id, invoice_number, status,
      issue_date, due_date, subtotal_cents, tax_cents, total_cents,
      created_at, updated_at
    )
    SELECT o.id, c.id, 'NL-STO-2510', 'draft',
      ${storageIssueDate}::date, ${storageDueDate}::date,
      ${harborOctoberSubtotal}, 0, ${harborOctoberSubtotal},
      ${reference}, ${reference}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Harbor Co.'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM invoices i
        WHERE i.org_id = o.id AND i.invoice_number = 'NL-STO-2510'
      )
  `;

  await sql`
    UPDATE invoices i
    SET issue_date = ${storageIssueDate}::date,
        due_date = ${storageDueDate}::date,
        created_at = ${fixtureDate(reference, 0)},
        updated_at = ${fixtureDate(reference, 0)}
    FROM organizations o
    WHERE i.org_id = o.id AND o.slug = ${slug} AND i.invoice_number = 'NL-STO-2510'
  `;

  await sql`
    INSERT INTO invoice_lines (
      invoice_id, org_id, sort_order, kind, description, quantity,
      unit, unit_price_cents, line_total_cents, taxable
    )
    SELECT i.id, i.org_id, 0, 'fee',
      ${`Storage — ${storageMonthLabel} (monthly facility)`}, '1', 'flat', 9500, 9500, true
    FROM invoices i
    JOIN organizations o ON o.id = i.org_id
    WHERE o.slug = ${slug} AND i.invoice_number = 'NL-STO-2510'
      AND NOT EXISTS (
        SELECT 1 FROM invoice_lines l WHERE l.invoice_id = i.id AND l.sort_order = 0
      )
  `;

  await sql`
    INSERT INTO invoice_lines (
      invoice_id, org_id, sort_order, kind, description, quantity,
      unit, unit_price_cents, line_total_cents, taxable
    )
    SELECT i.id, i.org_id, 1, 'fee',
      ${`Storage — ${storageMonthLabel} (46 stored units)`}, '46', 'each', 150, ${
        46 * 150
      }, true
    FROM invoices i
    JOIN organizations o ON o.id = i.org_id
    WHERE o.slug = ${slug} AND i.invoice_number = 'NL-STO-2510'
      AND NOT EXISTS (
        SELECT 1 FROM invoice_lines l WHERE l.invoice_id = i.id AND l.sort_order = 1
      )
  `;

  await sql`
    INSERT INTO invoice_lines (
      invoice_id, org_id, sort_order, kind, description, quantity,
      unit, unit_price_cents, line_total_cents, taxable
    )
    SELECT i.id, i.org_id, 2, 'fee',
      ${`Handling — ${storageMonthLabel} (2 inbound receipts)`}, '2', 'flat', 3000, 6000, true
    FROM invoices i
    JOIN organizations o ON o.id = i.org_id
    WHERE o.slug = ${slug} AND i.invoice_number = 'NL-STO-2510'
      AND NOT EXISTS (
        SELECT 1 FROM invoice_lines l WHERE l.invoice_id = i.id AND l.sort_order = 2
      )
  `;

  await sql`
    INSERT INTO invoice_lines (
      invoice_id, org_id, sort_order, kind, description, quantity,
      unit, unit_price_cents, line_total_cents, taxable
    )
    SELECT i.id, i.org_id, 3, 'fee',
      ${`Handling — ${storageMonthLabel} (38 pieces received)`}, '38', 'each', 60, ${
        38 * 60
      }, true
    FROM invoices i
    JOIN organizations o ON o.id = i.org_id
    WHERE o.slug = ${slug} AND i.invoice_number = 'NL-STO-2510'
      AND NOT EXISTS (
        SELECT 1 FROM invoice_lines l WHERE l.invoice_id = i.id AND l.sort_order = 3
      )
  `;

  await sql`
    UPDATE invoices i
    SET subtotal_cents = ${harborOctoberSubtotal}, total_cents = ${harborOctoberSubtotal}
    FROM organizations o
    WHERE i.org_id = o.id AND o.slug = ${slug} AND i.invoice_number = 'NL-STO-2510'
  `;

  await sql`
    INSERT INTO storage_billing_runs (
      org_id, client_company_id, storage_billing_month, invoice_id, created_by_user_id
    )
    SELECT o.id, c.id, ${storageMonth}, i.id, u.id
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Harbor Co.'
    JOIN invoices i ON i.org_id = o.id AND i.invoice_number = 'NL-STO-2510'
    JOIN users u ON u.email = ${em("morgan@northline.test")}
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM storage_billing_runs r
        WHERE r.org_id = o.id
          AND r.client_company_id = c.id
          AND r.storage_billing_month = ${storageMonth}
      )
  `;

  await sql`
    UPDATE quotes q
    SET created_at = ${quoteDraftedAt}, updated_at = ${quoteApprovedAt}
    FROM organizations o
    WHERE q.org_id = o.id AND o.slug = ${slug} AND q.quote_number = 'NL-Q-2401'
  `;

  await sql`
    UPDATE quotes q
    SET created_at = ${quoteSentAt}, updated_at = ${quoteSentAt}
    FROM organizations o
    WHERE q.org_id = o.id AND o.slug = ${slug} AND q.quote_number = 'NL-Q-2409'
  `;

  await sql`
    INSERT INTO quotes (
      org_id, client_company_id, quote_number, title, status, version,
      subtotal_cents, tax_cents, total_cents, created_at, updated_at
    )
    SELECT o.id, c.id, 'NL-Q-2412', 'Pier Season Kickoff — draft', 'draft', 1,
      142000, 12425, 154425, ${quoteDraftedAt}, ${quoteDraftedAt}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Pier 17 Events'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM quotes q WHERE q.org_id = o.id AND q.quote_number = 'NL-Q-2412'
      )
  `;

  await sql`
    INSERT INTO invoices (
      org_id, client_company_id, job_id, invoice_number, status,
      issue_date, due_date, subtotal_cents, tax_cents, total_cents,
      amount_paid_cents, sent_at, paid_at, created_at, updated_at
    )
    SELECT o.id, c.id, j.id, 'NL-INV-2392', 'paid',
      ${dateKeyIn(fixtureDate(reference, -6), DEFAULT_TIME_ZONE)}::date,
      ${dateKeyIn(fixtureDate(reference, -2), DEFAULT_TIME_ZONE)}::date, 96000, 8400, 104400,
      104400, ${fixtureDate(reference, -6)}, ${fixtureDate(reference, -5)},
      ${fixtureDate(reference, -6)}, ${fixtureDate(reference, -5)}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Harbor Co.'
    JOIN jobs j ON j.org_id = o.id AND j.name = 'Chelsea Gallery Opening'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM invoices i WHERE i.org_id = o.id AND i.invoice_number = 'NL-INV-2392'
      )
  `;

  await sql`
    UPDATE invoices i
    SET issue_date = ${dateKeyIn(fixtureDate(reference, -6), DEFAULT_TIME_ZONE)}::date,
        due_date = ${dateKeyIn(fixtureDate(reference, -2), DEFAULT_TIME_ZONE)}::date,
        amount_paid_cents = 104400,
        sent_at = ${fixtureDate(reference, -6)},
        paid_at = ${fixtureDate(reference, -5)},
        created_at = ${fixtureDate(reference, -6)},
        updated_at = ${fixtureDate(reference, -5)}
    FROM organizations o
    WHERE i.org_id = o.id AND o.slug = ${slug} AND i.invoice_number = 'NL-INV-2392'
  `;

  const morganEmail = em("morgan@northline.test");

  for (const quote of NORTHLINE_EXTRA_QUOTES) {
    const createdAt = fixtureDate(reference, -quote.createdDaysAgo);
  await sql`
    INSERT INTO quotes (
      org_id, client_company_id, quote_number, title, status, version,
      subtotal_cents, tax_cents, total_cents, created_at, updated_at
    )
    SELECT o.id, c.id, ${quote.quoteNumber}, ${quote.title},
      ${quote.status}::quote_status, 1,
      ${quote.subtotalCents}, ${quote.taxCents}, ${quote.totalCents},
      ${createdAt}, ${createdAt}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = ${quote.client}
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM quotes q WHERE q.org_id = o.id AND q.quote_number = ${quote.quoteNumber}
      )
  `;
    let sortOrder = 0;
    for (const line of quote.lines) {
      await sql`
        INSERT INTO quote_lines (
          quote_id, org_id, sort_order, kind, description, quantity,
          unit, unit_price_cents, line_total_cents
        )
        SELECT q.id, q.org_id, ${sortOrder}, ${line.kind}::commercial_line_kind,
          ${line.description}, ${line.quantity}, ${line.unit}::rate_unit,
          ${line.unitPriceCents}, ${line.lineTotalCents}
        FROM quotes q
        JOIN organizations o ON o.id = q.org_id
        WHERE o.slug = ${slug} AND q.quote_number = ${quote.quoteNumber}
          AND NOT EXISTS (
            SELECT 1 FROM quote_lines l
            WHERE l.quote_id = q.id AND l.sort_order = ${sortOrder}
          )
      `;
      sortOrder += 1;
    }
    if (quote.jobName) {
      await sql`
        UPDATE quotes q
        SET job_id = j.id
        FROM jobs j, organizations o
        WHERE q.org_id = o.id AND o.slug = ${slug}
          AND q.quote_number = ${quote.quoteNumber}
          AND j.org_id = o.id AND j.name = ${quote.jobName}
      `;
    }
    if (quote.status === "sent" || quote.status === "approved") {
      await sql`
        UPDATE quotes q
        SET sent_at = ${createdAt}, valid_until = ${fixtureDate(reference, 14)}
        FROM organizations o
        WHERE q.org_id = o.id AND o.slug = ${slug}
          AND q.quote_number = ${quote.quoteNumber}
      `;
    }
  }

  for (const inv of NORTHLINE_EXTRA_INVOICES) {
    const dueDate = dateKeyIn(fixtureDate(reference, inv.dueDaysFromReference), DEFAULT_TIME_ZONE);
    const issueDaysAgo = inv.issueDaysAgo ?? inv.sentDaysAgo ?? 5;
    const issueDate = dateKeyIn(fixtureDate(reference, -issueDaysAgo), DEFAULT_TIME_ZONE);
    const sentAt =
      inv.sentDaysAgo != null
        ? fixtureDate(reference, -inv.sentDaysAgo)
        : null;
    const amountPaid = inv.amountPaidCents ?? 0;
    const paidAt =
      inv.status === "paid" && inv.payments?.length
        ? fixtureDate(reference, -inv.payments[0]!.daysAgo)
        : null;
    const createdAt = fixtureDate(reference, -issueDaysAgo);

    await sql`
      INSERT INTO invoices (
        org_id, client_company_id, invoice_number, status,
        issue_date, due_date, subtotal_cents, tax_cents, total_cents,
        amount_paid_cents, sent_at, paid_at, created_at, updated_at
      )
      SELECT o.id, c.id, ${inv.invoiceNumber},
        ${inv.status}::invoice_status,
        ${issueDate}::date, ${dueDate}::date,
        ${inv.subtotalCents}, ${inv.taxCents}, ${inv.totalCents},
        ${amountPaid}, ${sentAt}, ${paidAt}, ${createdAt}, ${createdAt}
      FROM organizations o
      JOIN client_companies c ON c.org_id = o.id AND c.name = ${inv.client}
      WHERE o.slug = ${slug}
        AND NOT EXISTS (
          SELECT 1 FROM invoices i
          WHERE i.org_id = o.id AND i.invoice_number = ${inv.invoiceNumber}
        )
    `;
    await sql`
      UPDATE invoices i
      SET issue_date = ${issueDate}::date,
          due_date = ${dueDate}::date,
          sent_at = ${sentAt},
          paid_at = ${paidAt},
          created_at = ${createdAt},
          updated_at = ${createdAt}
      FROM organizations o
      WHERE i.org_id = o.id AND o.slug = ${slug}
        AND i.invoice_number = ${inv.invoiceNumber}
    `;
    if (inv.jobName) {
      await sql`
        UPDATE invoices i
        SET job_id = j.id
        FROM jobs j, organizations o
        WHERE i.org_id = o.id AND o.slug = ${slug}
          AND i.invoice_number = ${inv.invoiceNumber}
          AND j.org_id = o.id AND j.name = ${inv.jobName}
      `;
    }
    if (inv.quoteNumber) {
      await sql`
        UPDATE invoices i
        SET quote_id = q.id
        FROM quotes q, organizations o
        WHERE i.org_id = o.id AND o.slug = ${slug}
          AND i.invoice_number = ${inv.invoiceNumber}
          AND q.org_id = o.id AND q.quote_number = ${inv.quoteNumber}
      `;
    }

    let lineOrder = 0;
    for (const line of inv.lines) {
      await sql`
        INSERT INTO invoice_lines (
          invoice_id, org_id, sort_order, kind, description, quantity,
          unit, unit_price_cents, line_total_cents, taxable
        )
        SELECT i.id, i.org_id, ${lineOrder}, ${line.kind}::commercial_line_kind,
          ${line.description}, ${line.quantity}, ${line.unit}::rate_unit,
          ${line.unitPriceCents}, ${line.lineTotalCents}, true
        FROM invoices i
        JOIN organizations o ON o.id = i.org_id
        WHERE o.slug = ${slug} AND i.invoice_number = ${inv.invoiceNumber}
          AND NOT EXISTS (
            SELECT 1 FROM invoice_lines l
            WHERE l.invoice_id = i.id AND l.sort_order = ${lineOrder}
          )
      `;
      lineOrder += 1;
    }

    if (inv.payments?.length) {
      for (const payment of inv.payments) {
        const paidAtRow = fixtureDate(reference, -payment.daysAgo);
        await sql`
          INSERT INTO invoice_payments (
            invoice_id, org_id, amount_cents, method, recorded_by_user_id, paid_at
          )
          SELECT i.id, i.org_id, ${payment.amountCents}, ${payment.method}, u.id,
            ${paidAtRow}
          FROM invoices i
          JOIN organizations o ON o.id = i.org_id
          JOIN users u ON u.email = ${morganEmail}
          WHERE o.slug = ${slug} AND i.invoice_number = ${inv.invoiceNumber}
            AND NOT EXISTS (
              SELECT 1 FROM invoice_payments p
              WHERE p.invoice_id = i.id AND p.amount_cents = ${payment.amountCents}
                AND p.method = ${payment.method}
            )
        `;
      }
    }
  }

  await sql`
    INSERT INTO quote_lines (
      quote_id, org_id, sort_order, kind, description, quantity,
      unit, unit_price_cents, line_total_cents
    )
    SELECT q.id, q.org_id, 0, 'equipment',
      'Lounge install package', '1', 'flat', 185000, 185000
    FROM quotes q
    JOIN organizations o ON o.id = q.org_id
    WHERE o.slug = ${slug} AND q.quote_number = 'NL-Q-2409'
      AND NOT EXISTS (SELECT 1 FROM quote_lines l WHERE l.quote_id = q.id)
  `;

  console.log(
    `  northline commercial: ${3 + NORTHLINE_EXTRA_QUOTES.length} quotes, ${4 + NORTHLINE_EXTRA_INVOICES.length} invoices`
  );
}
