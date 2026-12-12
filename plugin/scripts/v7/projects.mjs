// Copy v6 project rows and their historical references into the new database.
export function migrateProjects({ source, db, idFor }) {
  const tablesByKind = { project: "projects", stage: "project_stages", task: "tasks" };
  const ref = (kind, key) => {
    if (key === null) return null;
    const table = tablesByKind[kind];
    if (!table) throw new Error("Unsupported journal reference kind: " + kind);
    return idFor(table, key);
  };
  const rows = table => source.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
  const project = db.prepare(`INSERT INTO projects
    (id,position,name,status,description,cover,result,notes,is_shown_in_calendar)
    VALUES (?,?,?,?,?,?,?,?,?)`);
  for (const [position, row] of rows("projects").entries()) {
    project.run(idFor("projects", row.id), position, row.name, row.status, row.description,
      row.cover, row.result, row.notes, row.show_in_calendar);
  }

  const link = db.prepare("INSERT INTO project_links(project_id,position,title,url) VALUES (?,?,?,?)");
  for (const row of rows("project_links"))
    link.run(idFor("projects", row.project_id), row.position, row.title, row.url);

  const stage = db.prepare("INSERT INTO project_stages(id,project_id,position,name) VALUES (?,?,?,?)");
  for (const row of rows("project_stages"))
    stage.run(idFor("project_stages", row.id), idFor("projects", row.project_id), row.position, row.name);

  const member = db.prepare("INSERT INTO project_stage_tasks(stage_id,position,task_id) VALUES (?,?,?)");
  for (const row of rows("project_stage_tasks"))
    member.run(idFor("project_stages", row.stage_id), row.position, idFor("tasks", row.task_id));

  const note = db.prepare(`INSERT INTO notes
    (id,owner_kind,owner_id,target_kind,target_id,title,text,link,at)
    VALUES (?,?,?,?,?,?,?,?,?)`);
  for (const row of rows("project_notes"))
    note.run(idFor("notes", row.id), row.owner_kind, ref(row.owner_kind, row.owner_id),
      row.target_kind, ref(row.target_kind, row.target_id), row.title, row.text, row.link, row.at);
}
