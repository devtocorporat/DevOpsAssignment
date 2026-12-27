"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseNaturalTask,
  createTask,
  toggleTask,
  updateTaskTitle,
  deleteTask,
  filterTasks,
  loadTasks,
  saveTasks
} = require("../app.js");

test("createTask trims titles and rejects blank titles", () => {
  assert.equal(createTask("   ", "blank"), null);
  const task = createTask("  Ship release  ", "task-1");
  assert.equal(task.id, "task-1");
  assert.equal(task.title, "Ship release");
  assert.equal(task.completed, false);
  assert.equal(typeof task.createdAt, "number");
});

test("task completion can be toggled", () => {
  const tasks = [{ id: "1", title: "One", completed: false }];
  const completed = toggleTask(tasks, "1");

  assert.equal(completed[0].completed, true);
  assert.equal(tasks[0].completed, false);
  assert.equal(toggleTask(completed, "1")[0].completed, false);
});

test("task titles can be edited and blank edits are ignored", () => {
  const tasks = [{ id: "1", title: "Before", completed: false }];

  assert.equal(updateTaskTitle(tasks, "1", "  After  ")[0].title, "After");
  assert.equal(updateTaskTitle(tasks, "1", "   "), tasks);
});

test("task deletion removes only the matching task", () => {
  const tasks = [
    { id: "1", title: "One", completed: false },
    { id: "2", title: "Two", completed: true }
  ];

  assert.deepEqual(deleteTask(tasks, "1"), [tasks[1]]);
  assert.equal(tasks.length, 2);
});

test("filters return all, active, or completed tasks", () => {
  const tasks = [
    { id: "1", title: "One", completed: false },
    { id: "2", title: "Two", completed: true }
  ];

  assert.equal(filterTasks(tasks, "all").length, 2);
  assert.deepEqual(filterTasks(tasks, "active"), [tasks[0]]);
  assert.deepEqual(filterTasks(tasks, "completed"), [tasks[1]]);
});

test("tasks round-trip through storage", () => {
  const values = new Map();
  const storage = {
    getItem(key) {
      return values.get(key) || null;
    },
    setItem(key, value) {
      values.set(key, value);
    }
  };
  const tasks = [{ id: "1", title: "Persist me", completed: false }];

  saveTasks(storage, tasks);
  assert.deepEqual(loadTasks(storage), tasks);
  assert.deepEqual(loadTasks({ getItem: () => "not-json" }), []);
});

test("natural-language parser extracts title, weekday, time, and urgent default", () => {
  const now = new Date(2026, 11, 26, 10, 0, 0);
  const parsed = parseNaturalTask("Renew domain invoice Friday at 4 PM, urgent", now);

  assert.equal(parsed.title, "Renew domain invoice");
  assert.deepEqual(parsed.tags, ["urgent"]);
  assert.equal(parsed.dueAt, new Date(2027, 0, 1, 16, 0, 0).toISOString());
  assert.deepEqual(parsed.reminder, { mode: "minutesBefore", minutes: 60 });
});

test("explicit reminder overrides urgent default", () => {
  const now = new Date(2026, 11, 26, 10, 0, 0);
  const parsed = parseNaturalTask("Submit report tomorrow at 9 AM urgent remind me 30 minutes before", now);

  assert.equal(parsed.title, "Submit report");
  assert.deepEqual(parsed.tags, ["urgent"]);
  assert.equal(parsed.dueAt, new Date(2026, 11, 27, 9, 0, 0).toISOString());
  assert.deepEqual(parsed.reminder, { mode: "minutesBefore", minutes: 30 });
});

test("parser supports tags and relative reminder phrases", () => {
  const now = new Date(2026, 11, 26, 10, 0, 0);
  const parsed = parseNaturalTask("Call client #work alert me in 20 minutes", now);

  assert.equal(parsed.title, "Call client");
  assert.deepEqual(parsed.tags, ["work"]);
  assert.equal(parsed.dueAt, null);
  assert.deepEqual(parsed.reminder, { mode: "minutesFromNow", minutes: 20 });
});

test("parser handles explicit month and 24-hour time", () => {
  const now = new Date(2026, 5, 1, 10, 0, 0);
  const parsed = parseNaturalTask("Plan release December 31 at 18:30", now);

  assert.equal(parsed.title, "Plan release");
  assert.equal(parsed.dueAt, new Date(2026, 11, 31, 18, 30, 0).toISOString());
});
