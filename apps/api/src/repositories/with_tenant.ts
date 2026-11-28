// The ONLY sanctioned way to read or write tenant-scoped collections.
//
// Mongoose 9 dropped the `FilterQuery` / `RootFilterQuery` aliases in favour of
// `QueryFilter`. `UpdateQuery` is still exported.

import type { Model, QueryFilter, UpdateQuery } from "mongoose";
import type { TenantContext } from "../types/context.js";

export interface TenantScopedDoc {
  schoolId?: unknown;
  deletedAt?: Date | null;
  createdBy?: unknown;
  updatedBy?: unknown;
}

export function withTenant<TDoc extends TenantScopedDoc>(
  model: Model<TDoc>,
  ctx: TenantContext
) {
  if (!ctx.schoolId) {
    throw new Error(
      "withTenant called without schoolId - use withSuperAdmin for platform routes"
    );
  }
  const scope = { schoolId: ctx.schoolId } as QueryFilter<TDoc>;

  return {
    find(filter: QueryFilter<TDoc> = {}) {
      return model.find({ ...filter, ...scope });
    },
    findOne(filter: QueryFilter<TDoc> = {}) {
      return model.findOne({ ...filter, ...scope });
    },
    findById(id: string) {
      return model.findOne({ _id: id, ...scope } as QueryFilter<TDoc>);
    },
    countDocuments(filter: QueryFilter<TDoc> = {}) {
      return model.countDocuments({ ...filter, ...scope });
    },
    create(doc: Partial<TDoc>) {
      return model.create({
        ...doc,
        schoolId: ctx.schoolId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
      } as Partial<TDoc>);
    },
    updateOne(filter: QueryFilter<TDoc>, update: UpdateQuery<TDoc>) {
      return model.updateOne(
        { ...filter, ...scope },
        { ...update, $set: { ...(update.$set ?? {}), updatedBy: ctx.userId } }
      );
    },
    updateMany(filter: QueryFilter<TDoc>, update: UpdateQuery<TDoc>) {
      return model.updateMany(
        { ...filter, ...scope },
        { ...update, $set: { ...(update.$set ?? {}), updatedBy: ctx.userId } }
      );
    },
    softDelete(filter: QueryFilter<TDoc>) {
      return model.updateOne(
        { ...filter, ...scope },
        { $set: { deletedAt: new Date(), updatedBy: ctx.userId } }
      );
    },
  };
}

export function withSuperAdmin<TDoc extends TenantScopedDoc>(
  model: Model<TDoc>,
  ctx?: TenantContext
) {
  return {
    find: (filter: QueryFilter<TDoc> = {}) => model.find(filter),
    findOne: (filter: QueryFilter<TDoc> = {}) => model.findOne(filter),
    findById: (id: string) => model.findById(id),
    countDocuments: (filter: QueryFilter<TDoc> = {}) =>
      model.countDocuments(filter),
    create: (doc: Partial<TDoc>) =>
      model.create({
        ...doc,
        ...(ctx ? { createdBy: ctx.userId, updatedBy: ctx.userId } : {}),
      } as Partial<TDoc>),
    updateOne: (filter: QueryFilter<TDoc>, update: UpdateQuery<TDoc>) =>
      model.updateOne(
        filter,
        ctx
          ? {
              ...update,
              $set: { ...(update.$set ?? {}), updatedBy: ctx.userId },
            }
          : update
      ),
    updateMany: (filter: QueryFilter<TDoc>, update: UpdateQuery<TDoc>) =>
      model.updateMany(
        filter,
        ctx
          ? {
              ...update,
              $set: { ...(update.$set ?? {}), updatedBy: ctx.userId },
            }
          : update
      ),
    softDelete: (filter: QueryFilter<TDoc>) =>
      model.updateOne(filter, {
        $set: {
          deletedAt: new Date(),
          ...(ctx ? { updatedBy: ctx.userId } : {}),
        },
      }),
  };
}
