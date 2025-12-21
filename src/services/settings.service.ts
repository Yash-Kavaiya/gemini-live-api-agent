import { Injectable } from '@angular/core';
import { Settings } from './gemini.service';

const SETTINGS_STORAGE_KEY = 'app_settings';

/**
 * SettingsService - Manages application settings with localStorage persistence
 */
@Injectable({
    providedIn: 'root',
})
export class SettingsService {

    /**
     * Get default settings values
     */
    getDefaultSettings(): Settings {
        return {
            userName: 'Enterprise User',
            userEmail: 'user@company.com',
            theme: 'system',
            language: 'en',
            notificationsEnabled: true,
            soundEnabled: true,
            aiResponseStyle: 'detailed',
            autoCreateTickets: true,
            saveConversationHistory: true,
            updatedAt: new Date(),
        };
    }

    /**
     * Load settings from localStorage
     */
    getSettings(): Settings {
        try {
            const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);
                // Convert updatedAt back to Date object
                parsed.updatedAt = new Date(parsed.updatedAt);
                return { ...this.getDefaultSettings(), ...parsed };
            }
        } catch (error) {
            console.error('Failed to load settings:', error);
        }
        return this.getDefaultSettings();
    }

    /**
     * Save settings to localStorage
     */
    saveSettings(settings: Settings): void {
        try {
            settings.updatedAt = new Date();
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
        } catch (error) {
            console.error('Failed to save settings:', error);
        }
    }

    /**
     * Update specific settings fields
     */
    updateSettings(partial: Partial<Settings>): Settings {
        const current = this.getSettings();
        const updated = { ...current, ...partial, updatedAt: new Date() };
        this.saveSettings(updated);
        return updated;
    }

    /**
     * Reset settings to defaults
     */
    resetSettings(): Settings {
        const defaults = this.getDefaultSettings();
        this.saveSettings(defaults);
        return defaults;
    }

    /**
     * Clear all settings from localStorage
     */
    clearSettings(): void {
        try {
            localStorage.removeItem(SETTINGS_STORAGE_KEY);
        } catch (error) {
            console.error('Failed to clear settings:', error);
        }
    }
}
