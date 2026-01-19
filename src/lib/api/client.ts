import axios from 'axios';
import { Task } from '@/types/task';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Check online status
export const isOnline = () => {
  return typeof navigator !== 'undefined' && navigator.onLine;
};

// Task API
export const taskApi = {
  getAll: async () => {
    const response = await apiClient.get('/tasks');
    return response.data;
  },

  getOne: async (id: string) => {
    const response = await apiClient.get(`/tasks/${id}`);
    return response.data;
  },

  create: async (data: Partial) => {
    const response = await apiClient.post('/tasks', data);
    return response.data;
  },

  update: async (id: string, data: Partial) => {
    const response = await apiClient.put(`/tasks/${id}`, data);
    return response.data;
  },

  delete: async (id: string) => {
    const response = await apiClient.delete(`/tasks/${id}`);
    return response.data;
  },

  sync: async (syncData: any) => {
    const response = await apiClient.post('/tasks/sync', syncData);
    return response.data;
  },
};