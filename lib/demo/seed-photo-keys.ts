/** `photo_storage_key` values for Northline demo catalog items (served from `public/seed/`). */
export const NORTHLINE_CLIENT_ITEM_PHOTOS: Record<string, string> = {
  "SB-BAR-01": "seed/items/activation-bar.svg",
  "SB-COOLER-24": "seed/items/rolling-cooler.svg",
  "SB-HIGHBOY": "seed/items/highboy-table.svg",
  "SB-BANNER": "seed/items/backdrop-banner.svg",
  "SB-LOUNGE": "seed/items/lounge-sofa.svg",
  "HC-RISER": "seed/items/riser-deck.svg",
  "HC-MIRROR": "seed/items/mirror-panel.svg",
  "HC-CHAIR": "seed/items/lounge-chair.svg",
  "ME-TRUSS": "seed/items/truss-crate.svg",
  "ME-LED": "seed/items/led-wall-case.svg",
  "LH-SOFA": "seed/items/modular-sofa.svg",
  "LH-TABLE": "seed/items/cocktail-table.svg",
  "VX-STAGE": "seed/items/staging-deck.svg",
  "BL-PALLET": "seed/items/receiving-pallet.svg",
};

export const NORTHLINE_RECEIPT_PHOTOS: Record<string, string> = {
  "summit-cooler-dock": "seed/receiving/summit-cooler-pallet.svg",
  "summit-banner": "seed/receiving/summit-banner-crates.svg",
  "harbor-riser": "seed/receiving/harbor-riser-stack.svg",
  "metro-truss": "seed/receiving/metro-truss-inbound.svg",
  "brightline-pallet": "seed/receiving/brightline-pallet-wrap.svg",
};

export const NORTHLINE_DAMAGE_PHOTO = "seed/items/damage-corner.svg";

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