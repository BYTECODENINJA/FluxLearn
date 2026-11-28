// services, and the audit logger read this - never req.body / req.params for
// schoolId..

import type { Types } from "mongoose";
import type { Role } from "@fluxlearn/types/roles";
import type { Permision } from "@fluxlearn/types/permisions";

export interface TenantContext {
  userId: Types.ObjectId;
  // Tenant scope. Null for super-admin requests; routes that bypass tenant
  // scope use withSuperAdmin() and assert this is null at the boundary.
  schoolId: Types.ObjectId | null;
  // The role the request was made under (a user may hold several; we record
  // the active one for audit). For super-admin requests this is "super_admin".
  role: Role;
  permissions: ReadonlySet<Permision>;
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      ctx?: TenantContext;
    }
  }
}
