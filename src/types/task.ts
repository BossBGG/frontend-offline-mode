export interface Task {
  id: string;
  title: string;
  description?: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  version: number;
  clientId?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  
  // Offline sync fields
  _synced?: boolean;
  _pendingOperation?: 'create' | 'update' | 'delete';
  _localUpdatedAt?: string;
}

export interface SyncQueueItem {
  id: string;
  taskId: string;
  operation: 'create' | 'update' | 'delete';
  data: Partial<Task>;
  timestamp: string;
  retries: number;
}