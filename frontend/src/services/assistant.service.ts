import api from './api';
import type { ApiResponse } from '../types';

export interface AssistantAnswer {
  topic: string;
  answer: string;
  facts: string[];
}

export const assistantService = {
  async ask(question: string): Promise<AssistantAnswer> {
    const response = await api.post<ApiResponse<AssistantAnswer>>('/reports/assistant/ask', { question });
    return response.data.data;
  },
};
