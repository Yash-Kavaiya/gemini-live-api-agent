import { Injectable } from '@angular/core';
import { TicketStorageService, StoredTicket } from './ticket-storage.service';

/**
 * Knowledge Base entry for searchable solutions
 */
export interface KnowledgeEntry {
    ticketId: string;
    title: string;
    category: string;
    problem: string;
    solution: string;
    tags: string[];
    createdAt: Date;
    helpfulCount: number;
}

export interface KnowledgeSearchResult {
    entry: KnowledgeEntry;
    similarityScore: number;
}

/**
 * KnowledgeBaseService - AI-Powered Solution Repository
 * Provides searchable access to previously resolved IT issues
 */
@Injectable({
    providedIn: 'root',
})
export class KnowledgeBaseService {
    constructor(private readonly ticketStorage: TicketStorageService) { }

    /**
     * Get all knowledge base entries from resolved tickets
     */
    getAllEntries(): KnowledgeEntry[] {
        return this.ticketStorage
            .getResolvedTickets()
            .map(ticket => this.ticketToEntry(ticket));
    }

    /**
     * Search knowledge base for similar issues
     */
    search(query: string): KnowledgeSearchResult[] {
        if (!query.trim()) {
            return this.getAllEntries().map(entry => ({
                entry,
                similarityScore: 1,
            }));
        }

        const lowerQuery = query.toLowerCase();
        const queryWords = lowerQuery.split(/\s+/).filter(w => w.length > 2);
        const results: KnowledgeSearchResult[] = [];

        for (const entry of this.getAllEntries()) {
            let score = 0;
            const content = `${entry.title} ${entry.problem} ${entry.solution} ${entry.tags.join(' ')}`.toLowerCase();

            // Exact phrase match (highest score)
            if (content.includes(lowerQuery)) {
                score += 5;
            }

            // Word matches
            for (const word of queryWords) {
                if (entry.title.toLowerCase().includes(word)) score += 3;
                if (entry.problem.toLowerCase().includes(word)) score += 2;
                if (entry.solution.toLowerCase().includes(word)) score += 2;
                if (entry.tags.some(t => t.toLowerCase().includes(word))) score += 1;
            }

            // Category match
            if (entry.category.toLowerCase().includes(lowerQuery)) {
                score += 2;
            }

            if (score > 0) {
                results.push({ entry, similarityScore: score });
            }
        }

        return results.sort((a, b) => b.similarityScore - a.similarityScore);
    }

    /**
     * Get entries by category
     */
    getByCategory(category: string): KnowledgeEntry[] {
        return this.getAllEntries().filter(
            e => e.category.toLowerCase() === category.toLowerCase()
        );
    }

    /**
     * Get all unique categories
     */
    getCategories(): string[] {
        const categories = new Set(this.getAllEntries().map(e => e.category));
        return Array.from(categories).sort();
    }

    /**
     * Get all unique tags
     */
    getAllTags(): { tag: string; count: number }[] {
        const tagCounts: Record<string, number> = {};

        for (const entry of this.getAllEntries()) {
            for (const tag of entry.tags) {
                tagCounts[tag] = (tagCounts[tag] || 0) + 1;
            }
        }

        return Object.entries(tagCounts)
            .map(([tag, count]) => ({ tag, count }))
            .sort((a, b) => b.count - a.count);
    }

    /**
     * Find solutions similar to a new issue (for AI suggestions)
     */
    findSimilarSolutions(issueText: string, limit = 3): KnowledgeEntry[] {
        const results = this.search(issueText);
        return results.slice(0, limit).map(r => r.entry);
    }

    /**
     * Convert a stored ticket to a knowledge entry
     */
    private ticketToEntry(ticket: StoredTicket): KnowledgeEntry {
        return {
            ticketId: ticket.id,
            title: ticket.title,
            category: ticket.category,
            problem: ticket.description,
            solution: ticket.solution,
            tags: ticket.tags || [],
            createdAt: ticket.createdAt,
            helpfulCount: 0, // Future feature
        };
    }
}
