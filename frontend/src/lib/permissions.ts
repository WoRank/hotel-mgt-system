export type Role =
  | "super_admin" | "general_manager" | "front_desk" | "reception_supervisor"
  | "cashier" | "storekeeper" | "accountant" | "auditor" | "housekeeping";

const POLICY: Record<string, Role[]> = {
  "user:manage": ["super_admin"],
  "property:manage": ["super_admin", "general_manager"],
  "room:read": ["super_admin", "general_manager", "front_desk", "reception_supervisor", "housekeeping"],
  "room:manage": ["super_admin", "general_manager"],
  "guest:read": ["super_admin", "general_manager", "front_desk", "reception_supervisor"],
  "guest:manage": ["super_admin", "general_manager", "front_desk", "reception_supervisor"],
  "reservation:read": ["super_admin", "general_manager", "front_desk", "reception_supervisor"],
  "reservation:create": ["super_admin", "general_manager", "front_desk", "reception_supervisor"],
  "reservation:cancel": ["super_admin", "general_manager", "front_desk", "reception_supervisor"],
  "checkin:execute": ["super_admin", "general_manager", "front_desk", "reception_supervisor"],
  "checkout:execute": ["super_admin", "general_manager", "front_desk", "reception_supervisor"],
  "housekeeping:read": ["super_admin", "general_manager", "housekeeping", "front_desk", "reception_supervisor"],
  "housekeeping:manage": ["super_admin", "general_manager", "housekeeping"],
  "pos:sale": ["super_admin", "general_manager", "cashier"],
  "pos:void": ["super_admin", "general_manager", "reception_supervisor"],
  "inventory:read": ["super_admin", "general_manager", "storekeeper"],
  "inventory:manage": ["super_admin", "general_manager", "storekeeper"],
  "procurement:manage": ["super_admin", "general_manager", "storekeeper"],
  "audit:read": ["super_admin", "general_manager", "auditor"],
};

export function can(role: string | undefined, resource: string, action: string): boolean {
  if (!role) return false;
  return POLICY[`${resource}:${action}`]?.includes(role as Role) ?? false;
}