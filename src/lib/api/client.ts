import axios from 'axios';
import { Task } from '../../types/task';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add response interceptor for better error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Create more descriptive error messages
    if (error.response) {
      const status = error.response.status;
      const message = error.response.data?.message || error.message;
      
      switch (status) {
        case 404:
          error.message = `Resource not found: ${message}`;
          break;
        case 409:
          error.message = `Conflict: ${message}`;
          break;
        case 500:
          error.message = `Server error: ${message}`;
          break;
        default:
          error.message = `Request failed (${status}): ${message}`;
      }
    } else if (error.request) {
      error.message = 'Network error - please check your connection';
    }
    
    console.error('API Error:', error.message);
    return Promise.reject(error);
  }
);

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

  create: async (data: Partial<Task>) => {
    const response = await apiClient.post('/tasks', data);
    return response.data;
  },

  update: async (id: string, data: Partial<Task>) => {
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