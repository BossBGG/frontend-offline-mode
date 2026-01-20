'use client';


import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { setOnlineStatus, setPendingChanges } from '../store/slices/syncSlice';
import { syncTasks } from '../store/slices/tasksSlice';
import { db } from '../lib/db/dexie-db';
import { RootState } from '../store/store';

export default function OfflineIndicator() {
    const dispatch = useDispatch();
    const { isOnline, isSyncing, lastSyncAt, pendingChanges } = useSelector(
        (state: RootState) => state.sync
    );

    useEffect(() => {
        let isCheckingConnection = false;
        
        const checkActualConnection = async (): Promise<boolean> => {
            if (isCheckingConnection) return navigator.onLine;
            
            isCheckingConnection = true;
            try {
                // Try to fetch from the server with timeout
                const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/health`, {
                    method: 'HEAD',
                    mode: 'no-cors',
                    cache: 'no-cache',
                    signal: AbortSignal.timeout(3000)
                });
                return true;
            } catch (error: unknown) {
                console.log('Connection check failed:', error instanceof Error ? error.message : 'Unknown error');
                return false;
            } finally {
                isCheckingConnection = false;
            }
        };

        const updateOnlineStatus = async () => {
            const navigatorStatus = navigator.onLine;
            const actualStatus = navigatorStatus ? await checkActualConnection() : false;
            
            console.log('Network status - Navigator:', navigatorStatus ? 'Online' : 'Offline', 'Actual:', actualStatus ? 'Online' : 'Offline');
            dispatch(setOnlineStatus(actualStatus));
        };

        const updatePendingCount = async () => {
            const count = await db.syncQueue.count();
            dispatch(setPendingChanges(count));
        };

        // Immediate check when component mounts
        updateOnlineStatus();
        updatePendingCount();

        // Listen for online/offline events
        window.addEventListener('online', updateOnlineStatus);
        window.addEventListener('offline', updateOnlineStatus);

        // Also check connection status periodically as backup
        const connectionCheck = setInterval(updateOnlineStatus, 5000);

        // Update pending count periodically
        const pendingCountInterval = setInterval(updatePendingCount, 5000);

        return () => {
            window.removeEventListener('online', updateOnlineStatus);
            window.removeEventListener('offline', updateOnlineStatus);
            clearInterval(connectionCheck);
            clearInterval(pendingCountInterval);
        };
    }, [dispatch]);

    const handleSync = () => {
        dispatch(syncTasks() as any);
    };

    return (
        <div className="fixed top-4 right-4 z-50">
            <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-lg border border-zinc-200 dark:border-zinc-800 p-4 min-w-[250px]">
                <div className="flex items-center gap-3 mb-3">
                    <div
                        className={`w-3 h-3 rounded-full ${isOnline ? 'bg-green-500' : 'bg-red-500'
                            } animate-pulse`}
                    />
                    <span className="font-semibold text-sm">
                        {isOnline ? 'Online' : 'Offline'}
                    </span>
                </div>

                {pendingChanges > 0 && (
                    <div className="mb-3">
                        <p className="text-sm text-zinc-600 dark:text-zinc-400">
                            {pendingChanges} pending change{pendingChanges !== 1 ? 's' : ''}
                        </p>
                    </div>
                )}

                {lastSyncAt && (
                    <div className="mb-3">
                        <p className="text-xs text-zinc-500">
                            Last sync: {new Date(lastSyncAt).toLocaleTimeString()}
                        </p>
                    </div>
                )}

                {isOnline && (
                    <button
                        onClick={handleSync}
                        disabled={isSyncing}
                        className="w-full px-3 py-2 text-sm bg-blue-500 hover:bg-blue-600 disabled:bg-zinc-400 text-white rounded-md transition-colors"
                    >
                        {isSyncing ? 'Syncing...' : 'Sync Now'}
                    </button>
                )}

                {!isOnline && (
                    <div className="text-xs text-yellow-600 dark:text-yellow-400">
                        Changes will sync when back online
                    </div>
                )}
            </div>
        </div>
    );
}