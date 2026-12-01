// Drizzle/libSQL implementation of DailyLogRepository. All queries are scoped by userId
// (multi-user ready); this is the only place daily-log SQL lives — the rest of the app sees the interface.
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import {
  dailyLogs,
  exerciseEntries,
  walkPainPoints,
  walks as walksTable,
  type ExerciseEntry,
  type NewWalk,
  type NewWalkPainPoint,
  type Walk,
  type WalkPainPoint,
} from "@/db/schema";
import { byTimeOfDay } from "@/repositories/walk-order";
import type {
  DailyLogInput,
  DailyLogRepository,
  DailyLogWithExercises,
  WalkInput,
  WalkWithPainPoints,
} from "@/repositories/types";

// Pain points reference their walk's id, so the ids are generated here rather
// than by the database — that way a walk and its points fit in one batch.
function buildWalkRows(input: WalkInput[], dailyLogId: string) {
  const walkRows: NewWalk[] = [];
  const pointRows: NewWalkPainPoint[] = [];
  input.forEach(({ painPoints, ...walk }, sortOrder) => {
    const id = crypto.randomUUID();
    walkRows.push({ ...walk, id, dailyLogId, sortOrder });
    for (const point of painPoints) pointRows.push({ ...point, walkId: id });
  });
  return { walkRows, pointRows };
}

// Attaches each walk's pain points, earliest minute first.
function groupWalks(
  walkRows: Walk[],
  pointRows: WalkPainPoint[],
): WalkWithPainPoints[] {
  const byWalkId = new Map<string, WalkPainPoint[]>();
  for (const point of pointRows) {
    const list = byWalkId.get(point.walkId) ?? [];
    list.push(point);
    byWalkId.set(point.walkId, list);
  }
  return [...walkRows].sort(byTimeOfDay).map((walk) => ({
    ...walk,
    painPoints: (byWalkId.get(walk.id) ?? []).sort(
      (a, b) => a.minuteMark - b.minuteMark,
    ),
  }));
}

export class DrizzleDailyLogRepository implements DailyLogRepository {
  // All logs for a user, oldest first, with exercises and walks attached.
  // A few queries grouped in memory — fine at personal scale (hundreds of rows).
  async listAll(userId: string): Promise<DailyLogWithExercises[]> {
    const logs = await db
      .select()
      .from(dailyLogs)
      .where(eq(dailyLogs.userId, userId))
      .orderBy(asc(dailyLogs.date));
    if (logs.length === 0) return [];

    // Each joins back to daily_logs so only this user's rows are fetched.
    const [exerciseRows, walkRows, pointRows] = await Promise.all([
      db
        .select({ exercise: exerciseEntries })
        .from(exerciseEntries)
        .innerJoin(dailyLogs, eq(exerciseEntries.dailyLogId, dailyLogs.id))
        .where(eq(dailyLogs.userId, userId)),
      db
        .select({ walk: walksTable })
        .from(walksTable)
        .innerJoin(dailyLogs, eq(walksTable.dailyLogId, dailyLogs.id))
        .where(eq(dailyLogs.userId, userId)),
      db
        .select({ point: walkPainPoints })
        .from(walkPainPoints)
        .innerJoin(walksTable, eq(walkPainPoints.walkId, walksTable.id))
        .innerJoin(dailyLogs, eq(walksTable.dailyLogId, dailyLogs.id))
        .where(eq(dailyLogs.userId, userId)),
    ]);

    const exercisesByLogId = new Map<string, ExerciseEntry[]>();
    for (const { exercise } of exerciseRows) {
      const list = exercisesByLogId.get(exercise.dailyLogId) ?? [];
      list.push(exercise);
      exercisesByLogId.set(exercise.dailyLogId, list);
    }

    const walksByLogId = new Map<string, WalkWithPainPoints[]>();
    for (const walk of groupWalks(
      walkRows.map((r) => r.walk),
      pointRows.map((r) => r.point),
    )) {
      const list = walksByLogId.get(walk.dailyLogId) ?? [];
      list.push(walk);
      walksByLogId.set(walk.dailyLogId, list);
    }

    return logs.map((log) => ({
      ...log,
      exercises: exercisesByLogId.get(log.id) ?? [],
      walks: walksByLogId.get(log.id) ?? [],
    }));
  }

  async findByDate(userId: string, date: string): Promise<DailyLogWithExercises | null> {
    const rows = await db
      .select()
      .from(dailyLogs)
      .where(and(eq(dailyLogs.userId, userId), eq(dailyLogs.date, date)))
      .limit(1);
    const log = rows[0];
    if (!log) return null;

    const [exercises, walkRows] = await Promise.all([
      db.select().from(exerciseEntries).where(eq(exerciseEntries.dailyLogId, log.id)),
      db.select().from(walksTable).where(eq(walksTable.dailyLogId, log.id)),
    ]);

    const pointRows =
      walkRows.length > 0
        ? await db
            .select({ point: walkPainPoints })
            .from(walkPainPoints)
            .innerJoin(walksTable, eq(walkPainPoints.walkId, walksTable.id))
            .where(eq(walksTable.dailyLogId, log.id))
        : [];

    return {
      ...log,
      exercises,
      walks: groupWalks(walkRows, pointRows.map((r) => r.point)),
    };
  }

  // Create-or-replace for a given date. Runs as a batch so a failed write
  // can't leave a log with half its exercises or walks.
  async upsert(userId: string, input: DailyLogInput): Promise<DailyLogWithExercises> {
    const { exercises, walks, ...logFields } = input;
    const existing = await this.findByDate(userId, logFields.date);

    if (existing) {
      const { walkRows, pointRows } = buildWalkRows(walks, existing.id);
      // Replace: update log fields, then swap both child lists wholesale.
      // Deleting the walks cascades their pain points.
      await db.batch([
        db.update(dailyLogs).set(logFields).where(eq(dailyLogs.id, existing.id)),
        db.delete(exerciseEntries).where(eq(exerciseEntries.dailyLogId, existing.id)),
        db.delete(walksTable).where(eq(walksTable.dailyLogId, existing.id)),
        ...(exercises.length > 0
          ? [
              db
                .insert(exerciseEntries)
                .values(exercises.map((ex) => ({ ...ex, dailyLogId: existing.id }))),
            ]
          : []),
        ...(walkRows.length > 0 ? [db.insert(walksTable).values(walkRows)] : []),
        ...(pointRows.length > 0 ? [db.insert(walkPainPoints).values(pointRows)] : []),
      ]);
      const updated = await this.findByDate(userId, logFields.date);
      if (!updated) throw new Error(`Log for ${logFields.date} vanished during upsert`);
      return updated;
    }

    const [inserted] = await db
      .insert(dailyLogs)
      .values({ ...logFields, userId })
      .returning();
    const { walkRows, pointRows } = buildWalkRows(walks, inserted.id);
    const childInserts = [
      ...(exercises.length > 0
        ? [
            db
              .insert(exerciseEntries)
              .values(exercises.map((ex) => ({ ...ex, dailyLogId: inserted.id }))),
          ]
        : []),
      ...(walkRows.length > 0 ? [db.insert(walksTable).values(walkRows)] : []),
      ...(pointRows.length > 0 ? [db.insert(walkPainPoints).values(pointRows)] : []),
    ];
    // batch() demands a non-empty tuple, and a day can be logged with neither.
    if (childInserts.length > 0) {
      await db.batch(childInserts as [(typeof childInserts)[number], ...typeof childInserts]);
    }
    const created = await this.findByDate(userId, logFields.date);
    if (!created) throw new Error(`Log for ${logFields.date} vanished after insert`);
    return created;
  }

  // Exercises and walks are removed automatically by their ON DELETE CASCADE
  // foreign keys; pain points cascade in turn from the walks.
  async deleteByDate(userId: string, date: string): Promise<void> {
    await db
      .delete(dailyLogs)
      .where(and(eq(dailyLogs.userId, userId), eq(dailyLogs.date, date)));
  }

  // Every log for a user, in one statement — children cascade automatically.
  async deleteAll(userId: string): Promise<void> {
    await db.delete(dailyLogs).where(eq(dailyLogs.userId, userId));
  }
}
