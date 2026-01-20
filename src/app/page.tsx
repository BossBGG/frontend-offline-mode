'use client';

import OfflineIndicator from "../components/OfflineIndicator";
import TaskForm from "../components/TaskForm";
import TaskList from "../components/TaskList";

export default function Home() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black">
      <OfflineIndicator />
      
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Header */}
        <header className="mb-8">
          <h1 className="text-4xl font-bold text-zinc-900 dark:text-zinc-100 mb-2">
            Offline Task Manager
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            Create, edit, and manage tasks with automatic offline sync
          </p>
        </header>

        {/* Main Content */}
        <div className="grid gap-8 lg:grid-cols-2">
          {/* Task Form */}
          <div>
            <TaskForm />
          </div>

          {/* Task List */}
          <div>
            <TaskList />
          </div>
        </div>

        {/* Testing Instructions */}
        <div className="mt-12 bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-900 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4 text-blue-900 dark:text-blue-100">
            🧪 Testing Instructions
          </h2>
          <ol className="space-y-3 text-sm text-blue-800 dark:text-blue-200">
            <li className="flex gap-2">
              <span className="font-bold">1.</span>
              <span>Make sure backend is running at http://localhost:4000</span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold">2.</span>
              <span>Create some tasks while online - they will sync immediately</span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold">3.</span>
              <span>Open DevTools (F12) → Network tab → Enable "Offline" mode</span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold">4.</span>
              <span>Create/edit/delete tasks while offline - they will be saved locally</span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold">5.</span>
              <span>Disable "Offline" mode - tasks will automatically sync</span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold">6.</span>
              <span>Check the top-right indicator to see sync status and pending changes</span>
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}