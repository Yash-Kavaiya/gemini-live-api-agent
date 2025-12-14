
import { Injectable } from '@angular/core';
import { GoogleGenAI, Type } from '@google/genai';

export interface Ticket {
  id: string;
  title: string;
  description: string;
  category: 'Hardware' | 'Software' | 'Network' | 'Access' | 'Other';
  priority: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Progress' | 'Resolved';
}

export interface GeminiSolutionResponse {
  solution: string;
  ticket: Ticket;
}

@Injectable({
  providedIn: 'root',
})
export class GeminiService {
  private readonly ai: GoogleGenAI;

  constructor() {
    // IMPORTANT: The API key is injected via environment variables.
    // Do not hardcode the API key in a production application.
    // The `process.env.API_KEY` is a placeholder for the build process
    // to replace with the actual key.
    if (!process.env.API_KEY) {
      throw new Error("API_KEY environment variable not set.");
    }
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  async getSolution(issueText: string, imageBase64: string): Promise<GeminiSolutionResponse> {
    const systemInstruction = `You are TechAssist AI, an expert enterprise IT Support Agent. Your goal is to analyze the user's problem description and the provided image, offer a step-by-step solution, and create a structured IT ticket.

      - Analyze the user's text and the visual context from the image.
      - Provide a clear, concise, and easy-to-follow solution.
      - Determine an appropriate category, priority, and title for the IT ticket based on the issue.
      - If the solution is simple and definitive (like a reboot), set the ticket status to 'Resolved'. Otherwise, set it to 'In Progress'.
      - Respond ONLY with a valid JSON object matching the provided schema. Do not add any extra text or markdown formatting.`;

    const imagePart = {
      inlineData: {
        mimeType: 'image/jpeg',
        data: imageBase64,
      },
    };

    const textPart = {
      text: `User's issue: "${issueText}"`,
    };

    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: { parts: [textPart, imagePart] },
        config: {
          systemInstruction: systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              solution: {
                type: Type.STRING,
                description: "A step-by-step solution for the user to follow.",
              },
              ticket: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING, description: "A generated ticket ID in the format INC-XXXXXX, where X is a digit." },
                  title: { type: Type.STRING, description: "A brief, descriptive title for the ticket." },
                  description: { type: Type.STRING, description: "A detailed description of the user's issue." },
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
            required: ['solution', 'ticket'],
          },
        },
      });

      const jsonString = response.text.trim();
      // The Gemini API with responseSchema ensures the output is valid JSON.
      return JSON.parse(jsonString) as GeminiSolutionResponse;
    } catch (error) {
      console.error('Gemini API call failed:', error);
      // Re-throw a more specific error for the component to handle.
      throw new Error('Failed to get a response from the AI assistant.');
    }
  }
}
