(function() {
    'use strict';

    // ----- STATE -----
    let tasks = [];
    let currentFilter = 'all';
    let currentSort = 'newest';
    let editingId = null;

    // ----- DOM REFS -----
    const taskList = document.getElementById('taskList');
    const addForm = document.getElementById('addForm');
    const taskInput = document.getElementById('taskInput');
    const datetimeInput = document.getElementById('datetimeInput');
    const statsEl = document.getElementById('taskStats');

    const filterGroup = document.getElementById('filterGroup');
    const sortSelect = document.getElementById('sortSelect');

    const editModal = document.getElementById('editModal');
    const editForm = document.getElementById('editForm');
    const editTitle = document.getElementById('editTitle');
    const editDatetime = document.getElementById('editDatetime');
    const cancelEdit = document.getElementById('cancelEdit');

    // ----- HELPERS -----
    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }

    function formatDateForDisplay(dt) {
        if (!dt) return 'No date set';
        try {
            const d = new Date(dt);
            if (isNaN(d.getTime())) return 'Invalid date';
            const dateStr = d.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
            });
            const timeStr = d.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit'
            });
            return `${dateStr} · ${timeStr}`;
        } catch {
            return dt;
        }
    }

    function isOverdue(dt) {
        if (!dt) return false;
        try {
            const d = new Date(dt);
            if (isNaN(d.getTime())) return false;
            return d.getTime() < Date.now();
        } catch {
            return false;
        }
    }

    function getNowLocalString() {
        const now = new Date();
        const offset = now.getTimezoneOffset();
        const local = new Date(now.getTime() - offset * 60000);
        return local.toISOString().slice(0, 16);
    }

    // ----- STORAGE -----
    function loadTasks() {
        try {
            const stored = localStorage.getItem('taskflow_tasks');
            if (stored) {
                tasks = JSON.parse(stored);
                tasks = tasks.filter(t => t.id);
            } else {
                // Seed with examples
                const now = new Date();
                const future = new Date(now.getTime() + 86400000 * 2);
                tasks = [{
                    id: generateId(),
                    title: 'Review project proposal',
                    completed: false,
                    datetime: future.toISOString().slice(0, 16)
                }, {
                    id: generateId(),
                    title: 'Prepare weekly report',
                    completed: true,
                    datetime: now.toISOString().slice(0, 16)
                }, {
                    id: generateId(),
                    title: 'Call with design team',
                    completed: false,
                    datetime: ''
                }];
                saveTasks();
            }
        } catch {
            tasks = [];
        }
    }

    function saveTasks() {
        try {
            localStorage.setItem('taskflow_tasks', JSON.stringify(tasks));
        } catch {}
        updateStats();
        render();
    }

    // ----- RENDER -----
    function getFilteredAndSorted() {
        let filtered = [...tasks];

        if (currentFilter === 'active') {
            filtered = filtered.filter(t => !t.completed);
        } else if (currentFilter === 'completed') {
            filtered = filtered.filter(t => t.completed);
        }

        switch (currentSort) {
            case 'newest':
                filtered.sort((a, b) => {
                    const da = a.datetime ? new Date(a.datetime).getTime() : 0;
                    const db = b.datetime ? new Date(b.datetime).getTime() : 0;
                    return db - da || a.title.localeCompare(b.title);
                });
                break;
            case 'oldest':
                filtered.sort((a, b) => {
                    const da = a.datetime ? new Date(a.datetime).getTime() : 0;
                    const db = b.datetime ? new Date(b.datetime).getTime() : 0;
                    return da - db || a.title.localeCompare(b.title);
                });
                break;
            case 'due':
                filtered.sort((a, b) => {
                    const da = a.datetime ? new Date(a.datetime).getTime() : Number.MAX_SAFE_INTEGER;
                    const db = b.datetime ? new Date(b.datetime).getTime() : Number.MAX_SAFE_INTEGER;
                    return da - db || a.title.localeCompare(b.title);
                });
                break;
            case 'alpha':
                filtered.sort((a, b) => a.title.localeCompare(b.title));
                break;
            default:
                break;
        }

        return filtered;
    }

    function render() {
        const items = getFilteredAndSorted();

        if (items.length === 0) {
            taskList.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-clipboard-list"></i>
                    <p>No tasks here</p>
                    <div class="sub">Add a new task using the form above</div>
                </div>
            `;
            return;
        }

        let html = '';
        for (const task of items) {
            const checked = task.completed ? 'checked' : '';
            const completedClass = task.completed ? 'completed' : '';
            const dueDateDisplay = task.datetime ? formatDateForDisplay(task.datetime) : 'No date set';
            const overdue = !task.completed && isOverdue(task.datetime);
            const overdueClass = overdue ? 'overdue' : '';

            html += `
                <div class="task-item ${completedClass}" data-id="${task.id}">
                    <div class="task-check ${checked}" data-id="${task.id}"></div>
                    <div class="task-info">
                        <div class="task-title">${escapeHtml(task.title)}</div>
                        <div class="task-meta">
                            <span class="due-date ${overdueClass}">
                                <i class="fas fa-clock"></i> ${dueDateDisplay}
                                ${overdue ? ' <span style="color:#e74c3c;font-weight:600;">(Overdue)</span>' : ''}
                            </span>
                        </div>
                    </div>
                    <div class="task-actions">
                        <button class="btn-edit" data-id="${task.id}" title="Edit">
                            <i class="fas fa-pen"></i>
                        </button>
                        <button class="btn-delete" data-id="${task.id}" title="Delete">
                            <i class="fas fa-trash-can"></i>
                        </button>
                    </div>
                </div>
            `;
        }

        taskList.innerHTML = html;
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function updateStats() {
        const total = tasks.length;
        const completed = tasks.filter(t => t.completed).length;
        statsEl.textContent = `${completed} / ${total} tasks done`;
    }

    // ----- CRUD OPERATIONS -----
    function addTask(title, datetime) {
        const trimmed = title.trim();
        if (!trimmed) return false;
        const task = {
            id: generateId(),
            title: trimmed,
            completed: false,
            datetime: datetime || ''
        };
        tasks.push(task);
        saveTasks();
        return true;
    }

    function toggleComplete(id) {
        const task = tasks.find(t => t.id === id);
        if (task) {
            task.completed = !task.completed;
            saveTasks();
            return true;
        }
        return false;
    }

    function deleteTask(id) {
        tasks = tasks.filter(t => t.id !== id);
        saveTasks();
    }

    function getTask(id) {
        return tasks.find(t => t.id === id);
    }

    function updateTask(id, title, datetime) {
        const task = getTask(id);
        if (!task) return false;
        const trimmed = title.trim();
        if (!trimmed) return false;
        task.title = trimmed;
        task.datetime = datetime || '';
        saveTasks();
        return true;
    }

    // ----- EVENT DELEGATION (task list) -----
    taskList.addEventListener('click', (e) => {
        const target = e.target.closest('button, .task-check');
        if (!target) return;

        if (target.classList.contains('task-check')) {
            const id = target.dataset.id;
            if (id) toggleComplete(id);
            return;
        }

        if (target.closest('.btn-edit')) {
            const btn = target.closest('.btn-edit');
            const id = btn.dataset.id;
            if (id) openEditModal(id);
            return;
        }

        if (target.closest('.btn-delete')) {
            const btn = target.closest('.btn-delete');
            const id = btn.dataset.id;
            if (id && confirm('Delete this task?')) {
                deleteTask(id);
            }
            return;
        }
    });

    // ----- ADD FORM -----
    addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = taskInput.value;
        const datetime = datetimeInput.value;
        if (addTask(title, datetime)) {
            taskInput.value = '';
            datetimeInput.value = '';
            taskInput.focus();
        }
    });

    // ----- FILTER -----
    filterGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const filter = btn.dataset.filter;
        if (!filter) return;
        currentFilter = filter;
        filterGroup.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        render();
    });

    // ----- SORT -----
    sortSelect.addEventListener('change', (e) => {
        currentSort = e.target.value;
        render();
    });

    // ----- EDIT MODAL -----
    function openEditModal(id) {
        const task = getTask(id);
        if (!task) return;
        editingId = id;
        editTitle.value = task.title;
        editDatetime.value = task.datetime || '';
        editModal.classList.add('open');
        editTitle.focus();
        editTitle.select();
    }

    function closeEditModal() {
        editModal.classList.remove('open');
        editingId = null;
        editTitle.value = '';
        editDatetime.value = '';
    }

    cancelEdit.addEventListener('click', closeEditModal);

    editModal.addEventListener('click', (e) => {
        if (e.target === editModal) closeEditModal();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && editModal.classList.contains('open')) {
            closeEditModal();
        }
    });

    editForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (editingId === null) return;
        const title = editTitle.value;
        const datetime = editDatetime.value;
        if (updateTask(editingId, title, datetime)) {
            closeEditModal();
        } else {
            alert('Please enter a task title.');
        }
    });

    // ----- INIT -----
    function init() {
        loadTasks();
        datetimeInput.value = getNowLocalString();
        render();
    }

    init();

    // Expose for debugging (optional)
    window.__taskflow = { tasks, addTask, toggleComplete, deleteTask, updateTask };

})();