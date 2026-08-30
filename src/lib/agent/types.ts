/**
 * Agent message types shared between frontend and backend.
 */

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  qualityReports?: import('../normalization/types').DataQualityReport[];
  toolsUsed?: string[];
  timestamp?: string;
}

export interface AgentResponse {
  content: string;
  qualityReports: import('../normalization/types').DataQualityReport[];
  toolsUsed: string[];
  error?: string;
}
