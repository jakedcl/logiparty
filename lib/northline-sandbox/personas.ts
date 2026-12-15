export type NorthlineSandboxPersonaId =
  | "admin"
  | "manager"
  | "warehouse"
  | "driver"
  | "client_summit"
  | "client_harbor";

export type NorthlineSandboxPersona = {
  id: NorthlineSandboxPersonaId;
  buttonLabel: string;
  email: string;
  redirectPath: "/dashboard" | "/portal";
};

/** Allowlisted fixture personas for the hosted Northline sandbox only. */
export const NORTHLINE_SANDBOX_PERSONAS: readonly NorthlineSandboxPersona[] = [
  {
    id: "client_summit",
    buttonLabel: "Alex — Summit client",
    email: "alex@summit.test",
    redirectPath: "/portal",
  },
  {
    id: "manager",
    buttonLabel: "Morgan — Manager",
    email: "morgan@northline.test",
    redirectPath: "/dashboard",
  },
  {
    id: "warehouse",
    buttonLabel: "Pat — Warehouse",
    email: "pat@northline.test",
    redirectPath: "/dashboard",
  },
  {
    id: "driver",
    buttonLabel: "Jamie — Load-out driver",
    email: "jamie@northline.test",
    redirectPath: "/dashboard",
  },
  {
    id: "client_harbor",
    buttonLabel: "Sam — Harbor client",
    email: "sam@harbor.test",
    redirectPath: "/portal",
  },
  {
    id: "admin",
    buttonLabel: "Riley — Org admin",
    email: "riley@northline.test",
    redirectPath: "/dashboard",
  },
] as const;

const EMAIL_SET = new Set(
  NORTHLINE_SANDBOX_PERSONAS.map((p) => p.email.toLowerCase())
);

export function isAllowlistedSandboxPersonaEmail(email: string): boolean {
  return EMAIL_SET.has(email.trim().toLowerCase());
}

export function getSandboxPersona(
  id: string
): NorthlineSandboxPersona | undefined {
  return NORTHLINE_SANDBOX_PERSONAS.find((p) => p.id === id);
}

export function sandboxPersonaRoleFlags(persona: NorthlineSandboxPersona): {
  isOrgAdmin: boolean;
  isManager: boolean;
  isStaff: boolean;
  isClient: boolean;
} {
  switch (persona.id) {
    case "admin":
      return {
        isOrgAdmin: true,
        isManager: true,
        isStaff: false,
        isClient: false,
      };
    case "manager":
      return {
        isOrgAdmin: false,
        isManager: true,
        isStaff: true,
        isClient: false,
      };
    case "warehouse":
    case "driver":
      return {
        isOrgAdmin: false,
        isManager: false,
        isStaff: true,
        isClient: false,
      };
    case "client_summit":
    case "client_harbor":
      return {
        isOrgAdmin: false,
        isManager: false,
        isStaff: false,
        isClient: true,
      };
  }
}