(function (root) {
  "use strict";

  const STORAGE_KEY = "task-tracker.tasks";

  function createTask(title, id) {
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      return null;
    }

    return {
      id: id || (root.crypto && root.crypto.randomUUID
        ? root.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`),
      title: cleanedTitle,
      completed: false,
      createdAt: Date.now()
    };
  }

  function toggleTask(tasks, id) {
    return tasks.map((task) => task.id === id
      ? { ...task, completed: !task.completed }
      : task);
  }

  function updateTaskTitle(tasks, id, title) {
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      return tasks;
    }

    return tasks.map((task) => task.id === id
      ? { ...task, title: cleanedTitle }
      : task);
  }

  function deleteTask(tasks, id) {
    return tasks.filter((task) => task.id !== id);
  }

  function filterTasks(tasks, filter) {
    if (filter === "active") {
      return tasks.filter((task) => !task.completed);
    }
    if (filter === "completed") {
      return tasks.filter((task) => task.completed);
    }
    return [...tasks];
  }

  function loadTasks(storage) {
    try {
      const saved = storage.getItem(STORAGE_KEY);
      if (!saved) {
        return [];
      }

      const tasks = JSON.parse(saved);
      return Array.isArray(tasks) ? tasks : [];
    } catch (_error) {
      return [];
    }
  }

  function saveTasks(storage, tasks) {
    storage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }

  const api = {
    STORAGE_KEY,
    createTask,
    toggleTask,
    updateTaskTitle,
    deleteTask,
    filterTasks,
    loadTasks,
    saveTasks
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof window !== "undefined") {
    window.TaskTracker = api;
  }

  function initializeApp() {
    const form = document.querySelector("#task-form");
    const input = document.querySelector("#task-input");
    const list = document.querySelector("#task-list");
    const emptyState = document.querySelector("#empty-state");
    const count = document.querySelector("#task-count");
    const filterButtons = [...document.querySelectorAll(".filter-button")];

    if (!form || !input || !list || !emptyState || !count) {
      return;
    }

    let tasks = loadTasks(localStorage);
    let currentFilter = "all";
    let editingId = null;

    function persistAndRender() {
      saveTasks(localStorage, tasks);
      render();
    }

    function render() {
      const visibleTasks = filterTasks(tasks, currentFilter);
      list.replaceChildren();

      visibleTasks.forEach((task) => {
        const item = document.createElement("li");
        item.className = `task-item${task.completed ? " completed" : ""}`;
        item.dataset.taskId = task.id;

        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "task-toggle";
        toggle.setAttribute("aria-label", task.completed
          ? `Mark "${task.title}" as active`
          : `Mark "${task.title}" as complete`);
        toggle.setAttribute("aria-pressed", String(task.completed));
        toggle.addEventListener("click", () => {
          tasks = toggleTask(tasks, task.id);
          persistAndRender();
        });

        if (editingId === task.id) {
          const editInput = document.createElement("input");
          editInput.className = "edit-input";
          editInput.value = task.title;
          editInput.maxLength = 200;
          editInput.setAttribute("aria-label", "Edit task title");

          const saveEdit = () => {
            tasks = updateTaskTitle(tasks, task.id, editInput.value);
            editingId = null;
            persistAndRender();
          };

          editInput.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              saveEdit();
            }
            if (event.key === "Escape") {
              editingId = null;
              render();
            }
          });

          const actions = document.createElement("div");
          actions.className = "task-actions";

          const saveButton = document.createElement("button");
          saveButton.type = "button";
          saveButton.className = "save-button";
          saveButton.textContent = "Save";
          saveButton.addEventListener("click", saveEdit);

          const cancelButton = document.createElement("button");
          cancelButton.type = "button";
          cancelButton.className = "cancel-button";
          cancelButton.textContent = "Cancel";
          cancelButton.addEventListener("click", () => {
            editingId = null;
            render();
          });

          actions.append(saveButton, cancelButton);
          item.append(toggle, editInput, actions);
          requestAnimationFrame(() => {
            editInput.focus();
            editInput.select();
          });
        } else {
          const title = document.createElement("span");
          title.className = "task-title";
          title.textContent = task.title;

          const actions = document.createElement("div");
          actions.className = "task-actions";

          const editButton = document.createElement("button");
          editButton.type = "button";
          editButton.className = "edit-button";
          editButton.textContent = "Edit";
          editButton.addEventListener("click", () => {
            editingId = task.id;
            render();
          });

          const deleteButton = document.createElement("button");
          deleteButton.type = "button";
          deleteButton.className = "delete-button";
          deleteButton.textContent = "Delete";
          deleteButton.addEventListener("click", () => {
            tasks = deleteTask(tasks, task.id);
            persistAndRender();
          });

          actions.append(editButton, deleteButton);
          item.append(toggle, title, actions);
        }

        list.append(item);
      });

      const activeCount = tasks.filter((task) => !task.completed).length;
      count.textContent = `${activeCount} active`;
      emptyState.hidden = visibleTasks.length !== 0;
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const task = createTask(input.value);
      if (!task) {
        return;
      }

      tasks = [task, ...tasks];
      input.value = "";
      persistAndRender();
      input.focus();
    });

    filterButtons.forEach((button) => {
      button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;
        filterButtons.forEach((filterButton) => {
          const isActive = filterButton === button;
          filterButton.classList.toggle("is-active", isActive);
          filterButton.setAttribute("aria-pressed", String(isActive));
        });
        render();
      });
    });

    render();
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initializeApp);
    } else {
      initializeApp();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
