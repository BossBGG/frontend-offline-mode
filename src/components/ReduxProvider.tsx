'use client';

import { useEffect } from 'react';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { syncManager } from '../lib/sync/sync-manager';
import { persistor, store } from '../store/store';


export default function ReduxProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Setup auto-sync on mount
    syncManager.setupAutoSync();
  }, []);

  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        {children}
      </PersistGate>
    </Provider>
  );
}