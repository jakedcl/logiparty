"use client";

import Image from "next/image";
import { useRef, useState } from "react";

/** Sample job, using the items and photos from the public demo. */
const ITEMS = [
  { name: "Rolling cooler", photo: "rolling-cooler", rack: "Aisle C, Rack 1, Shelf A", stored: 36, loaded: 12, back: 12 },
  { name: "Branded bar", photo: "activation-bar", rack: "LIC, Rack B3, Bay 2", stored: 10, loaded: 2, back: 2 },
  { name: "Highboy table", photo: "highboy-table", rack: "Aisle B, Rack 2, Bay 1", stored: 20, loaded: 10, back: 8 },
  { name: "Lounge sofa", photo: "lounge-sofa", rack: "Aisle A, Rack 3, Bay 4", stored: 8, loaded: 4, back: 4 },
] as const;

type Item = (typeof ITEMS)[number];
type Cell = { detail: string; count: string; out?: boolean };

const total = (pick: (item: Item) => number) =>
  ITEMS.reduce((sum, item) => sum + pick(item), 0);

const VIEWS: { id: string; label: string; summary: string; cell: (item: Item) => Cell }[] = [
  {
    id: "rack",
    label: "On the rack",
    summary: `${total((i) => i.stored)} pieces in storage`,
    cell: (i) => ({ detail: i.rack, count: `${i.stored} stored` }),
  },
  {
    id: "truck",
    label: "On the truck",
    summary: `${total((i) => i.loaded)} pieces loaded`,
    cell: (i) => ({ detail: "Box Truck 18", count: `${i.loaded} loaded` }),
  },
  {
    id: "strike",
    label: "After strike",
    summary: `${total((i) => i.loaded - i.back)} pieces still out`,
    cell: (i) => {
      const out = i.loaded - i.back;
      return {
        detail: out ? `${out} still out` : "All back",
        count: `${i.back} of ${i.loaded}`,
        out: out > 0,
      };
    },
  },
];

export function JobListDemo() {
  const [active, setActive] = useState(VIEWS.length - 1);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const view = VIEWS[active];

  function move(to: number) {
    const next = (to + VIEWS.length) % VIEWS.length;
    setActive(next);
    tabs.current[next]?.focus();
  }

  return (
    <div>
      <div className="m-list-bar">
        <div className="m-list-tabs" role="tablist" aria-label="Follow a job">
          {VIEWS.map((v, i) => (
            <button
              key={v.id}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`job-tab-${v.id}`}
              aria-selected={i === active}
              aria-controls="job-list"
              tabIndex={i === active ? 0 : -1}
              className="m-list-tab"
              onClick={() => setActive(i)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") move(i + 1);
                if (e.key === "ArrowLeft") move(i - 1);
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
        <p className="m-list-job">Waterfront Festival, Summit Brands</p>
      </div>
      <div id="job-list" role="tabpanel" aria-labelledby={`job-tab-${view.id}`}>
        <ul>
          {ITEMS.map((item) => {
            const { detail, count, out } = view.cell(item);
            return (
              <li key={item.name} className={out ? "m-list-row m-list-row-out" : "m-list-row"}>
                <Image
                  src={`/seed/items/${item.photo}.webp`}
                  alt=""
                  width={112}
                  height={84}
                  className="m-list-photo"
                />
                <span className="m-list-name">{item.name}</span>
                <span className="m-list-detail">{detail}</span>
                <span className="m-list-count">{count}</span>
              </li>
            );
          })}
        </ul>
        <p className="m-list-summary">
          {view.summary} <small>Sample job</small>
        </p>
      </div>
    </div>
  );
}
