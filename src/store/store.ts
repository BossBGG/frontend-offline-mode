import { configureStore } from '@reduxjs/toolkit';
import { persistStore, persistReducer } from 'redux-persist';
import storage from 'redux-persist/lib/storage';
import tasksReducer from './slices/tasksSlice';
import syncReducer from './slices/syncSlice';

const syncPersistConfig = {
  key: 'sync',
  storage,
  whitelist: ['lastSyncAt'],
};

const persistedSyncReducer = persistReducer(syncPersistConfig, syncReducer);

export const store = configureStore({
  reducer: {
    tasks: tasksReducer,
    sync: persistedSyncReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['persist/PERSIST', 'persist/REHYDRATE'],
      },
    }),
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;