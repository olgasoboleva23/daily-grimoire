// Seed related SQLite rows through their owning repositories. Tests read through the stores or ORM.
import { projects } from "#/entities/project/model/repository/projects.js";
import { notes } from "#/pages/projects/model/repository/notes.js";

export const seedProjects = records => projects.edit(() => structuredClone(records));
export const seedProjectNotes = records => notes.edit(() => structuredClone(records));
