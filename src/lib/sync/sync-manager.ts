import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/dexie-db';
import { taskApi, isOnline } from '../api/client';
import { Task, SyncQueueItem } from '@/types/task';

export class SyncManager {
  private static instance: SyncManager;
  private clientId: string;
  private isSyncing = false;
  private lastSyncAt: string | null = null;

  private constructor() {
    this.clientId = this.getOrCreateClientId();
    this.loadLastSyncTime();
  }

  static getInstance(): SyncManager {
    if (!SyncManager.instance) {
      SyncManager.instance = new SyncManager();
    }
    return SyncManager.instance;
  }

  private getOrCreateClientId(): string {
    let clientId = localStorage.getItem('clientId');
    if (!clientId) {
      clientId = uuidv4();
      localStorage.setItem('clientId', clientId);
    }
    return clientId;
  }

  private loadLastSyncTime() {
    this.lastSyncAt = localStorage.getItem('lastSyncAt');
  }

  private saveLastSyncTime(timestamp: string) {
    this.lastSyncAt = timestamp;
    localStorage.setItem('lastSyncAt', timestamp);
  }

  // Add to sync queue
  async queueOperation(
    operation: 'create' | 'update' | 'delete',
    taskId: string,
    data: Partial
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
              await taskApi.update(item.taskId, item.data);
              break;
            case 'delete':
              await taskApi.delete(item.taskId);
              break;
          }

          // Mark task as synced
          await db.tasks.update(item.taskId, { _synced: true });
          
          // Remove from queue
          await db.syncQueue.delete(item.id);
        } catch (error) {
          console.error(`Failed to sync ${item.operation} for task ${item.taskId}:`, error);
          
          // Increment retry count
          await db.syncQueue.update(item.id, {
            retries: item.retries + 1,
          });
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
      const pendingTasks = await db.tasks.where('_synced').equals(false).toArray();
      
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