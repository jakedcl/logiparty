/**
 * Cross-linked operational seed for Northline demo walkthrough readiness.
 * Called at the end of seedNorthlineRich (before commercial).
 */
import { wallClockIn, wallClockToDate } from "../time/zone";

type NorthlineSeedScope = {
  slug?: string;
  email?: (baseEmail: string) => string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sql = any;

function resolveScope(scope?: NorthlineSeedScope) {
  const slug = scope?.slug ?? "northline";
  const email = scope?.email ?? ((base: string) => base);
  return { slug, email };
}

function fixtureDate(reference: Date, days: number, localHour?: number): Date {
  const clock = wallClockIn(reference);
  const civilDay = new Date(Date.UTC(clock.year, clock.month - 1, clock.day + days));
  const date = wallClockToDate({
    year: civilDay.getUTCFullYear(),
    month: civilDay.getUTCMonth() - 1,
    day: civilDay.getUTCDate(),
    hour: localHour ?? clock.hour,
    minute: localHour === undefined ? clock.minute : 0,
    second: localHour === undefined ? clock.second : 0,
  });
  if (localHour === undefined) date.setUTCMilliseconds(reference.getUTCMilliseconds());
  return date;
}

export async function seedNorthlineWalkthrough(
  sql: Sql,
  reference: Date = new Date(),
  scope?: NorthlineSeedScope
) {
  const { slug, email: em } = resolveScope(scope);
  const morgan = em("morgan@northline.test");
  const dana = em("dana@northline.test");
  const pat = em("pat@northline.test");
  const chris = em("chris@northline.test");
  const jamie = em("jamie@northline.test");
  const alex = em("alex@summit.test");
  const sam = em("sam@harbor.test");

  const tomorrowStart = fixtureDate(reference, 1, 8);
  const tomorrowEnd = fixtureDate(reference, 1, 17);
  const nextWeekStart = fixtureDate(reference, 5, 0);
  const nextWeekEnd = fixtureDate(reference, 7, 23);

  await sql`
    INSERT INTO availability_requests (
      org_id, user_id, start_time, end_time, reason, status, reviewed_by
    )
    SELECT o.id, u.id, ${tomorrowStart}, ${tomorrowEnd},
      'Dentist appointment', 'Pending'::availability_status, NULL
    FROM organizations o, users u
    WHERE o.slug = ${slug} AND u.email = ${chris}
      AND NOT EXISTS (
        SELECT 1 FROM availability_requests a
        WHERE a.org_id = o.id AND a.user_id = u.id AND a.reason = 'Dentist appointment'
      )
  `;

  await sql`
    INSERT INTO availability_requests (
      org_id, user_id, start_time, end_time, reason, status, reviewed_by
    )
    SELECT o.id, u.id, ${nextWeekStart}, ${nextWeekEnd},
      'Family event', 'Approved'::availability_status, m.id
    FROM organizations o
    JOIN users u ON u.email = ${jamie}
    JOIN users m ON m.email = ${morgan}
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM availability_requests a
        WHERE a.org_id = o.id AND a.user_id = u.id AND a.status = 'Approved'
          AND a.reason = 'Family event'
      )
  `;

  await sql`
    INSERT INTO availability_requests (
      org_id, user_id, start_time, end_time, reason, status, reviewed_by
    )
    SELECT o.id, u.id, ${fixtureDate(reference, 10, 0)}, ${fixtureDate(reference, 11, 23)},
      'Overlaps waterfront load-out', 'Denied'::availability_status, m.id
    FROM organizations o
    JOIN users u ON u.email = ${pat}
    JOIN users m ON m.email = ${dana}
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM availability_requests a
        WHERE a.org_id = o.id AND a.user_id = u.id AND a.status = 'Denied'
      )
  `;

  const docSeeds = [
    {
      job: "Waterfront Festival",
      email: morgan,
      role: "manager",
      file: "Waterfront-COI.pdf",
      key: "seed/items/activation-bar.svg",
    },
    {
      job: "Javits Vendor Alley",
      email: morgan,
      role: "manager",
      file: "Javits-marshaling-map.pdf",
      key: "seed/items/staging-deck.svg",
    },
    {
      job: "Showroom Load-In",
      email: alex,
      role: "client",
      file: "Harbor-showroom-floorplan.pdf",
      key: "seed/items/mirror-panel.svg",
    },
    {
      job: "Campus Pop-Up",
      email: alex,
      role: "client",
      file: "Summit-campus-load-in.pdf",
      key: "seed/items/rolling-cooler.svg",
    },
  ] as const;

  for (const doc of docSeeds) {
    await sql`
      INSERT INTO documents (
        org_id, job_id, uploaded_by, uploader_role,
        file_name, storage_key, file_size_bytes, mime_type, created_at
      )
      SELECT j.org_id, j.id, u.id, ${doc.role}::uploader_role,
        ${doc.file}, ${doc.key}, 52000, 'image/svg+xml', ${fixtureDate(reference, -4)}
      FROM jobs j
      JOIN organizations o ON o.id = j.org_id
      JOIN users u ON u.email = ${doc.email}
      WHERE o.slug = ${slug} AND j.name = ${doc.job}
        AND NOT EXISTS (
          SELECT 1 FROM documents d
          WHERE d.job_id = j.id AND d.file_name = ${doc.file}
        )
    `;
  }

  const noteSeeds = [
    {
      client: "Harbor Co.",
      user: sam,
      subject: "Mirror panels ETA",
      body: "Two mirror panels still on truck 18 — can you confirm check-in tonight?",
      daysAgo: 0,
      read: false,
    },
    {
      client: "Summit Brands",
      user: alex,
      subject: "Waterfront load-in map",
      body: "Updated dock map attached on the job — pier deck A-12 marshaling.",
      daysAgo: 1,
      read: false,
    },
    {
      client: "Metro Events Group",
      user: em("nina@metroevents.test"),
      subject: "Truss inspection",
      body: "Thanks for the LIC pre-rig photos — approved for Industry City.",
      daysAgo: 3,
      read: true,
    },
    {
      client: "Capitol Collective",
      user: em("jules@capitol.test"),
      subject: "Lobby freight elevator",
      body: "Elevator booking #8842 confirmed for 6 AM load-in.",
      daysAgo: 2,
      read: false,
    },
  ];

  for (const note of noteSeeds) {
    const createdAt = fixtureDate(reference, -note.daysAgo);
    await sql`
      INSERT INTO client_notes (
        org_id, client_company_id, sent_by_user_id, subject, body, created_at, read_at
      )
      SELECT o.id, c.id, u.id, ${note.subject}, ${note.body}, ${createdAt},
        ${note.read ? createdAt : null}
      FROM organizations o
      JOIN client_companies c ON c.org_id = o.id AND c.name = ${note.client}
      JOIN users u ON u.email = ${note.user}
      WHERE o.slug = ${slug}
        AND NOT EXISTS (
          SELECT 1 FROM client_notes n
          WHERE n.org_id = o.id AND n.client_company_id = c.id
            AND n.subject = ${note.subject}
        )
    `;
  }

  await sql`
    INSERT INTO client_inventory_requests (
      org_id, client_company_id, requested_by_user_id, type,
      proposed_sku, proposed_name, proposed_quantity, reason,
      status, created_at
    )
    SELECT o.id, c.id, u.id, 'add'::inventory_request_type,
      'HC-TOTE-01', 'Branded tote bin', 40,
      'New POP bins for showroom rotations',
      'pending'::inventory_request_status, ${fixtureDate(reference, 0)}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Harbor Co.'
    JOIN users u ON u.email = ${sam}
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM client_inventory_requests r
        WHERE r.org_id = o.id AND r.proposed_sku = 'HC-TOTE-01'
      )
  `;

  await sql`
    INSERT INTO client_inventory_requests (
      org_id, client_company_id, requested_by_user_id, type,
      client_inventory_item_id, proposed_sku, proposed_name, proposed_quantity,
      reason, status, created_at
    )
    SELECT o.id, c.id, u.id, 'qty_change'::inventory_request_type,
      i.id, i.sku, i.name, 20,
      'Extra truss sections for Industry City',
      'approved'::inventory_request_status, ${fixtureDate(reference, -2)}
    FROM organizations o
    JOIN client_companies c ON c.org_id = o.id AND c.name = 'Metro Events Group'
    JOIN users u ON u.email = ${em("nina@metroevents.test")}
    JOIN client_inventory_items i
      ON i.org_id = o.id AND i.client_company_id = c.id AND i.sku = 'ME-TRUSS'
    WHERE o.slug = ${slug}
      AND NOT EXISTS (
        SELECT 1 FROM client_inventory_requests r
        WHERE r.org_id = o.id AND r.reason = 'Extra truss sections for Industry City'
      )
  `;

  await sql`
    INSERT INTO job_inventory_lines (
      job_id, org_id, item_type, client_item_id, org_item_id,
      quantity_assigned, quantity_loaded,
      quantity_returned, quantity_missing, quantity_damaged,
      return_notes
    )
    SELECT j.id, j.org_id, 'client', i.id, NULL,
      6, 6, 2, 2, 0,
      'Two coolers not returned after DUMBO strike — client notified.'
    FROM jobs j
    JOIN organizations o ON o.id = j.org_id
    JOIN client_inventory_items i ON i.org_id = o.id AND i.sku = 'SB-COOLER-24'
    WHERE o.slug = ${slug} AND j.name = 'DUMBO Street Fair'
      AND NOT EXISTS (
        SELECT 1 FROM job_inventory_lines l
        WHERE l.job_id = j.id AND l.client_item_id = i.id
      )
  `;

  await sql`
    UPDATE jobs j
    SET load_out_end = ${fixtureDate(reference, -1, 22)}
    FROM organizations o
    WHERE j.org_id = o.id AND o.slug = ${slug} AND j.name = 'DUMBO Street Fair'
  `;

  await sql`
    INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role, actual_hours)
    SELECT j.id, j.org_id, u.id, 'LoadIn', 'Lead', 5.25
    FROM jobs j
    JOIN organizations o ON o.id = j.org_id
    JOIN users u ON u.email = ${dana}
    WHERE o.slug = ${slug} AND j.name = 'Javits Vendor Alley'
    ON CONFLICT (job_id, user_id, phase) DO UPDATE SET assigned_role = EXCLUDED.assigned_role
  `;

  await sql`
    INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role)
    SELECT j.id, j.org_id, u.id, 'LoadIn', 'Driver'
    FROM jobs j
    JOIN organizations o ON o.id = j.org_id
    JOIN users u ON u.email = ${jamie}
    WHERE o.slug = ${slug} AND j.name = 'Hudson Lounge Install'
    ON CONFLICT (job_id, user_id, phase) DO UPDATE SET assigned_role = EXCLUDED.assigned_role
  `;

  await sql`
    INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role, created_at)
    SELECT j.id, j.org_id, u.id, 'LoadOut', 'Laborer', ${fixtureDate(reference, -1)}
    FROM jobs j
    JOIN organizations o ON o.id = j.org_id
    JOIN users u ON u.email = ${pat}
    WHERE o.slug = ${slug} AND j.name = 'Battery Park Gala'
    ON CONFLICT (job_id, user_id, phase) DO UPDATE SET
      assigned_role = EXCLUDED.assigned_role,
      created_at = EXCLUDED.created_at
  `;

  console.log(
    "  northline walkthrough: time off, documents, notes, inventory requests, late returns"
  );
}