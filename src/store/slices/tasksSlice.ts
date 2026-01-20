import { isOnline, taskApi } from '@/src/lib/api/client';
import { db } from '@/src/lib/db/dexie-db';
import { syncManager } from '@/src/lib/sync/sync-manager';
import { Task } from '@/src/types/task';
import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { v4 as uuidv4 } from 'uuid';

interface TasksState {
  tasks: Task[];
  loading: boolean;
  error: string | null;
}

const initialState: TasksState = {
  tasks: [],
  loading: false,
  error: null,
};

// Async thunks
export const fetchTasks = createAsyncThunk('tasks/fetchTasks', async () => {
  if (isOnline()) {
    try {
      const serverTasks = await taskApi.getAll();
      // Save to IndexedDB
      await db.tasks.clear();
      await db.tasks.bulkAdd(serverTasks.map((task: Task) => ({ ...task, _synced: true })));
      return serverTasks;
    } catch (error) {
      console.error('Failed to fetch from server, loading from IndexedDB');
      const localTasks = await db.tasks.toArray();
      return localTasks;
    }
  } else {
    // Load from IndexedDB
    const localTasks = await db.tasks.toArray();
    return localTasks;
  }
});

export const createTask = createAsyncThunk(
  'tasks/createTask',
  async (taskData: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'version'>) => {
    const newTask: Task = {
      id: uuidv4(),
      ...taskData,
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _synced: false,
      _pendingOperation: 'create',
    };

    // Save to IndexedDB
    await db.tasks.add(newTask);

    // Queue for sync
    await syncManager.queueOperation('create', newTask.id, newTask);

    // Try to sync immediately if online
    if (isOnline()) {
      syncManager.processQueue();
    }

    return newTask;
  }
);

export const updateTask = createAsyncThunk(
  'tasks/updateTask',
  async ({ id, data }: { id: string; data: Partial<Task> }) => {
    const existingTask = await db.tasks.get(id);
    if (!existingTask) throw new Error('Task not found');

    const updatedTask: Task = {
      ...existingTask,
      ...data,
      version: existingTask.version + 1,
      updatedAt: new Date().toISOString(),
      _synced: false,
      _pendingOperation: 'update',
    };

    // Update in IndexedDB
    await db.tasks.put(updatedTask);

    // Queue for sync with full task data including version
    await syncManager.queueOperation('update', id, updatedTask);

    // Try to sync immediately if online
    if (isOnline()) {
      syncManager.processQueue();
    }

    return updatedTask;
  }
);

export const deleteTask = createAsyncThunk('tasks/deleteTask', async (id: string) => {
  // Mark as deleted in IndexedDB
  await db.tasks.update(id, {
    deletedAt: new Date().toISOString(),
    _synced: false,
    _pendingOperation: 'delete',
  });

  // Queue for sync
  await syncManager.queueOperation('delete', id, {});

  // Try to sync immediately if online
  if (isOnline()) {
    syncManager.processQueue();
  }

  return id;
});

export const syncTasks = createAsyncThunk('tasks/syncTasks', async () => {
  await syncManager.fullSync();
  const tasks = await db.tasks.toArray();
  return tasks.filter(task => !task.deletedAt);
});

const tasksSlice = createSlice({
  name: 'tasks',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch tasks
      .addCase(fetchTasks.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchTasks.fulfilled, (state, action) => {
        state.loading = false;
        state.tasks = action.payload.filter((task: Task) => !task.deletedAt);
      })
      .addCase(fetchTasks.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch tasks';
      })
      // Create task
      .addCase(createTask.fulfilled, (state, action) => {
        state.tasks.push(action.payload);
      })
      // Update task
      .addCase(updateTask.fulfilled, (state, action) => {
        const index = state.tasks.findIndex((t) => t.id === action.payload.id);
        if (index !== -1) {
          state.tasks[index] = action.payload;
        }
      })
      // Delete task
      .addCase(deleteTask.fulfilled, (state, action) => {
        state.tasks = state.tasks.filter((t) => t.id !== action.payload);
      })
      // Sync tasks
      .addCase(syncTasks.fulfilled, (state, action) => {
        state.tasks = action.payload;
      });
  },
});

export const { clearError } = tasksSlice.actions;
export default tasksSlice.reducer;