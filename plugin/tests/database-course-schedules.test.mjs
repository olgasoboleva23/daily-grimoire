import { test } from "node:test";
import assert from "node:assert/strict";
import { database } from "#/shared/db/connection.js";
import { testDatabase } from "./stubs/database.mjs";

test("SQLite checks medicine schedules, dates, overlaps and historical marks", async t => {
  await testDatabase(t);
  await database.write(db => {
    db.run(`INSERT INTO medication_courses(start) VALUES ('2026-12-31');
      INSERT INTO course_medicines(course_id, name, position) VALUES (1, 'A', 0)`);
    const schedule = (time, from, to) => db.run(
      "INSERT INTO course_schedules(medicine_id,daytime,day_from,day_to) VALUES (1,?,?,?)",
      [time, from, to]);
    schedule("morning", 1, 3);
    schedule("evening", 1, 3);
    schedule("any", 4, 5);
    assert.throws(() => schedule("morning", 3, 4), /overlapping/);
    assert.throws(() => schedule("any", 2, 2), /overlapping/);
    assert.throws(() => schedule("day", 4, 5), /overlapping/);
    assert.throws(() => schedule("day", 10, 9), /CHECK/);
    assert.throws(() => db.run("UPDATE course_schedules SET day_from=2 WHERE id=3"), /overlapping/);
    const dose = date => db.run(
      "INSERT INTO course_doses(medicine_id,date,daytime) VALUES (1,?,'morning')", [date]);
    dose("2026-12-31");
    dose("2027-01-02");
    assert.throws(() => dose("2027-01-02"), /UNIQUE/);
    assert.throws(() => dose("2027-01-03"), /outside/);
    assert.throws(() => db.run("UPDATE course_doses SET daytime='day'"), /outside/);
    db.run(`UPDATE course_doses SET mark='✅'; UPDATE course_doses SET mark=NULL WHERE id=2;
      DELETE FROM course_schedules;
      UPDATE course_medicines SET is_archived=1;`);
    assert.throws(() => schedule("morning", 1, 3), /archived/);
    assert.deepEqual(db.exec("SELECT id, mark FROM course_doses ORDER BY id")[0].values,
      [[1, "✅"], [2, null]]);
    db.run("UPDATE course_doses SET mark=NULL WHERE id=1");
    assert.deepEqual(db.exec("SELECT id FROM course_doses")[0].values, [[2]]);
    return true;
  });
});

test("each course has its own daily notes, even on a shared date", async t => {
  await testDatabase(t);
  await database.write(db => {
    db.run(`INSERT INTO medication_courses(start,notes) VALUES
      ('2026-12-16','course one'), ('2026-12-16','course two')`);
    const note = (id, date, text) => db.run(`INSERT INTO course_day_notes
      (course_id,date,note) VALUES (?,?,?)`, [id, date, text]);
    note(1, "2026-12-16", "first");
    note(2, "2026-12-16", "second");
    assert.throws(() => note(1, "2026-12-16", "duplicate"), /UNIQUE/);
    assert.throws(() => note(3, "2026-12-16", "unknown course"), /FOREIGN KEY/);
    assert.throws(() => note(1, "2026-02-30", "invalid date"), /CHECK/);
    db.run("DELETE FROM medication_courses WHERE id = 1");
    assert.deepEqual(db.exec("SELECT course_id, note FROM course_day_notes")[0].values, [[2, "second"]]);
    assert.deepEqual(db.exec("SELECT notes FROM medication_courses")[0].values, [["course two"]]);
    return true;
  });
});
