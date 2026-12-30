/**
 * `photo_storage_key` values for Northline demo catalog items (served from `public/seed/`).
 * Sample photos were generated for this demo and shipped as static WebP files.
 */
export const NORTHLINE_CLIENT_ITEM_PHOTOS: Record<string, string> = {
  "SB-BAR-01": "seed/items/activation-bar.webp",
  "SB-COOLER-24": "seed/items/rolling-cooler.webp",
  "SB-HIGHBOY": "seed/items/highboy-table.webp",
  "SB-BANNER": "seed/items/backdrop-banner.webp",
  "SB-LOUNGE": "seed/items/lounge-sofa.webp",
  "SB-TENT": "seed/items/backdrop-banner.webp",
  "SB-COUNTER": "seed/items/activation-bar.webp",
  "HC-RISER": "seed/items/riser-deck.webp",
  "HC-MIRROR": "seed/items/mirror-panel.webp",
  "HC-CHAIR": "seed/items/lounge-chair.webp",
  "HC-TABLE": "seed/items/highboy-table.webp",
  "HC-CARPET": "seed/items/riser-deck.webp",
  "ME-TRUSS": "seed/items/truss-crate.webp",
  "ME-LED": "seed/items/truss-crate.webp",
  "LH-SOFA": "seed/items/lounge-sofa.webp",
  "LH-TABLE": "seed/items/highboy-table.webp",
  "VX-STAGE": "seed/items/riser-deck.webp",
  "BL-PALLET": "seed/receiving/receiving-dock.webp",
  "BL-TENT": "seed/items/backdrop-banner.webp",
  "P17-RAIL": "seed/items/riser-deck.webp",
  "P17-LIGHT": "seed/items/truss-crate.webp",
  "CC-PODIUM": "seed/items/activation-bar.webp",
  "CC-STANCH": "seed/items/lounge-chair.webp",
  "RA-KEG": "seed/items/rolling-cooler.webp",
  "RA-TABLE": "seed/items/highboy-table.webp",
  "AB-SHELF": "seed/items/truss-crate.webp",
  "AB-SAMPLE": "seed/items/activation-bar.webp",
};

export const NORTHLINE_RECEIVING_PHOTO = {
  fileName: "receiving-dock.webp",
  storageKey: "seed/receiving/receiving-dock.webp",
  mimeType: "image/webp",
  fileSizeBytes: 64832,
} as const;

export const NORTHLINE_RECEIPT_PHOTOS: Record<string, string> = {
  "summit-cooler-dock": NORTHLINE_RECEIVING_PHOTO.storageKey,
  "summit-banner": NORTHLINE_RECEIVING_PHOTO.storageKey,
  "harbor-riser": NORTHLINE_RECEIVING_PHOTO.storageKey,
  "metro-truss": NORTHLINE_RECEIVING_PHOTO.storageKey,
  "brightline-pallet": NORTHLINE_RECEIVING_PHOTO.storageKey,
};

export const NORTHLINE_DAMAGE_PHOTO = "seed/items/damage-banner.webp";

/** Job documents for Northline demo walkthrough (`public/seed/documents/`). */
export const NORTHLINE_JOB_DOCUMENTS = {
  waterfrontCoi: {
    fileName: "Waterfront-COI.pdf",
    storageKey: "seed/documents/waterfront-coi.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 1028,
  },
  javitsMarshalingMap: {
    fileName: "Javits-marshaling-map.pdf",
    storageKey: "seed/documents/javits-marshaling-map.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 941,
  },
  harborShowroomFloorplan: {
    fileName: "Harbor-showroom-floorplan.pdf",
    storageKey: "seed/documents/harbor-showroom-floorplan.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 966,
  },
  summitCampusLoadIn: {
    fileName: "Summit-campus-load-in.pdf",
    storageKey: "seed/documents/summit-campus-load-in.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 941,
  },
} as const;
