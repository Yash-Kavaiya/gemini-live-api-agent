import { Injectable, signal } from '@angular/core';
import { Ticket } from './gemini.service';

/**
 * Extended ticket interface that includes solution and conversation context
 */
export interface StoredTicket extends Ticket {
    solution: string;
    conversationHistory: ConversationEntry[];
    attachmentThumbnails?: string[];
    tags?: string[];
}

export interface ConversationEntry {
    role: 'user' | 'ai';
    text: string;
    timestamp: Date;
}

export interface TicketSearchResult extends StoredTicket {
    relevanceScore: number;
    matchedFields: string[];
}

const STORAGE_KEY = 'it-support-tickets';

/**
 * TicketStorageService - Local Storage Persistence for IT Support Tickets
 * Provides CRUD operations, search, and statistics functionality
 */
@Injectable({
    providedIn: 'root',
})
export class TicketStorageService {
    // Reactive signal for ticket list
    private readonly _tickets = signal<StoredTicket[]>([]);
    readonly tickets = this._tickets.asReadonly();

    constructor() {
        this.loadFromStorage();
    }

    /**
     * Load tickets from localStorage on service initialization
     */
    private loadFromStorage(): void {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const data = JSON.parse(stored);
                const ticketsArray = data.tickets || data || [];
                const tickets = ticketsArray.map((t: any) => ({
                    ...t,
                    solution: t.solution || '',
                    conversationHistory: (t.conversationHistory || []).map((c: any) => ({
                        ...c,
                        timestamp: new Date(c.timestamp),
                    })),
                    createdAt: new Date(t.createdAt),
                    updatedAt: new Date(t.updatedAt),
                }));
                this._tickets.set(tickets);
            }
        } catch (error) {
            console.error('Failed to load tickets from storage:', error);
            this._tickets.set([]);
        }
    }

    /**
     * Persist tickets to localStorage
     */
    private saveToStorage(): void {
        try {
            const data = { tickets: this._tickets() };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch (error) {
            console.error('Failed to save tickets to storage:', error);
        }
    }

    /**
     * Save a new ticket with solution and conversation context
     */
    saveTicket(
        ticket: Ticket,
        solution: string,
        conversationHistory: ConversationEntry[] = [],
        attachmentThumbnails?: string[]
    ): StoredTicket {
        const storedTicket: StoredTicket = {
            ...ticket,
            solution,
            conversationHistory,
            attachmentThumbnails,
            tags: this.extractTags(ticket, solution),
        };

        const existing = this._tickets().findIndex(t => t.id === ticket.id);
        if (existing >= 0) {
            this._tickets.update(tickets => {
                const updated = [...tickets];
                updated[existing] = storedTicket;
                return updated;
            });
        } else {
            this._tickets.update(tickets => [storedTicket, ...tickets]);
        }

        this.saveToStorage();
        return storedTicket;
    }

    /**
     * Get all stored tickets
     */
    getAllTickets(): StoredTicket[] {
        return this._tickets();
    }

    /**
     * Get tickets filtered by status
     */
    getTicketsByStatus(status: Ticket['status']): StoredTicket[] {
        return this._tickets().filter(t => t.status === status);
    }

    /**
     * Get tickets filtered by category
     */
    getTicketsByCategory(category: Ticket['category']): StoredTicket[] {
        return this._tickets().filter(t => t.category === category);
    }

    /**
     * Get a specific ticket by ID
     */
    getTicketById(id: string): StoredTicket | undefined {
        return this._tickets().find(t => t.id === id);
    }

    /**
     * Delete a ticket by ID
     */
    deleteTicket(id: string): boolean {
        const initialLength = this._tickets().length;
        this._tickets.update(tickets => tickets.filter(t => t.id !== id));

        if (this._tickets().length < initialLength) {
            this.saveToStorage();
            return true;
        }
        return false;
    }

    /**
     * Update ticket status
     */
    updateTicketStatus(id: string, status: Ticket['status']): StoredTicket | undefined {
        const ticket = this.getTicketById(id);
        if (ticket) {
            const updated = { ...ticket, status, updatedAt: new Date() };
            this._tickets.update(tickets =>
                tickets.map(t => t.id === id ? updated : t)
            );
            this.saveToStorage();
            return updated;
        }
        return undefined;
    }

    /**
     * Search tickets by query string
     */
    searchTickets(query: string): TicketSearchResult[] {
        if (!query.trim()) {
            return this._tickets().map(ticket => ({
                ...ticket,
                relevanceScore: 1,
                matchedFields: [],
            }));
        }

        const lowerQuery = query.toLowerCase();
        const results: TicketSearchResult[] = [];

        for (const ticket of this._tickets()) {
            const matchedFields: string[] = [];
            let score = 0;

            if (ticket.title.toLowerCase().includes(lowerQuery)) {
                matchedFields.push('title');
                score += 3;
            }
            if (ticket.description.toLowerCase().includes(lowerQuery)) {
                matchedFields.push('description');
                score += 2;
            }
            if (ticket.solution.toLowerCase().includes(lowerQuery)) {
                matchedFields.push('solution');
                score += 2;
            }
            if (ticket.category.toLowerCase().includes(lowerQuery)) {
                matchedFields.push('category');
                score += 1;
            }
            if (ticket.tags?.some(tag => tag.toLowerCase().includes(lowerQuery))) {
                matchedFields.push('tags');
                score += 1;
            }

            if (score > 0) {
                results.push({ ...ticket, relevanceScore: score, matchedFields });
            }
        }

        return results.sort((a, b) => b.relevanceScore - a.relevanceScore);
    }

    /**
     * Get all resolved tickets for Knowledge Base
     */
    getResolvedTickets(): StoredTicket[] {
        return this._tickets().filter(t => t.status === 'Resolved');
    }

    /**
     * Get ticket statistics
     */
    getStatistics(): {
        total: number;
        resolved: number;
        inProgress: number;
        open: number;
        byCategory: Record<string, number>;
        byPriority: Record<string, number>;
    } {
        const tickets = this._tickets();
        const byCategory: Record<string, number> = {};
        const byPriority: Record<string, number> = {};

        for (const ticket of tickets) {
            byCategory[ticket.category] = (byCategory[ticket.category] || 0) + 1;
            byPriority[ticket.priority] = (byPriority[ticket.priority] || 0) + 1;
        }

        return {
            total: tickets.length,
            resolved: tickets.filter(t => t.status === 'Resolved').length,
            inProgress: tickets.filter(t => t.status === 'In Progress').length,
            open: tickets.filter(t => t.status === 'Open').length,
            byCategory,
            byPriority,
        };
    }

    /**
     * Export ticket to JSON string
     */
    exportTicket(id: string): string | null {
        const ticket = this.getTicketById(id);
        return ticket ? JSON.stringify(ticket, null, 2) : null;
    }

    /**
     * Export all tickets to JSON
     */
    exportAllTickets(): string {
        return JSON.stringify({ tickets: this._tickets() }, null, 2);
    }

    /**
     * Download ticket as file
     */
    downloadTicket(id: string): void {
        const data = this.exportTicket(id);
        if (data) {
            const blob = new Blob([data], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `ticket-${id}.json`;
            a.click();
            URL.revokeObjectURL(url);
        }
    }

    /**
     * Clear all tickets
     */
    clearAll(): void {
        this._tickets.set([]);
        localStorage.removeItem(STORAGE_KEY);
    }

    /**
     * Extract relevant tags from ticket content
     */
    private extractTags(ticket: Ticket, solution: string): string[] {
        const tags: string[] = [ticket.category.toLowerCase()];
        const content = `${ticket.title} ${ticket.description} ${solution}`.toLowerCase();

        const keywords = [
            'vpn', 'network', 'wifi', 'internet', 'password', 'login', 'email',
            'printer', 'software', 'install', 'update', 'error', 'crash', 'slow',
            'access', 'permission', 'security', 'virus', 'malware', 'backup',
            'server', 'database', 'cloud', 'microsoft', 'windows', 'mac', 'linux',
            'browser', 'chrome', 'firefox', 'outlook', 'teams', 'zoom', 'slack'
        ];

        for (const keyword of keywords) {
            if (content.includes(keyword) && !tags.includes(keyword)) {
                tags.push(keyword);
            }
        }

        return tags.slice(0, 10);
    }
}
