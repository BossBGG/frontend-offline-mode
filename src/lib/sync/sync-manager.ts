import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/dexie-db';
import { taskApi, isOnline } from '../api/client';
import { Task, SyncQueueItem } from '@/src/types/task';


export class SyncManager {
  private static instance: SyncManager;
  private clientId: string;
  private isSyncing = false;
  private lastSyncAt: string | null = null;

  private constructor() {
    this.clientId = this.getOrCreateClientId();
    this.loadLastSyncTime();
  }

  // Call this when client-side is available to ensure proper clientId
  refreshClientId() {
    if (typeof window !== 'undefined') {
      this.clientId = this.getOrCreateClientId();
    }
  }

  static getInstance(): SyncManager {
    if (!SyncManager.instance) {
      SyncManager.instance = new SyncManager();
    }
    return SyncManager.instance;
  }

  private getOrCreateClientId(): string {
    if (typeof window === 'undefined') {
      // Generate a consistent UUID for server-side rendering
      // This will be replaced with proper localStorage value on client-side
      return '00000000-0000-0000-0000-000000000000';
    }
    
    let clientId = localStorage.getItem('clientId');
    if (!clientId) {
      clientId = uuidv4();
      localStorage.setItem('clientId', clientId);
    }
    return clientId;
  }

  private loadLastSyncTime() {
    if (typeof window === 'undefined') {
      return;
    }
    this.lastSyncAt = localStorage.getItem('lastSyncAt');
  }

  private saveLastSyncTime(timestamp: string) {
    if (typeof window === 'undefined') {
      return;
    }
    this.lastSyncAt = timestamp;
    localStorage.setItem('lastSyncAt', timestamp);
  }

  // Add to sync queue
  async queueOperation(
    operation: 'create' | 'update' | 'delete',
    taskId: string,
    data: Partial<Task>
  ) {
    const queueItem: SyncQueueItem = {
      id: uuidv4(),
      taskId,
      operation,
      data,
      timestamp: new Date().toISOString(),
      retries: 0,
    };

    await db.syncQueue.add(queueItem);
  }

  // Process sync queue
  async processQueue() {
    if (this.isSyncing || !isOnline()) {
      return;
    }

    this.isSyncing = true;

    try {
      const queueItems = await db.syncQueue.toArray();
      
      for (const item of queueItems) {
        try {
          switch (item.operation) {
            case 'create':
              await taskApi.create({ ...item.data, clientId: this.clientId });
              break;
            case 'update':
              // Extract only the fields that should be updated (exclude sync fields)
              const { _synced, _pendingOperation, ...updateData } = item.data as any;
              
              try {
                await taskApi.update(item.taskId, updateData);
              } catch (updateError: any) {
                // If version conflict, fetch latest version and retry
                if (updateError.response?.status === 409) {
                  console.warn(`Version conflict for task ${item.taskId}, fetching latest version`);
                  const latestTask = await taskApi.getOne(item.taskId);
                  // Merge local changes with latest version
                  const mergedData = { ...latestTask, ...updateData, version: latestTask.version };
                  await taskApi.update(item.taskId, mergedData);
                } else {
                  throw updateError;
                }
              }
              break;
            case 'delete':
              await taskApi.delete(item.taskId);
              break;
          }

          // Mark task as synced and update with server response
          if (item.operation === 'update') {
            // For update operations, we need to get the updated task from server
            const updatedTask = await taskApi.getOne(item.taskId);
            await db.tasks.put({
              ...updatedTask,
              _synced: true,
              _pendingOperation: undefined,
            });
          } else {
            // For other operations, just mark as synced
            await db.tasks.update(item.taskId, { _synced: true });
          }
          
          // Remove from queue
          await db.syncQueue.delete(item.id);
          
          // If this was a delete operation, remove the task from local IndexedDB
          if (item.operation === 'delete') {
            await db.tasks.delete(item.taskId);
          }
        } catch (error: any) {
          console.error(`Failed to sync ${item.operation} for task ${item.taskId}:`, error);
          
          // Handle specific HTTP errors
          if (error.response) {
            const status = error.response.status;
            
            // For 404 (Not Found) or 409 (Conflict), remove from queue as these are unrecoverable
            if (status === 404 || status === 409) {
              console.warn(`Removing ${item.operation} for task ${item.taskId} from queue - ${status === 404 ? 'Task not found' : 'Version conflict'}`);
              await db.syncQueue.delete(item.id);
              
              // If task was deleted on server, also remove from local DB
              if (status === 404) {
                await db.tasks.delete(item.taskId);
              }
              continue;
            }
          }
          
          // Increment retry count for other errors
          await db.syncQueue.update(item.id, {
            retries: item.retries + 1,
          });
          
          // Remove from queue after max retries (5)
          if (item.retries >= 4) {
            console.error(`Max retries exceeded for ${item.operation} task ${item.taskId}, removing from queue`);
            await db.syncQueue.delete(item.id);
          }
        }
      }
    } finally {
      this.isSyncing = false;
    }
  }

  // Full sync with server
  async fullSync() {
    if (!isOnline()) {
      console.log('Offline - skipping sync');
      return;
    }

    try {
      // Get pending changes
      const pendingTasks = await db.tasks.where('_synced').equals(0).toArray();
      
      const changes = {
        created: pendingTasks.filter(t => t._pendingOperation === 'create'),
        updated: pendingTasks.filter(t => t._pendingOperation === 'update'),
        deleted: pendingTasks
          .filter(t => t._pendingOperation === 'delete')
          .map(t => t.id),
      };

      // Send to server
      const syncResult = await taskApi.sync({
        clientId: this.clientId,
        lastSyncAt: this.lastSyncAt,
        changes,
      });

      // Apply server changes to local DB
      for (const serverTask of syncResult.serverChanges) {
        if (serverTask.deletedAt) {
          await db.tasks.delete(serverTask.id);
        } else {
          await db.tasks.put({
            ...serverTask,
            _synced: true,
            _pendingOperation: undefined,
          });
        }
      }

      // Save sync timestamp
      this.saveLastSyncTime(syncResult.timestamp);

      console.log('Sync completed successfully');
    } catch (error) {
      console.error('Sync failed:', error);
      throw error;
    }
  }

  // Auto-sync on reconnect
  setupAutoSync() {
    if (typeof window === 'undefined') return;

    // Ensure we have proper clientId on client-side
    this.refreshClientId();

    window.addEventListener('online', () => {
      console.log('Back online - syncing...');
      this.processQueue();
      this.fullSync();
    });

    // Periodic sync every 5 minutes
    setInterval(() => {
      if (isOnline()) {
        this.processQueue();
      }
    }, 5 * 60 * 1000);
  }
}

export const syncManager = SyncManager.getInstance();