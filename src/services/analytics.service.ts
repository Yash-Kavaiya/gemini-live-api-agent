import { Injectable } from '@angular/core';

/**
 * Analytics Data Types
 */
export interface ActivityItem {
    type: 'session' | 'ticket' | 'ai_response';
    timestamp: Date;
    details: string;
}

export interface AnalyticsData {
    // Session Metrics
    totalSessions: number;
    sessionDurations: number[];
    dailySessions: Record<string, number>;

    // Ticket Metrics
    ticketsByCategory: Record<string, number>;
    ticketsByPriority: Record<string, number>;
    ticketsByStatus: Record<string, number>;
    totalTickets: number;

    // AI Metrics
    totalAIInteractions: number;
    avgConfidence: number;
    confidenceScores: number[];
    responseTimes: number[];

    // Timeline
    recentActivity: ActivityItem[];

    // Export Info
    lastExportDate: string | null;
    dataVersion: string;
    lastUpdated: string;
}

const STORAGE_KEY = 'gemini_analytics_data';
const DATA_VERSION = '1.0.0';

/**
 * AnalyticsService - Enterprise Analytics Storage Service
 * Provides local persistence for analytics data using localStorage
 */
@Injectable({
    providedIn: 'root',
})
export class AnalyticsService {
    private analyticsData: AnalyticsData;
    private sessionStartTime: number | null = null;

    constructor() {
        this.analyticsData = this.loadFromStorage();
    }

    /**
     * Initialize default analytics data structure
     */
    private getDefaultAnalyticsData(): AnalyticsData {
        return {
            totalSessions: 0,
            sessionDurations: [],
            dailySessions: {},
            ticketsByCategory: {
                'Hardware': 0,
                'Software': 0,
                'Network': 0,
                'Access': 0,
                'Other': 0
            },
            ticketsByPriority: {
                'High': 0,
                'Medium': 0,
                'Low': 0
            },
            ticketsByStatus: {
                'Open': 0,
                'In Progress': 0,
                'Resolved': 0
            },
            totalTickets: 0,
            totalAIInteractions: 0,
            avgConfidence: 0,
            confidenceScores: [],
            responseTimes: [],
            recentActivity: [],
            lastExportDate: null,
            dataVersion: DATA_VERSION,
            lastUpdated: new Date().toISOString()
        };
    }

    /**
     * Load analytics data from localStorage
     */
    private loadFromStorage(): AnalyticsData {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const data = JSON.parse(stored) as AnalyticsData;
                // Migrate if version mismatch
                if (data.dataVersion !== DATA_VERSION) {
                    return this.migrateData(data);
                }
                return data;
            }
        } catch (error) {
            console.error('Failed to load analytics from storage:', error);
        }
        return this.getDefaultAnalyticsData();
    }

    /**
     * Save analytics data to localStorage
     */
    private saveToStorage(): void {
        try {
            this.analyticsData.lastUpdated = new Date().toISOString();
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.analyticsData));
        } catch (error) {
            console.error('Failed to save analytics to storage:', error);
        }
    }

    /**
     * Migrate data from older versions
     */
    private migrateData(oldData: Partial<AnalyticsData>): AnalyticsData {
        const newData = this.getDefaultAnalyticsData();
        // Merge existing data with new structure
        return {
            ...newData,
            ...oldData,
            dataVersion: DATA_VERSION
        };
    }

    /**
     * Track a new session start
     */
    trackSessionStart(): void {
        this.sessionStartTime = Date.now();
        this.analyticsData.totalSessions++;

        // Track daily sessions
        const today = new Date().toISOString().split('T')[0];
        this.analyticsData.dailySessions[today] =
            (this.analyticsData.dailySessions[today] || 0) + 1;

        this.addActivity('session', 'New support session started');
        this.saveToStorage();
    }

    /**
     * Track session end and calculate duration
     */
    trackSessionEnd(): void {
        if (this.sessionStartTime) {
            const duration = Math.round((Date.now() - this.sessionStartTime) / 1000);
            this.analyticsData.sessionDurations.push(duration);
            // Keep only last 100 durations for memory efficiency
            if (this.analyticsData.sessionDurations.length > 100) {
                this.analyticsData.sessionDurations.shift();
            }
            this.sessionStartTime = null;
            this.saveToStorage();
        }
    }

    /**
     * Track ticket creation or update
     */
    trackTicket(category: string, priority: string, status: string, title: string): void {
        this.analyticsData.totalTickets++;

        if (category in this.analyticsData.ticketsByCategory) {
            this.analyticsData.ticketsByCategory[category]++;
        }

        if (priority in this.analyticsData.ticketsByPriority) {
            this.analyticsData.ticketsByPriority[priority]++;
        }

        if (status in this.analyticsData.ticketsByStatus) {
            this.analyticsData.ticketsByStatus[status]++;
        }

        this.addActivity('ticket', `Ticket created: ${title}`);
        this.saveToStorage();
    }

    /**
     * Track AI interaction with response metrics
     */
    trackAIInteraction(confidence: number, responseTimeMs: number, summary: string): void {
        this.analyticsData.totalAIInteractions++;

        // Update confidence tracking
        this.analyticsData.confidenceScores.push(confidence);
        if (this.analyticsData.confidenceScores.length > 100) {
            this.analyticsData.confidenceScores.shift();
        }

        // Calculate running average
        const sum = this.analyticsData.confidenceScores.reduce((a, b) => a + b, 0);
        this.analyticsData.avgConfidence = Math.round(sum / this.analyticsData.confidenceScores.length);

        // Track response times
        this.analyticsData.responseTimes.push(responseTimeMs);
        if (this.analyticsData.responseTimes.length > 100) {
            this.analyticsData.responseTimes.shift();
        }

        this.addActivity('ai_response', summary);
        this.saveToStorage();
    }

    /**
     * Add activity to recent activity timeline
     */
    private addActivity(type: 'session' | 'ticket' | 'ai_response', details: string): void {
        this.analyticsData.recentActivity.unshift({
            type,
            timestamp: new Date(),
            details
        });
        // Keep only last 50 activities
        if (this.analyticsData.recentActivity.length > 50) {
            this.analyticsData.recentActivity.pop();
        }
    }

    /**
     * Get all analytics data
     */
    getAnalyticsData(): AnalyticsData {
        return { ...this.analyticsData };
    }

    /**
     * Get average session duration in seconds
     */
    getAverageSessionDuration(): number {
        const durations = this.analyticsData.sessionDurations;
        if (durations.length === 0) return 0;
        return Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
    }

    /**
     * Get average response time in milliseconds
     */
    getAverageResponseTime(): number {
        const times = this.analyticsData.responseTimes;
        if (times.length === 0) return 0;
        return Math.round(times.reduce((a, b) => a + b, 0) / times.length);
    }

    /**
     * Export analytics data as JSON file
     */
    exportAnalytics(): void {
        this.analyticsData.lastExportDate = new Date().toISOString();
        this.saveToStorage();

        const dataStr = JSON.stringify(this.analyticsData, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = url;
        link.download = `gemini-analytics-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    /**
     * Clear all analytics data
     */
    clearAnalytics(): void {
        this.analyticsData = this.getDefaultAnalyticsData();
        this.saveToStorage();
    }

    /**
     * Get sessions for the last N days
     */
    getSessionsLastDays(days: number): { date: string; count: number }[] {
        const result: { date: string; count: number }[] = [];
        const today = new Date();

        for (let i = days - 1; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];
            result.push({
                date: dateStr,
                count: this.analyticsData.dailySessions[dateStr] || 0
            });
        }

        return result;
    }
}
