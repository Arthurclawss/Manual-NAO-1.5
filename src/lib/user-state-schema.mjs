export async function migrateUserState(db) {
  await db.schema.createTable("user_module_progress").ifNotExists()
    .addColumn("user_id", "text", (column) => column.notNull().references("user.id").onDelete("cascade"))
    .addColumn("module_id", "integer", (column) => column.notNull())
    .addColumn("progress", "integer", (column) => column.notNull().defaultTo(0))
    .addColumn("quiz_score", "integer")
    .addColumn("updated_at", "bigint", (column) => column.notNull())
    .addPrimaryKeyConstraint("user_module_progress_pk", ["user_id", "module_id"])
    .execute();

  await db.schema.createTable("user_profiles").ifNotExists()
    .addColumn("user_id", "text", (column) => column.primaryKey().notNull().references("user.id").onDelete("cascade"))
    .addColumn("avatar_json", "text", (column) => column.notNull())
    .addColumn("updated_at", "bigint", (column) => column.notNull())
    .execute();
}
