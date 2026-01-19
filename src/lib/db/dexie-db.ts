import Dexie, { Table } from 'dexie';
import { Task, SyncQueueItem } from '@/types/task';

export class AppDatabase extends Dexie {
  tasks!: Table;
  syncQueue!: Table;

  constructor() {
    super('OfflineCrudDB');
    
    this.version(1).stores({
      tasks: 'id, completed, priority, createdAt, updatedAt, _synced',
      syncQueue: 'id, taskId, operation, timestamp',
    });
  }
}

export const db = new AppDatabase();