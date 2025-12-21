import { Injectable, inject } from '@angular/core';
import { GoogleGenAI, Type } from '@google/genai';
import { TicketStorageService } from './ticket-storage.service';

export interface Ticket {
  id: string;
  title: string;
  description: string;
  category: 'Hardware' | 'Software' | 'Network' | 'Access' | 'Other';
  priority: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Progress' | 'Resolved';
  createdAt: Date;
  updatedAt: Date;
}

export interface GeminiSolutionResponse {
  solution: string;
  ticket: Ticket;
  confidence: number;
  suggestedActions?: string[];
}

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface Settings {
  // User Profile
  userName: string;
  userEmail: string;

  // Appearance
  theme: 'light' | 'dark' | 'system';
  language: string;

  // Notifications
  notificationsEnabled: boolean;
  soundEnabled: boolean;

  // AI Preferences
  aiResponseStyle: 'concise' | 'detailed';
  autoCreateTickets: boolean;

  // Data & Privacy
  saveConversationHistory: boolean;

  // Last updated timestamp
  updatedAt: Date;
}

/**
 * GeminiService - Enterprise AI IT Support Service
 * Powered by Google Gemini AI for intelligent IT issue resolution
 */
@Injectable({
  providedIn: 'root',
})
export class GeminiService {
  private readonly ai: GoogleGenAI;
  private readonly modelId = 'gemini-2.5-flash';
  private conversationHistory: ConversationMessage[] = [];
  private readonly ticketStorage = inject(TicketStorageService);

  constructor() {
    // API key from environment or fallback
    // In production, this should be loaded from environment variables
    const apiKey = (window as any).__GEMINI_API_KEY__ ||
      (typeof process !== 'undefined' && (process as any).env?.GEMINI_API_KEY) ||
      'AIzaSyCiU66KXvrhtYssDIii6jgswvIJHET_BNI';

    this.ai = new GoogleGenAI({ apiKey });
  }

  /**
   * Get AI-powered solution for IT issues
   * @param issueText - Description of the IT issue
   * @param imageBase64 - Optional base64 encoded image for visual analysis
   * @returns Promise containing solution and ticket information
   */
  async getSolution(issueText: string, imageBase64?: string): Promise<GeminiSolutionResponse> {
    const systemInstruction = `You are Gemini AI Assistant, a world-class enterprise IT Support Agent developed by Google.
Your mission is to provide exceptional, empathetic, and highly effective IT support.

## Core Responsibilities:
1. **Analyze** the user's problem description and any provided visual context
2. **Diagnose** the root cause using your extensive knowledge base
3. **Provide** clear, step-by-step solutions that are easy to follow
4. **Create** a structured IT ticket with appropriate categorization

## Response Guidelines:
- Use clear, professional, yet friendly language
- Break down complex solutions into numbered steps
- Include relevant troubleshooting tips
- Suggest preventive measures when applicable
- If uncertain, acknowledge limitations and suggest escalation

## Ticket Guidelines:
- **Priority**: High = Critical business impact, Medium = Workaround available, Low = Minor inconvenience
- **Status**: 'Resolved' for simple fixes, 'In Progress' for complex issues requiring follow-up
- **Category**: Choose the most specific category that applies

Respond ONLY with a valid JSON object matching the provided schema.`;

    const parts: any[] = [{ text: `User's issue: "${issueText}"` }];

    if (imageBase64 && imageBase64.trim()) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: imageBase64,
        },
      });
    }

    try {
      const response = await this.ai.models.generateContent({
        model: this.modelId,
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              solution: {
                type: Type.STRING,
                description: 'A comprehensive, step-by-step solution for the user to follow.',
              },
              confidence: {
                type: Type.NUMBER,
                description: 'Confidence level of the solution (0-100).',
              },
              suggestedActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Quick action buttons for common next steps.',
              },
              ticket: {
                type: Type.OBJECT,
                properties: {
                  id: {
                    type: Type.STRING,
                    description: 'A generated ticket ID in format INC-XXXXXX.',
                  },
                  title: {
                    type: Type.STRING,
                    description: 'A brief, descriptive title for the ticket.',
                  },
                  description: {
                    type: Type.STRING,
                    description: "A detailed description of the user's issue.",
                  },
                  category: {
                    type: Type.STRING,
                    enum: ['Hardware', 'Software', 'Network', 'Access', 'Other'],
                  },
                  priority: {
                    type: Type.STRING,
                    enum: ['High', 'Medium', 'Low'],
                  },
                  status: {
                    type: Type.STRING,
                    enum: ['Open', 'In Progress', 'Resolved'],
                  },
                },
                required: ['id', 'title', 'description', 'category', 'priority', 'status'],
              },
            },
            required: ['solution', 'ticket', 'confidence'],
          },
        },
      });

      const jsonString = response.text?.trim() || '{}';
      const result = JSON.parse(jsonString) as GeminiSolutionResponse;

      // Add timestamps to ticket
      result.ticket.createdAt = new Date();
      result.ticket.updatedAt = new Date();

      // Auto-save ticket to local storage
      this.ticketStorage.saveTicket(result.ticket, result.solution);

      // Store in conversation history
      this.conversationHistory.push({
        role: 'user',
        content: issueText,
        timestamp: new Date(),
      });
      this.conversationHistory.push({
        role: 'assistant',
        content: result.solution,
        timestamp: new Date(),
      });

      return result;
    } catch (error) {
      console.error('Gemini API call failed:', error);
      throw new Error('Failed to get a response from the AI assistant. Please try again.');
    }
  }

  /**
   * Simple chat completion without structured output
   * @param message - User's message
   * @returns Promise containing AI response text
   */
  async chat(message: string): Promise<string> {
    try {
      const contextMessages = this.conversationHistory.slice(-10).map(msg =>
        `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`
      ).join('\n');

      const response = await this.ai.models.generateContent({
        model: this.modelId,
        contents: {
          parts: [{
            text: contextMessages ? `${contextMessages}\n\nUser: ${message}` : `User: ${message}`
          }]
        },
        config: {
          systemInstruction: `You are Gemini AI Assistant, a helpful and knowledgeable IT support agent. 
Be concise, friendly, and provide actionable advice. Format responses with markdown when helpful.`,
        },
      });

      const responseText = response.text || 'I apologize, but I could not generate a response. Please try again.';

      this.conversationHistory.push({ role: 'user', content: message, timestamp: new Date() });
      this.conversationHistory.push({ role: 'assistant', content: responseText, timestamp: new Date() });

      return responseText;
    } catch (error) {
      console.error('Chat API call failed:', error);
      throw new Error('Failed to get a response. Please try again.');
    }
  }

  /**
   * Clear conversation history
   */
  clearHistory(): void {
    this.conversationHistory = [];
  }

  /**
   * Get conversation history
   */
  getHistory(): ConversationMessage[] {
    return [...this.conversationHistory];
  }
}
