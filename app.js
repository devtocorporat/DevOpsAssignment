(function (root) {
  "use strict";

  const STORAGE_KEY = "task-tracker.tasks";

  function parseNaturalTask(text, now = new Date()) {
    let working = text.trim();
    if (!working) {
      return { title: "", tags: [], dueAt: null, reminder: null };
    }

    const tags = [];
    if (/(\burgen(t|cy)\b)/i.test(working)) {
      tags.push("urgent");
    }

    const tagMatches = [...working.matchAll(/(?:tagged?\s+(?:as\s+)?:?\s*|#)([a-z][\w-]*)/gi)];
    tagMatches.forEach((match) => {
      const tag = match[1].toLowerCase();
      if (!tags.includes(tag)) {
        tags.push(tag);
      }
    });

    let dueDate = null;
    let dueText = "";

    const weekdayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const weekdayMatch = working.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
    if (weekdayMatch) {
      const targetDay = weekdayNames.indexOf(weekdayMatch[1].toLowerCase());
      if (targetDay >= 0) {
        dueDate = new Date(now);
        const distance = (targetDay - dueDate.getDay() + 7) % 7 || 7;
        dueDate.setDate(dueDate.getDate() + distance);
        dueText = weekdayMatch[0];
      }
    } else if (/\btomorrow\b/i.test(working)) {
      dueDate = new Date(now);
      dueDate.setDate(dueDate.getDate() + 1);
      dueText = working.match(/\btomorrow\b/i)[0];
    } else if (/\btoday\b/i.test(working)) {
      dueDate = new Date(now);
      dueText = working.match(/\btoday\b/i)[0];
    }

    const monthMatch = working.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:,\s*(\d{4}))?\b/i);
    if (monthMatch) {
      const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
      const year = monthMatch[3] ? Number(monthMatch[3]) : now.getFullYear();
      dueDate = new Date(year, monthNames.indexOf(monthMatch[1].toLowerCase()), Number(monthMatch[2]));
      dueText = monthMatch[0];
      if (!monthMatch[3] && dueDate < now) {
        dueDate.setFullYear(dueDate.getFullYear() + 1);
      }
    }

    let timeMatch = working.match(/\bat\s+(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/i);
    let hasTime = Boolean(timeMatch);
    if (!timeMatch) {
      timeMatch = working.match(/\bat\s+(\d{1,2}):(\d{2})(?:\s*(am|pm))?\b/i);
      hasTime = Boolean(timeMatch);
    }

    if (dueDate && !hasTime) {
      dueDate.setHours(9, 0, 0, 0);
    }

    if (hasTime) {
      if (!dueDate) {
        dueDate = new Date(now);
      }
      let hours = Number(timeMatch[1]);
      const minutes = timeMatch[2] ? Number(timeMatch[2]) : 0;
      const meridiem = timeMatch[3] ? timeMatch[3].toLowerCase() : "";
      if (meridiem === "pm" && hours < 12) hours += 12;
      if (meridiem === "am" && hours === 12) hours = 0;
      dueDate.setHours(hours, minutes, 0, 0);
      if (!weekdayMatch && !/\btomorrow\b/i.test(working) && !/\btoday\b/i.test(working) && !monthMatch && dueDate <= now) {
        dueDate.setDate(dueDate.getDate() + 1);
      }
    }

    let reminder = null;
    const relativeReminderMatch = working.match(/\b(?:remind(?:er)?\s*(?:me\s*)?|alert\s+(?:me\s*)?)(\d{1,3})\s*(minutes?|hours?|days?)\s+(?:before|earlier)\b/i);
    if (relativeReminderMatch) {
      const amount = Number(relativeReminderMatch[1]);
      const unit = relativeReminderMatch[2].toLowerCase();
      const multiplier = unit.startsWith("hour") ? 60 : unit.startsWith("day") ? 1440 : 1;
      reminder = { mode: "minutesBefore", minutes: amount * multiplier };
    } else if (/\b(?:remind(?:er)?\s*(?:me\s*)?|alert\s+(?:me\s*)?)in\s+(\d{1,3})\s*(minutes?|hours?|days?)\b/i.test(working)) {
      const match = working.match(/\b(?:remind(?:er)?\s*(?:me\s*)?|alert\s+(?:me\s*)?)in\s+(\d{1,3})\s*(minutes?|hours?|days?)\b/i);
      const amount = Number(match[1]);
      const unit = match[2].toLowerCase();
      const multiplier = unit.startsWith("hour") ? 60 : unit.startsWith("day") ? 1440 : 1;
      reminder = { mode: "minutesFromNow", minutes: amount * multiplier };
    } else if (tags.includes("urgent") && dueDate) {
      reminder = { mode: "minutesBefore", minutes: 60 };
    }

    working = working
      .replace(/\bat\s+\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b/gi, "")
      .replace(/\bat\s+\d{1,2}:\d{2}(?:\s*(?:am|pm))?\b/gi, "")
      .replace(/\b(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday|today|tomorrow)\b/gi, "")
      .replace(/\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:,\s*\d{4})?\b/gi, "")
      .replace(/(?:tagged?\s+(?:as\s+)?:?\s*|#)[a-z][\w-]*/gi, "")
      .replace(/\b(?:urgent|urgency)\b/gi, "")
      .replace(/\b(?:remind(?:er)?\s*(?:me\s*)?|alert\s+(?:me\s*)?)(?:in\s+)?\d{1,3}\s*(?:minutes?|hours?|days?)\s*(?:before|earlier)?\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .replace(/^[,\s-]+|[,\s-]+$/g, "")
      .trim();

    return {
      title: working,
      tags,
      dueAt: dueDate ? dueDate.toISOString() : null,
      reminder
    };
  }

  function createTask(title, id, options = {}) {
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
      createdAt: Date.now(),
      dueAt: options.dueAt || null,
      tags: Array.isArray(options.tags) ? options.tags : [],
      reminder: options.reminder || null,
      alerted: false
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
    parseNaturalTask,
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
    const voiceButton = document.querySelector("#voice-button");
    const voiceStatus = document.querySelector("#voice-status");
    const alertsButton = document.querySelector("#alerts-button");
    const alertBanner = document.querySelector("#alert-banner");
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

          const content = document.createElement("div");
          content.className = "task-content";
          content.append(title);

          if (task.tags?.length || task.dueAt || task.reminder) {
            const meta = document.createElement("div");
            meta.className = "task-meta";

            (task.tags || []).forEach((tag) => {
              const tagElement = document.createElement("span");
              tagElement.className = `task-tag${tag === "urgent" ? " urgent" : ""}`;
              tagElement.textContent = `#${tag}`;
              meta.append(tagElement);
            });

            if (task.dueAt) {
              const dueElement = document.createElement("span");
              dueElement.textContent = `Due ${new Date(task.dueAt).toLocaleString([], {
                dateStyle: "medium",
                timeStyle: "short"
              })}`;
              meta.append(dueElement);
            }

            if (task.reminder) {
              const reminderElement = document.createElement("span");
              reminderElement.textContent = task.reminder.mode === "minutesBefore"
                ? `Alert ${task.reminder.minutes} min before`
                : `Alert in ${task.reminder.minutes} min`;
              meta.append(reminderElement);
            }

            content.append(meta);
          }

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
          item.append(toggle, content, actions);
        }

        list.append(item);
      });

      const activeCount = tasks.filter((task) => !task.completed).length;
      count.textContent = `${activeCount} active`;
      emptyState.hidden = visibleTasks.length !== 0;
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const parsed = parseNaturalTask(input.value, new Date());
      const taskTitle = parsed.title || input.value.trim();
      const reminder = parsed.reminder?.mode === "minutesFromNow"
        ? {
            mode: "at",
            at: new Date(Date.now() + parsed.reminder.minutes * 60000).toISOString(),
            minutes: parsed.reminder.minutes
          }
        : parsed.reminder;
      const task = createTask(taskTitle, undefined, {
        dueAt: parsed.dueAt,
        tags: parsed.tags,
        reminder
      });
      if (!task) {
        return;
      }

      tasks = [task, ...tasks];
      input.value = "";
      persistAndRender();
      input.focus();
    });

    if (voiceButton) {
      const SpeechRecognition = root.SpeechRecognition || root.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        voiceButton.hidden = true;
        voiceStatus.textContent = "Voice recognition is unavailable; use the text input.";
      } else {
        const recognition = new SpeechRecognition();
        recognition.lang = "en-US";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        voiceButton.addEventListener("click", () => {
          try {
            recognition.start();
            voiceButton.classList.add("is-listening");
            voiceButton.textContent = "Listening";
            voiceStatus.textContent = "Listening...";
          } catch (_error) {
            voiceStatus.textContent = "Voice recognition is already active.";
          }
        });

        recognition.addEventListener("result", (event) => {
          const transcript = event.results[0][0].transcript;
          input.value = transcript;
          voiceStatus.textContent = `Heard: "${transcript}"`;
          form.requestSubmit();
        });

        recognition.addEventListener("end", () => {
          voiceButton.classList.remove("is-listening");
          voiceButton.textContent = "Voice";
          if (voiceStatus.textContent === "Listening...") {
            voiceStatus.textContent = "No speech was detected.";
          }
        });

        recognition.addEventListener("error", (event) => {
          voiceStatus.textContent = `Voice unavailable: ${event.error}. You can type instead.`;
        });
      }
    }

    function updateAlertsButton() {
      if (!("Notification" in window) || !alertsButton) {
        if (alertsButton) alertsButton.hidden = true;
        return;
      }
      alertsButton.textContent = Notification.permission === "granted"
        ? "Alerts enabled"
        : Notification.permission === "denied"
          ? "Alerts blocked"
          : "Enable alerts";
    }

    function checkReminders() {
      if (!alertBanner) return;

      const now = Date.now();
      const dueAlert = tasks.find((task) => {
        if (task.completed || task.alerted || !task.reminder) return false;

        let reminderTime = null;
        if (task.reminder.mode === "minutesBefore" && task.dueAt) {
          reminderTime = new Date(task.dueAt).getTime() - task.reminder.minutes * 60000;
        } else if (task.reminder.mode === "at" && task.reminder.at) {
          reminderTime = new Date(task.reminder.at).getTime();
        }
        return reminderTime !== null && now >= reminderTime;
      });

      if (!dueAlert) {
        alertBanner.hidden = true;
        return;
      }

      const message = `Reminder: ${dueAlert.title}`;
      alertBanner.textContent = message;
      alertBanner.hidden = false;

      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("Task reminder", { body: dueAlert.title });
      }

      tasks = tasks.map((task) => task.id === dueAlert.id
        ? { ...task, alerted: true }
        : task);
      saveTasks(localStorage, tasks);
    }

    if (alertsButton) {
      updateAlertsButton();
      alertsButton.addEventListener("click", async () => {
        if (!("Notification" in window)) {
          alertBanner.hidden = false;
          alertBanner.textContent = "Browser notifications are unavailable; reminders will appear here while the app stays open.";
          return;
        }
        const permission = await Notification.requestPermission();
        updateAlertsButton();
        if (permission === "granted") {
          voiceStatus.textContent = "Browser alerts enabled.";
        } else {
          voiceStatus.textContent = "Notifications are not enabled; in-app reminders remain available.";
        }
      });
    }

    checkReminders();
    window.setInterval(checkReminders, 30000);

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
