// Shared guards for creating employees (teachers, staff) that come with a
// sign-in account. The account is made before the people record, so every
// check that can fail must run first — or the account must be undone.

import type { Model, QueryFilter, Types } from "mongoose";
import { User, UserRole } from "@fluxlearn/db";
import {
  withTenant,
  type TenantScopedDoc,
} from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";
import { AppError } from "../../utils/envelope.js";

/**
 * 409 when the employee ID is taken in this school. Soft-deleted records count:
 * the (schoolId, employeeId) unique index covers them too.
 */
export async function assertEmployeeIdFree<TDoc extends TenantScopedDoc>(
  model: Model<TDoc>,
  ctx: TenantContext,
  employeeId: string
): Promise<void> {
  const filter = {
    employeeId,
    _includeDeleted: true,
  } as unknown as QueryFilter<TDoc>;
  const taken = await withTenant(model, ctx).findOne(filter).select("_id");
  if (taken) {
    throw new AppError(
      "CONFLICT",
      "Another record already uses this employee ID.",
      409
    );
  }
}

/**
 * Runs `create`; if it throws (e.g. a concurrent request took the employee ID),
 * removes the sign-in account and role made for it in this request, then
 * rethrows. The account is brand new, so nothing else can reference it yet.
 */
export async function withAccountRollback<T>(
  userId: Types.ObjectId,
  create: () => Promise<T>
): Promise<T> {
  try {
    return await create();
  } catch (err) {
    await UserRole.deleteMany({ userId });
    await User.deleteOne({ _id: userId });
    throw err;
  }
}
