import {
  Component,
  ChangeDetectionStrategy,
  signal,
  ViewChild,
  ElementRef,
  OnDestroy,
  computed,
  AfterViewChecked,
  ChangeDetectorRef,
  NgZone,
  OnInit,
  Pipe,
  PipeTransform
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { GeminiService, Ticket, GeminiSolutionResponse, Settings } from './services/gemini.service';
import { AnalyticsService, AnalyticsData, ActivityItem } from './services/analytics.service';
import { TicketStorageService, StoredTicket } from './services/ticket-storage.service';
import { KnowledgeBaseService, KnowledgeEntry } from './services/knowledge-base.service';
import { SettingsService } from './services/settings.service';
import { marked } from 'marked';

// Configure marked for safe rendering
marked.setOptions({
  breaks: true,
  gfm: true
});

// Markdown Pipe
@Pipe({
  name: 'markdown',
  standalone: true
})
export class MarkdownPipe implements PipeTransform {
  constructor(private sanitizer: DomSanitizer) {}
  
  transform(value: string): SafeHtml {
    if (!value) return '';
    const html = marked.parse(value) as string;
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }
}

type SessionState = 'idle' | 'active' | 'loading' | 'error' | 'resolved';
type InputMode = 'text' | 'voice' | 'screen' | 'camera' | 'video';
type ThemeMode = 'light' | 'dark' | 'system';

interface Message {
  author: 'user' | 'ai';
  text: string;
  timestamp: Date;
  attachments?: { type: string; data: string; name?: string }[];
  confidence?: number;
  suggestedActions?: string[];
}

interface RecentSession {
  id: string;
  title: string;
  timestamp: Date;
  status: 'resolved' | 'pending' | 'active';
}

@Component({
  selector: 'app-root',
  template: `
<div class="h-screen flex" [class.dark]="isDarkMode()">
  <div class="h-full w-full flex bg-google-gray-50 dark:bg-google-gray-900 text-google-gray-900 dark:text-google-gray-100 font-google-sans">
    <!-- Sidebar -->
    <aside class="w-72 bg-white dark:bg-google-gray-800 border-r border-google-gray-200 dark:border-google-gray-700 flex flex-col shadow-google transition-all duration-300"
           [class.w-0]="!sidebarOpen()" [class.overflow-hidden]="!sidebarOpen()">
      
      <!-- Logo Header -->
      <div class="p-4 border-b border-google-gray-200 dark:border-google-gray-700">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-google gemini-gradient flex items-center justify-center shadow-google">
            <span class="material-symbols-outlined text-white text-xl">smart_toy</span>
          </div>
          <div>
            <h1 class="text-lg font-medium text-google-gray-900 dark:text-white flex items-center gap-1">
              Gemini
              <span class="text-xs px-1.5 py-0.5 rounded-full bg-google-blue-100 dark:bg-google-blue-900/30 text-google-blue-600 dark:text-google-blue-300 font-medium">AI</span>
            </h1>
            <p class="text-xs text-google-gray-500 dark:text-google-gray-400">Enterprise IT Support</p>
          </div>
        </div>
      </div>

      <!-- New Chat Button -->
      <div class="p-3">
        <button (click)="newSession()" 
          class="w-full flex items-center gap-3 px-4 py-3 rounded-google-full bg-google-blue-50 dark:bg-google-blue-900/20 hover:bg-google-blue-100 dark:hover:bg-google-blue-900/40 text-google-blue-600 dark:text-google-blue-300 border border-google-blue-200 dark:border-google-blue-800 transition-all duration-200 ripple">
          <span class="material-symbols-outlined">add</span>
          <span class="font-medium">New conversation</span>
        </button>
      </div>

      <!-- Navigation -->
      <nav class="flex-1 px-3 space-y-1 overflow-y-auto">
        <div class="text-xs font-medium text-google-gray-500 dark:text-google-gray-400 uppercase tracking-wider px-3 py-2">Menu</div>
        @for (item of menuItems; track item.id) {
          <button (click)="activeMenu.set(item.id)" 
            class="w-full flex items-center gap-3 px-4 py-2.5 rounded-google-full transition-all duration-200 ripple"
            [class]="activeMenu() === item.id 
              ? 'bg-google-blue-100 dark:bg-google-blue-900/30 text-google-blue-600 dark:text-google-blue-300' 
              : 'hover:bg-google-gray-100 dark:hover:bg-google-gray-700 text-google-gray-700 dark:text-google-gray-300'">
            <span class="material-symbols-outlined" [class.filled]="activeMenu() === item.id">{{ item.icon }}</span>
            <span class="font-medium">{{ item.label }}</span>
            @if (getMenuBadge(item.id)) {
              <span class="ml-auto px-2 py-0.5 text-xs rounded-full bg-google-red-500 text-white font-medium">{{ getMenuBadge(item.id) }}</span>
            }
          </button>
        }

        <div class="text-xs font-medium text-google-gray-500 dark:text-google-gray-400 uppercase tracking-wider px-3 py-2 mt-6">Recent</div>
        @for (session of recentSessions(); track session.id) {
          <button class="w-full flex items-center gap-3 px-4 py-2 rounded-google-full hover:bg-google-gray-100 dark:hover:bg-google-gray-700 text-google-gray-600 dark:text-google-gray-400 text-sm transition-all ripple">
            <span class="material-symbols-outlined text-base">chat</span>
            <span class="truncate flex-1 text-left">{{ session.title }}</span>
            @if (session.status === 'resolved') {
              <span class="w-2 h-2 rounded-full bg-google-green-500"></span>
            } @else if (session.status === 'active') {
              <span class="w-2 h-2 rounded-full bg-google-yellow-500 animate-pulse"></span>
            }
          </button>
        }
      </nav>

      <!-- User Profile & Settings -->
      <div class="p-3 border-t border-google-gray-200 dark:border-google-gray-700">
        <!-- Theme Toggle -->
        <button (click)="toggleTheme()" 
          class="w-full flex items-center gap-3 px-4 py-2.5 rounded-google-full hover:bg-google-gray-100 dark:hover:bg-google-gray-700 transition-all mb-2 ripple">
          <span class="material-symbols-outlined">{{ isDarkMode() ? 'light_mode' : 'dark_mode' }}</span>
          <span class="text-sm text-google-gray-600 dark:text-google-gray-300">{{ isDarkMode() ? 'Light mode' : 'Dark mode' }}</span>
        </button>
        
        <!-- User Info -->
        <div class="flex items-center gap-3 px-3 py-2.5 rounded-google-full hover:bg-google-gray-100 dark:hover:bg-google-gray-700 cursor-pointer transition-all ripple">
          <div class="w-9 h-9 rounded-full gemini-gradient flex items-center justify-center text-sm font-bold text-white shadow-google">
            {{ getUserInitials() }}
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium truncate dark:text-white">{{ userName }}</p>
            <p class="text-xs text-google-gray-500 dark:text-google-gray-400 truncate">{{ userEmail }}</p>
          </div>
          <span class="material-symbols-outlined text-google-gray-400">more_vert</span>
        </div>
      </div>
    </aside>

    <!-- Main Content -->
    <main class="flex-1 flex flex-col min-w-0">
      <!-- Header -->
      <header class="h-16 border-b border-google-gray-200 dark:border-google-gray-700 flex items-center justify-between px-4 md:px-6 bg-white/80 dark:bg-google-gray-800/80 backdrop-blur-xl">
        <div class="flex items-center gap-3">
          <button (click)="sidebarOpen.set(!sidebarOpen())" 
            class="p-2 hover:bg-google-gray-100 dark:hover:bg-google-gray-700 rounded-full transition-all ripple">
            <span class="material-symbols-outlined">menu</span>
          </button>
          <div class="flex items-center gap-2">
            <span class="text-lg font-medium dark:text-white">Gemini AI Assistant</span>
            @if (isSessionActive()) {
              <span class="flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-google-green-100 dark:bg-google-green-900/30 text-google-green-700 dark:text-google-green-400 border border-google-green-200 dark:border-google-green-800">
                <span class="w-1.5 h-1.5 rounded-full bg-google-green-500 animate-pulse"></span>
                Live
              </span>
            }
          </div>
        </div>
        
        <div class="flex items-center gap-2">
          <!-- Microphone Status Indicator -->
          @if (micPermissionStatus() !== 'granted') {
            <button (click)="requestMicPermission()" 
              class="flex items-center gap-1 px-3 py-1.5 text-xs rounded-full bg-google-yellow-100 dark:bg-google-yellow-900/30 text-google-yellow-700 dark:text-google-yellow-400 border border-google-yellow-200 dark:border-google-yellow-800 hover:bg-google-yellow-200 transition-all">
              <span class="material-symbols-outlined text-sm">mic_off</span>
              Enable Mic
            </button>
          }
          <button class="p-2 hover:bg-google-gray-100 dark:hover:bg-google-gray-700 rounded-full transition-all relative ripple">
            <span class="material-symbols-outlined">notifications</span>
            <span class="absolute top-1.5 right-1.5 w-2 h-2 bg-google-red-500 rounded-full"></span>
          </button>
          <button class="p-2 hover:bg-google-gray-100 dark:hover:bg-google-gray-700 rounded-full transition-all ripple">
            <span class="material-symbols-outlined">help</span>
          </button>
          <button class="p-2 hover:bg-google-gray-100 dark:hover:bg-google-gray-700 rounded-full transition-all ripple">
            <span class="material-symbols-outlined">apps</span>
          </button>
        </div>
      </header>

      <!-- Analytics Dashboard -->
      @if (activeMenu() === 'analytics') {
        <div class="flex-1 overflow-y-auto p-4 md:p-6">
          <div class="max-w-6xl mx-auto">
            <!-- Analytics Header -->
            <div class="flex items-center justify-between mb-6">
              <div>
                <h2 class="text-2xl font-medium text-google-gray-900 dark:text-white flex items-center gap-2">
                  <span class="material-symbols-outlined text-google-blue-500">insights</span>
                  Analytics Dashboard
                </h2>
                <p class="text-sm text-google-gray-500 dark:text-google-gray-400 mt-1">Track your IT support metrics and AI usage</p>
              </div>
              <div class="flex gap-2">
                <button (click)="exportAnalytics()" 
                  class="flex items-center gap-2 px-4 py-2 bg-google-blue-500 hover:bg-google-blue-600 text-white rounded-google-full text-sm font-medium transition-all shadow-google ripple">
                  <span class="material-symbols-outlined text-lg">download</span>
                  Export Data
                </button>
                <button (click)="clearAnalytics()" 
                  class="flex items-center gap-2 px-4 py-2 bg-google-gray-100 dark:bg-google-gray-700 hover:bg-google-gray-200 dark:hover:bg-google-gray-600 text-google-gray-700 dark:text-google-gray-300 rounded-google-full text-sm font-medium transition-all ripple">
                  <span class="material-symbols-outlined text-lg">delete</span>
                  Clear
                </button>
              </div>
            </div>

            <!-- Stats Grid -->
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <!-- Total Sessions -->
              <div class="p-4 bg-white dark:bg-google-gray-800 rounded-google-lg border border-google-gray-200 dark:border-google-gray-700 shadow-google">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-google bg-google-blue-100 dark:bg-google-blue-900/30 flex items-center justify-center">
                    <span class="material-symbols-outlined text-google-blue-600 dark:text-google-blue-400">chat</span>
                  </div>
                  <div>
                    <p class="text-xs text-google-gray-500 dark:text-google-gray-400">Total Sessions</p>
                    <p class="text-2xl font-medium text-google-gray-900 dark:text-white">{{ analyticsData()?.totalSessions || 0 }}</p>
                  </div>
                </div>
              </div>

              <!-- Total Tickets -->
              <div class="p-4 bg-white dark:bg-google-gray-800 rounded-google-lg border border-google-gray-200 dark:border-google-gray-700 shadow-google">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-google bg-google-green-100 dark:bg-google-green-900/30 flex items-center justify-center">
                    <span class="material-symbols-outlined text-google-green-600 dark:text-google-green-400">confirmation_number</span>
                  </div>
                  <div>
                    <p class="text-xs text-google-gray-500 dark:text-google-gray-400">Total Tickets</p>
                    <p class="text-2xl font-medium text-google-gray-900 dark:text-white">{{ analyticsData()?.totalTickets || 0 }}</p>
                  </div>
                </div>
              </div>

              <!-- AI Interactions -->
              <div class="p-4 bg-white dark:bg-google-gray-800 rounded-google-lg border border-google-gray-200 dark:border-google-gray-700 shadow-google">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-google bg-google-yellow-100 dark:bg-google-yellow-900/30 flex items-center justify-center">
                    <span class="material-symbols-outlined text-google-yellow-600 dark:text-google-yellow-400">auto_awesome</span>
                  </div>
                  <div>
                    <p class="text-xs text-google-gray-500 dark:text-google-gray-400">AI Interactions</p>
                    <p class="text-2xl font-medium text-google-gray-900 dark:text-white">{{ analyticsData()?.totalAIInteractions || 0 }}</p>
                  </div>
                </div>
              </div>

              <!-- Avg Confidence -->
              <div class="p-4 bg-white dark:bg-google-gray-800 rounded-google-lg border border-google-gray-200 dark:border-google-gray-700 shadow-google">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-google bg-google-red-100 dark:bg-google-red-900/30 flex items-center justify-center">
                    <span class="material-symbols-outlined text-google-red-600 dark:text-google-red-400">speed</span>
                  </div>
                  <div>
                    <p class="text-xs text-google-gray-500 dark:text-google-gray-400">Avg Confidence</p>
                    <p class="text-2xl font-medium text-google-gray-900 dark:text-white">{{ analyticsData()?.avgConfidence || 0 }}%</p>
                  </div>
                </div>
              </div>
            </div>

            <!-- Charts Row -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
              <!-- Tickets by Category -->
              <div class="p-4 bg-white dark:bg-google-gray-800 rounded-google-lg border border-google-gray-200 dark:border-google-gray-700 shadow-google">
                <h3 class="text-sm font-medium text-google-gray-900 dark:text-white mb-4 flex items-center gap-2">
                  <span class="material-symbols-outlined text-google-gray-500">category</span>
                  Tickets by Category
                </h3>
                <div class="space-y-3">
                  @for (cat of getCategoryStats(); track cat.name) {
                    <div>
                      <div class="flex justify-between text-xs mb-1">
                        <span class="text-google-gray-600 dark:text-google-gray-300">{{ cat.name }}</span>
                        <span class="text-google-gray-500 dark:text-google-gray-400">{{ cat.count }}</span>
                      </div>
                      <div class="h-2 bg-google-gray-100 dark:bg-google-gray-700 rounded-full overflow-hidden">
                        <div class="h-full bg-google-blue-500 rounded-full transition-all" [style.width.%]="cat.percentage"></div>
                      </div>
                    </div>
                  }
                </div>
              </div>

              <!-- Tickets by Priority -->
              <div class="p-4 bg-white dark:bg-google-gray-800 rounded-google-lg border border-google-gray-200 dark:border-google-gray-700 shadow-google">
                <h3 class="text-sm font-medium text-google-gray-900 dark:text-white mb-4 flex items-center gap-2">
                  <span class="material-symbols-outlined text-google-gray-500">priority_high</span>
                  Tickets by Priority
                </h3>
                <div class="flex items-end gap-4 h-32">
                  @for (pri of getPriorityStats(); track pri.name) {
                    <div class="flex-1 flex flex-col items-center">
                      <div class="w-full rounded-t-google transition-all" 
                        [style.height.%]="pri.percentage || 5"
                        [class]="pri.name === 'High' ? 'bg-google-red-500' : pri.name === 'Medium' ? 'bg-google-yellow-500' : 'bg-google-green-500'"></div>
                      <p class="text-xs text-google-gray-500 dark:text-google-gray-400 mt-2">{{ pri.name }}</p>
                      <p class="text-sm font-medium text-google-gray-900 dark:text-white">{{ pri.count }}</p>
                    </div>
                  }
                </div>
              </div>
            </div>

            <!-- Recent Activity -->
            <div class="p-4 bg-white dark:bg-google-gray-800 rounded-google-lg border border-google-gray-200 dark:border-google-gray-700 shadow-google">
              <h3 class="text-sm font-medium text-google-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <span class="material-symbols-outlined text-google-gray-500">history</span>
                Recent Activity
              </h3>
              @if (analyticsData()?.recentActivity?.length) {
                <div class="space-y-3 max-h-64 overflow-y-auto">
                  @for (activity of analyticsData()?.recentActivity?.slice(0, 10); track $index) {
                    <div class="flex items-start gap-3 p-2 hover:bg-google-gray-50 dark:hover:bg-google-gray-700/50 rounded-google transition-colors">
                      <div class="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                        [class]="activity.type === 'session' ? 'bg-google-blue-100 dark:bg-google-blue-900/30' : 
                                  activity.type === 'ticket' ? 'bg-google-green-100 dark:bg-google-green-900/30' : 
                                  'bg-google-yellow-100 dark:bg-google-yellow-900/30'">
                        <span class="material-symbols-outlined text-sm"
                          [class]="activity.type === 'session' ? 'text-google-blue-600' : 
                                    activity.type === 'ticket' ? 'text-google-green-600' : 
                                    'text-google-yellow-600'">
                          {{ activity.type === 'session' ? 'chat' : activity.type === 'ticket' ? 'confirmation_number' : 'auto_awesome' }}
                        </span>
                      </div>
                      <div class="flex-1 min-w-0">
                        <p class="text-sm text-google-gray-700 dark:text-google-gray-200 truncate">{{ activity.details }}</p>
                        <p class="text-xs text-google-gray-400">{{ formatActivityTime(activity.timestamp) }}</p>
                      </div>
                    </div>
                  }
                </div>
              } @else {
                <p class="text-sm text-google-gray-500 dark:text-google-gray-400 text-center py-8">No activity recorded yet. Start a conversation to see analytics.</p>
              }
            </div>
          </div>
        </div>
      } @else {
      <!-- Chat Area -->
      <div class="flex-1 flex overflow-hidden">
        <!-- Settings Panel -->
        @if (activeMenu() === 'settings') {
          <div class="flex-1 overflow-y-auto p-6 bg-white dark:bg-google-gray-800">
            <div class="max-w-2xl mx-auto">
              <h2 class="text-2xl font-medium mb-6 text-google-gray-900 dark:text-white flex items-center gap-3">
                <span class="material-symbols-outlined text-google-blue-500 text-3xl">settings</span>
                Settings
              </h2>
              
              @if (currentSettings(); as settings) {
                <!-- User Profile Section -->
                <div class="bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg p-5 mb-6">
                  <h3 class="text-lg font-medium mb-4 text-google-gray-800 dark:text-white flex items-center gap-2">
                    <span class="material-symbols-outlined text-google-blue-500">person</span>
                    User Profile
                  </h3>
                  <div class="space-y-4">
                    <div>
                      <label class="block text-sm font-medium text-google-gray-600 dark:text-google-gray-300 mb-1">Name</label>
                      <input type="text" 
                        [value]="settings.userName"
                        (input)="updateSettingsField('userName', $any($event.target).value)"
                        class="w-full px-4 py-2.5 rounded-google bg-white dark:bg-google-gray-600 border border-google-gray-300 dark:border-google-gray-500 focus:ring-2 focus:ring-google-blue-500 focus:border-transparent text-google-gray-900 dark:text-white" />
                    </div>
                    <div>
                      <label class="block text-sm font-medium text-google-gray-600 dark:text-google-gray-300 mb-1">Email</label>
                      <input type="email" 
                        [value]="settings.userEmail"
                        (input)="updateSettingsField('userEmail', $any($event.target).value)"
                        class="w-full px-4 py-2.5 rounded-google bg-white dark:bg-google-gray-600 border border-google-gray-300 dark:border-google-gray-500 focus:ring-2 focus:ring-google-blue-500 focus:border-transparent text-google-gray-900 dark:text-white" />
                    </div>
                  </div>
                </div>

                <!-- Appearance Section -->
                <div class="bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg p-5 mb-6">
                  <h3 class="text-lg font-medium mb-4 text-google-gray-800 dark:text-white flex items-center gap-2">
                    <span class="material-symbols-outlined text-google-blue-500">palette</span>
                    Appearance
                  </h3>
                  <div class="space-y-4">
                    <div>
                      <label class="block text-sm font-medium text-google-gray-600 dark:text-google-gray-300 mb-2">Theme</label>
                      <div class="flex gap-3">
                        @for (themeOption of ['light', 'dark', 'system']; track themeOption) {
                          <button 
                            (click)="updateSettingsField('theme', $any(themeOption))"
                            class="flex-1 px-4 py-2.5 rounded-google-full text-sm font-medium transition-all"
                            [class]="settings.theme === themeOption 
                              ? 'bg-google-blue-500 text-white shadow-google' 
                              : 'bg-white dark:bg-google-gray-600 text-google-gray-700 dark:text-google-gray-200 border border-google-gray-300 dark:border-google-gray-500 hover:bg-google-gray-100 dark:hover:bg-google-gray-500'">
                            {{ themeOption | titlecase }}
                          </button>
                        }
                      </div>
                    </div>
                    <div>
                      <label class="block text-sm font-medium text-google-gray-600 dark:text-google-gray-300 mb-1">Language</label>
                      <select 
                        [value]="settings.language"
                        (change)="updateSettingsField('language', $any($event.target).value)"
                        class="w-full px-4 py-2.5 rounded-google bg-white dark:bg-google-gray-600 border border-google-gray-300 dark:border-google-gray-500 focus:ring-2 focus:ring-google-blue-500 text-google-gray-900 dark:text-white">
                        <option value="en">English</option>
                        <option value="es">Spanish</option>
                        <option value="fr">French</option>
                        <option value="de">German</option>
                        <option value="ja">Japanese</option>
                      </select>
                    </div>
                  </div>
                </div>

                <!-- Notifications Section -->
                <div class="bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg p-5 mb-6">
                  <h3 class="text-lg font-medium mb-4 text-google-gray-800 dark:text-white flex items-center gap-2">
                    <span class="material-symbols-outlined text-google-blue-500">notifications</span>
                    Notifications
                  </h3>
                  <div class="space-y-4">
                    <div class="flex items-center justify-between">
                      <div>
                        <p class="text-sm font-medium text-google-gray-700 dark:text-google-gray-200">Enable Notifications</p>
                        <p class="text-xs text-google-gray-500 dark:text-google-gray-400">Receive alerts about ticket updates</p>
                      </div>
                      <button 
                        (click)="updateSettingsField('notificationsEnabled', !settings.notificationsEnabled)"
                        class="relative w-12 h-6 rounded-full transition-colors"
                        [class]="settings.notificationsEnabled ? 'bg-google-blue-500' : 'bg-google-gray-300 dark:bg-google-gray-500'">
                        <span class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform"
                          [class.translate-x-6]="settings.notificationsEnabled"></span>
                      </button>
                    </div>
                    <div class="flex items-center justify-between">
                      <div>
                        <p class="text-sm font-medium text-google-gray-700 dark:text-google-gray-200">Sound Effects</p>
                        <p class="text-xs text-google-gray-500 dark:text-google-gray-400">Play sounds for notifications</p>
                      </div>
                      <button 
                        (click)="updateSettingsField('soundEnabled', !settings.soundEnabled)"
                        class="relative w-12 h-6 rounded-full transition-colors"
                        [class]="settings.soundEnabled ? 'bg-google-blue-500' : 'bg-google-gray-300 dark:bg-google-gray-500'">
                        <span class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform"
                          [class.translate-x-6]="settings.soundEnabled"></span>
                      </button>
                    </div>
                  </div>
                </div>

                <!-- AI Preferences Section -->
                <div class="bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg p-5 mb-6">
                  <h3 class="text-lg font-medium mb-4 text-google-gray-800 dark:text-white flex items-center gap-2">
                    <span class="material-symbols-outlined text-google-blue-500">smart_toy</span>
                    AI Preferences
                  </h3>
                  <div class="space-y-4">
                    <div>
                      <label class="block text-sm font-medium text-google-gray-600 dark:text-google-gray-300 mb-2">Response Style</label>
                      <div class="flex gap-3">
                        @for (style of ['concise', 'detailed']; track style) {
                          <button 
                            (click)="updateSettingsField('aiResponseStyle', $any(style))"
                            class="flex-1 px-4 py-2.5 rounded-google-full text-sm font-medium transition-all"
                            [class]="settings.aiResponseStyle === style 
                              ? 'bg-google-blue-500 text-white shadow-google' 
                              : 'bg-white dark:bg-google-gray-600 text-google-gray-700 dark:text-google-gray-200 border border-google-gray-300 dark:border-google-gray-500 hover:bg-google-gray-100 dark:hover:bg-google-gray-500'">
                            {{ style | titlecase }}
                          </button>
                        }
                      </div>
                    </div>
                    <div class="flex items-center justify-between">
                      <div>
                        <p class="text-sm font-medium text-google-gray-700 dark:text-google-gray-200">Auto-create Tickets</p>
                        <p class="text-xs text-google-gray-500 dark:text-google-gray-400">Automatically generate tickets for issues</p>
                      </div>
                      <button 
                        (click)="updateSettingsField('autoCreateTickets', !settings.autoCreateTickets)"
                        class="relative w-12 h-6 rounded-full transition-colors"
                        [class]="settings.autoCreateTickets ? 'bg-google-blue-500' : 'bg-google-gray-300 dark:bg-google-gray-500'">
                        <span class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform"
                          [class.translate-x-6]="settings.autoCreateTickets"></span>
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Data & Privacy Section -->
                <div class="bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg p-5 mb-6">
                  <h3 class="text-lg font-medium mb-4 text-google-gray-800 dark:text-white flex items-center gap-2">
                    <span class="material-symbols-outlined text-google-blue-500">security</span>
                    Data & Privacy
                  </h3>
                  <div class="space-y-4">
                    <div class="flex items-center justify-between">
                      <div>
                        <p class="text-sm font-medium text-google-gray-700 dark:text-google-gray-200">Save Conversation History</p>
                        <p class="text-xs text-google-gray-500 dark:text-google-gray-400">Store your chat history locally</p>
                      </div>
                      <button 
                        (click)="updateSettingsField('saveConversationHistory', !settings.saveConversationHistory)"
                        class="relative w-12 h-6 rounded-full transition-colors"
                        [class]="settings.saveConversationHistory ? 'bg-google-blue-500' : 'bg-google-gray-300 dark:bg-google-gray-500'">
                        <span class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform"
                          [class.translate-x-6]="settings.saveConversationHistory"></span>
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Action Buttons -->
                <div class="flex gap-3 pt-2">
                  <button (click)="saveSettings()"
                    class="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-google-blue-500 hover:bg-google-blue-600 text-white rounded-google-full font-medium transition-all shadow-google ripple">
                    <span class="material-symbols-outlined">save</span>
                    Save Settings
                  </button>
                  <button (click)="resetSettings()"
                    class="px-6 py-3 bg-google-gray-100 dark:bg-google-gray-600 hover:bg-google-gray-200 dark:hover:bg-google-gray-500 text-google-gray-700 dark:text-google-gray-200 rounded-google-full font-medium transition-all ripple">
                    Reset to Defaults
                  </button>
                </div>

                <!-- Last Updated -->
                <p class="text-xs text-google-gray-400 text-center mt-4">
                  Last updated: {{ settings.updatedAt | date:'medium' }}
                </p>
              }
            </div>
          </div>
        } @else if (activeMenu() === 'tickets') {
          <!-- My Tickets View -->
          <div class="flex-1 overflow-y-auto p-4 md:p-6">
            <div class="max-w-5xl mx-auto">
              <div class="flex items-center justify-between mb-6">
                <div>
                  <h2 class="text-2xl font-medium text-google-gray-900 dark:text-white flex items-center gap-2">
                    <span class="material-symbols-outlined text-google-blue-500">confirmation_number</span>
                    My Tickets
                  </h2>
                  <p class="text-sm text-google-gray-500 dark:text-google-gray-400 mt-1">Manage and track your IT support requests</p>
                </div>
                <div class="flex gap-2">
                   <div class="relative">
                    <span class="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-google-gray-400 text-sm">search</span>
                    <input type="text" [ngModel]="searchQuery()" (ngModelChange)="searchQuery.set($event)" 
                      placeholder="Search tickets..." 
                      class="pl-9 pr-4 py-2 bg-white dark:bg-google-gray-700 border border-google-gray-200 dark:border-google-gray-600 rounded-google-full text-sm focus:outline-none focus:ring-2 focus:ring-google-blue-500 transition-all w-64">
                   </div>
                </div>
              </div>

              <div class="space-y-3">
                @for (ticket of filteredTickets(); track ticket.id) {
                  <div class="bg-white dark:bg-google-gray-800 p-4 rounded-google-lg border border-google-gray-200 dark:border-google-gray-700 shadow-sm hover:shadow-google transition-all cursor-pointer group"
                    (click)="viewTicket(ticket)">
                    <div class="flex items-start justify-between gap-4">
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2 mb-1">
                          <span class="font-mono text-xs text-google-gray-500 bg-google-gray-100 dark:bg-google-gray-700 px-1.5 py-0.5 rounded">{{ ticket.id }}</span>
                          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
                            [class]="getStatusClasses(ticket.status)">
                            <span class="w-1.5 h-1.5 rounded-full" [class]="getStatusDotClass(ticket.status)"></span>
                            {{ ticket.status }}
                          </span>
                          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
                            [class]="getPriorityClasses(ticket.priority)">
                            {{ ticket.priority }}
                          </span>
                        </div>
                        <h3 class="font-medium text-google-gray-900 dark:text-white truncate mb-1">{{ ticket.title }}</h3>
                        <p class="text-sm text-google-gray-500 dark:text-google-gray-400 line-clamp-2">{{ ticket.description }}</p>
                        
                        <div class="flex items-center gap-4 mt-3 text-xs text-google-gray-500">
                          <span class="flex items-center gap-1">
                            <span class="material-symbols-outlined text-sm">schedule</span>
                            {{ ticket.createdAt | date:'MMM d, h:mm a' }}
                          </span>
                          <span class="flex items-center gap-1">
                            <span class="material-symbols-outlined text-sm">folder</span>
                            {{ ticket.category }}
                          </span>
                        </div>
                      </div>
                      
                      <div class="flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                         <button (click)="deleteTicket($event, ticket.id)" 
                           class="p-2 hover:bg-google-red-50 dark:hover:bg-google-red-900/20 text-google-gray-400 hover:text-google-red-600 rounded-full transition-colors"
                           title="Delete Ticket">
                           <span class="material-symbols-outlined">delete</span>
                         </button>
                         <button (click)="viewTicket(ticket); $event.stopPropagation()" 
                           class="p-2 hover:bg-google-blue-50 dark:hover:bg-google-blue-900/20 text-google-gray-400 hover:text-google-blue-600 rounded-full transition-colors"
                           title="View Details">
                           <span class="material-symbols-outlined">visibility</span>
                         </button>
                      </div>
                    </div>
                  </div>
                } @empty {
                  <div class="text-center py-12">
                    <div class="w-16 h-16 bg-google-gray-100 dark:bg-google-gray-700 rounded-full flex items-center justify-center mx-auto mb-4">
                      <span class="material-symbols-outlined text-2xl text-google-gray-400">inventory_2</span>
                    </div>
                    <h3 class="text-lg font-medium text-google-gray-900 dark:text-white mb-1">No tickets found</h3>
                    <p class="text-google-gray-500 dark:text-google-gray-400 text-sm">Create a new ticket by chatting with the assistant.</p>
                  </div>
                }
              </div>
            </div>
          </div>
        } @else if (activeMenu() === 'knowledge') {
          <!-- Knowledge Base View -->
          <div class="flex-1 overflow-y-auto p-4 md:p-6">
            <div class="max-w-4xl mx-auto">
              <div class="text-center mb-8">
                <h2 class="text-3xl font-medium text-google-gray-900 dark:text-white mb-4">Knowledge Base</h2>
                <div class="relative max-w-2xl mx-auto">
                  <span class="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-google-gray-400">search</span>
                  <input type="text" [ngModel]="searchQuery()" (ngModelChange)="searchQuery.set($event)" 
                    placeholder="Search for solutions..." 
                    class="w-full pl-12 pr-4 py-4 bg-white dark:bg-google-gray-800 border border-google-gray-200 dark:border-google-gray-700 rounded-google-full shadow-google focus:shadow-google-lg focus:outline-none focus:ring-2 focus:ring-google-blue-500 transition-all text-lg">
                </div>
              </div>

              <div class="space-y-4">
                @for (result of knowledgeEntries(); track result.entry.ticketId) {
                  <div class="bg-white dark:bg-google-gray-800 p-6 rounded-google-lg border border-google-gray-200 dark:border-google-gray-700 shadow-sm hover:shadow-google transition-all">
                    <div class="flex items-start gap-4">
                      <div class="w-10 h-10 rounded-full bg-google-green-100 dark:bg-google-green-900/30 flex items-center justify-center flex-shrink-0">
                        <span class="material-symbols-outlined text-google-green-600 dark:text-google-green-400">check_circle</span>
                      </div>
                      <div class="flex-1">
                        <h3 class="text-lg font-medium text-google-gray-900 dark:text-white mb-2">{{ result.entry.title }}</h3>
                        <div class="prose dark:prose-invert max-w-none text-sm text-google-gray-600 dark:text-google-gray-300 mb-4 whitespace-pre-wrap">{{ result.entry.solution }}</div>
                        <div class="flex items-center gap-2">
                          @for (tag of result.entry.tags; track tag) {
                            <span class="px-2 py-1 rounded bg-google-blue-50 dark:bg-google-blue-900/20 text-google-blue-600 dark:text-google-blue-300 text-xs font-medium">#{{ tag }}</span>
                          }
                          <button (click)="copyToClipboard(result.entry.solution)" class="ml-auto text-xs text-google-blue-600 dark:text-google-blue-400 hover:underline flex items-center gap-1">
                            <span class="material-symbols-outlined text-sm">content_copy</span> Copy Solution
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                } @empty {
                  <div class="text-center py-12 text-google-gray-500 dark:text-google-gray-400">
                    <p>No knowledge base entries found matching your search.</p>
                  </div>
                }
              </div>
            </div>
          </div>

        } @else {
        <!-- Messages Column -->
        <div class="flex-1 flex flex-col">
          <div #chatContainer class="flex-1 overflow-y-auto p-4 md:p-6">
            @if (messages().length === 0) {
              <!-- Welcome Screen -->
              <div class="h-full flex flex-col items-center justify-center text-center px-4">
                <div class="w-20 h-20 rounded-google-xl gemini-gradient flex items-center justify-center mb-6 shadow-google-lg animate-float">
                  <span class="material-symbols-outlined text-white text-4xl">auto_awesome</span>
                </div>
                <h2 class="text-2xl md:text-3xl font-medium mb-3 text-google-gray-900 dark:text-white">
                  Hello, how can I help you today?
                </h2>
                <p class="text-google-gray-500 dark:text-google-gray-400 max-w-lg mb-8 text-base">
                  I'm your AI IT support assistant powered by Google Gemini. I can analyze screenshots, diagnose issues, and provide step-by-step solutions.
                </p>
                
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-w-4xl w-full">
                  @for (suggestion of suggestions; track suggestion) {
                    <button (click)="textInput.set(suggestion.text)" 
                      class="p-4 rounded-google-lg bg-white dark:bg-google-gray-800 hover:bg-google-gray-50 dark:hover:bg-google-gray-700 border border-google-gray-200 dark:border-google-gray-600 text-left transition-all hover:shadow-google group ripple">
                      <span class="material-symbols-outlined text-google-blue-500 mb-2 group-hover:scale-110 transition-transform block">{{ suggestion.icon }}</span>
                      <p class="text-sm font-medium text-google-gray-700 dark:text-google-gray-200">{{ suggestion.text }}</p>
                    </button>
                  }
                </div>
              </div>
            } @else {
              <div class="max-w-4xl mx-auto space-y-6">
                @for (msg of messages(); track $index) {
                  <div class="flex gap-4" [class.flex-row-reverse]="msg.author === 'user'">
                    <!-- Avatar -->
                    <div class="w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center shadow-google"
                      [class]="msg.author === 'ai' ? 'gemini-gradient' : 'bg-google-blue-500'">
                      @if (msg.author === 'ai') {
                        <span class="material-symbols-outlined text-white text-lg">auto_awesome</span>
                      } @else {
                        <span class="text-sm font-bold text-white">{{ getUserInitials() }}</span>
                      }
                    </div>
                    
                    <!-- Message Content -->
                    <div class="flex-1 max-w-2xl" [class.text-right]="msg.author === 'user'">
                      <div class="inline-block rounded-google-lg px-4 py-3 text-left shadow-google"
                        [class]="msg.author === 'ai' 
                          ? 'bg-white dark:bg-google-gray-800 border border-google-gray-200 dark:border-google-gray-700' 
                          : 'bg-google-blue-600 text-white'">
                        <div class="text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none" 
                          [class.prose-invert-blue]="msg.author === 'user'"
                          [innerHTML]="msg.text | markdown"></div>
                        
                        <!-- Attachments -->
                        @if (msg.attachments?.length) {
                          <div class="mt-3 flex flex-wrap gap-2">
                            @for (att of msg.attachments; track att.name) {
                              <div class="relative group">
                                @if (att.type === 'image') {
                                  <img [src]="'data:image/jpeg;base64,' + att.data" 
                                    class="w-32 h-24 object-cover rounded-google border border-google-gray-200 dark:border-google-gray-600 shadow-google" />
                                } @else if (att.type === 'video') {
                                  <div class="w-32 h-24 bg-google-gray-100 dark:bg-google-gray-700 rounded-google flex items-center justify-center">
                                    <span class="material-symbols-outlined text-google-gray-400">videocam</span>
                                  </div>
                                }
                              </div>
                            }
                          </div>
                        }
                        
                        <!-- Suggested Actions -->
                        @if (msg.author === 'ai' && msg.suggestedActions?.length) {
                          <div class="mt-3 pt-3 border-t border-google-gray-200 dark:border-google-gray-600 flex flex-wrap gap-2">
                            @for (action of msg.suggestedActions; track action) {
                              <button (click)="textInput.set(action)"
                                class="px-3 py-1.5 text-xs rounded-full bg-google-blue-50 dark:bg-google-blue-900/20 text-google-blue-600 dark:text-google-blue-300 hover:bg-google-blue-100 dark:hover:bg-google-blue-900/40 border border-google-blue-200 dark:border-google-blue-800 transition-all">
                                {{ action }}
                              </button>
                            }
                          </div>
                        }
                      </div>
                      <p class="text-xs text-google-gray-400 mt-1.5">{{ msg.timestamp | date:'shortTime' }}</p>
                    </div>
                  </div>
                }
                
                <!-- Loading State -->
                @if (isLoading()) {
                  <div class="flex gap-4">
                    <div class="w-10 h-10 rounded-full gemini-gradient flex items-center justify-center shadow-google">
                      <span class="material-symbols-outlined text-white text-lg animate-spin">progress_activity</span>
                    </div>
                    <div class="bg-white dark:bg-google-gray-800 border border-google-gray-200 dark:border-google-gray-700 rounded-google-lg px-4 py-3 shadow-google">
                      <div class="flex items-center gap-2">
                        <div class="w-2 h-2 bg-google-blue-500 rounded-full animate-bounce"></div>
                        <div class="w-2 h-2 bg-google-blue-500 rounded-full animate-bounce" style="animation-delay: 0.1s"></div>
                        <div class="w-2 h-2 bg-google-blue-500 rounded-full animate-bounce" style="animation-delay: 0.2s"></div>
                        <span class="text-sm text-google-gray-500 ml-2">Thinking...</span>
                      </div>
                    </div>
                  </div>
                }
              </div>
            }
          </div>

          <!-- Input Area -->
          <div class="p-4 border-t border-google-gray-200 dark:border-google-gray-700 bg-white dark:bg-google-gray-800">
            <div class="max-w-4xl mx-auto">
              <!-- Error Messages -->
              @if (errorMessage()) {
                <div class="mb-3 p-3 rounded-google-lg bg-google-red-50 dark:bg-google-red-900/20 border border-google-red-200 dark:border-google-red-800 text-google-red-700 dark:text-google-red-400 text-sm flex items-center gap-2">
                  <span class="material-symbols-outlined text-lg">error</span>
                  {{ errorMessage() }}
                  <button (click)="errorMessage.set('')" class="ml-auto">
                    <span class="material-symbols-outlined text-sm">close</span>
                  </button>
                </div>
              }

              <!-- Attachments Preview -->
              @if (attachments().length > 0) {
                <div class="flex gap-2 mb-3 flex-wrap">
                  @for (att of attachments(); track $index) {
                    <div class="relative group">
                      @if (att.type === 'image') {
                        <img [src]="'data:image/jpeg;base64,' + att.data" 
                          class="w-20 h-16 object-cover rounded-google border border-google-gray-200 dark:border-google-gray-600 shadow-google" />
                      } @else {
                        <div class="w-20 h-16 bg-google-gray-100 dark:bg-google-gray-700 rounded-google flex items-center justify-center border border-google-gray-200 dark:border-google-gray-600">
                          <span class="material-symbols-outlined text-google-gray-400">videocam</span>
                        </div>
                      }
                      <button (click)="removeAttachment($index)" 
                        class="absolute -top-2 -right-2 w-5 h-5 bg-google-red-500 hover:bg-google-red-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-google">
                        <span class="material-symbols-outlined text-white text-xs">close</span>
                      </button>
                    </div>
                  }
                </div>
              }

              <!-- Live Video Preview -->
              @if (isStreaming()) {
                <div class="mb-3 relative inline-block">
                  <video #videoElement autoplay playsinline muted 
                    class="w-full max-w-md h-48 object-cover rounded-google-lg border-2 border-google-blue-500 shadow-google-lg"></video>
                  <div class="absolute top-2 left-2 flex items-center gap-2 px-2.5 py-1 bg-google-red-500 rounded-full text-xs text-white font-medium shadow-google">
                    <span class="w-2 h-2 bg-white rounded-full animate-pulse"></span>
                    LIVE
                  </div>
                  <button (click)="stopStream()" 
                    class="absolute top-2 right-2 p-1.5 bg-google-gray-900/80 hover:bg-google-red-500 rounded-full transition-colors">
                    <span class="material-symbols-outlined text-white text-sm">close</span>
                  </button>
                </div>
              }

              <!-- Camera Preview Modal -->
              @if (showCameraPreview()) {
                <div class="mb-3 relative inline-block">
                  <video #cameraPreviewElement autoplay playsinline muted 
                    class="w-full max-w-md h-48 object-cover rounded-google-lg border-2 border-google-green-500 shadow-google-lg"></video>
                  <div class="absolute top-2 left-2 flex items-center gap-2 px-2.5 py-1 bg-google-green-500 rounded-full text-xs text-white font-medium shadow-google">
                    <span class="material-symbols-outlined text-sm">photo_camera</span>
                    Camera Ready
                  </div>
                  <div class="absolute bottom-2 left-1/2 transform -translate-x-1/2 flex gap-2">
                    <button (click)="takeCameraPhoto()" 
                      class="px-4 py-2 bg-google-blue-500 hover:bg-google-blue-600 text-white rounded-full text-sm font-medium shadow-google flex items-center gap-2">
                      <span class="material-symbols-outlined text-lg">photo_camera</span>
                      Capture
                    </button>
                    <button (click)="closeCameraPreview()" 
                      class="px-4 py-2 bg-google-gray-700 hover:bg-google-gray-600 text-white rounded-full text-sm font-medium shadow-google">
                      Cancel
                    </button>
                  </div>
                </div>
              }

              <!-- Input Mode Buttons -->
              <div class="flex items-center gap-2 mb-3 overflow-x-auto pb-1">
                <button (click)="captureScreen()" 
                  [disabled]="isCapturing()"
                  class="flex items-center gap-2 px-4 py-2 rounded-google-full text-sm transition-all whitespace-nowrap ripple disabled:opacity-50"
                  [class]="inputMode() === 'screen' 
                    ? 'bg-google-blue-100 dark:bg-google-blue-900/30 text-google-blue-600 dark:text-google-blue-300 border border-google-blue-300 dark:border-google-blue-700' 
                    : 'bg-google-gray-100 dark:bg-google-gray-700 hover:bg-google-gray-200 dark:hover:bg-google-gray-600 text-google-gray-700 dark:text-google-gray-300 border border-transparent'">
                  <span class="material-symbols-outlined text-lg">{{ isCapturing() && inputMode() === 'screen' ? 'hourglass_empty' : 'screenshot_monitor' }}</span>
                  {{ isCapturing() && inputMode() === 'screen' ? 'Capturing...' : 'Screenshot' }}
                </button>
                <button (click)="openCamera()" 
                  [disabled]="isCapturing()"
                  class="flex items-center gap-2 px-4 py-2 rounded-google-full text-sm transition-all whitespace-nowrap ripple disabled:opacity-50"
                  [class]="showCameraPreview() 
                    ? 'bg-google-green-100 dark:bg-google-green-900/30 text-google-green-600 dark:text-google-green-300 border border-google-green-300 dark:border-google-green-700' 
                    : 'bg-google-gray-100 dark:bg-google-gray-700 hover:bg-google-gray-200 dark:hover:bg-google-gray-600 text-google-gray-700 dark:text-google-gray-300 border border-transparent'">
                  <span class="material-symbols-outlined text-lg">photo_camera</span>
                  Camera
                </button>
                <button (click)="toggleVideoStream()" 
                  class="flex items-center gap-2 px-4 py-2 rounded-google-full text-sm transition-all whitespace-nowrap ripple"
                  [class]="isStreaming() 
                    ? 'bg-google-red-100 dark:bg-google-red-900/30 text-google-red-600 dark:text-google-red-400 border border-google-red-300 dark:border-google-red-700' 
                    : 'bg-google-gray-100 dark:bg-google-gray-700 hover:bg-google-gray-200 dark:hover:bg-google-gray-600 text-google-gray-700 dark:text-google-gray-300 border border-transparent'">
                  <span class="material-symbols-outlined text-lg">{{ isStreaming() ? 'stop_circle' : 'videocam' }}</span>
                  {{ isStreaming() ? 'Stop Stream' : 'Live Video' }}
                </button>
                <button (click)="toggleRecording()" 
                  class="flex items-center gap-2 px-4 py-2 rounded-google-full text-sm transition-all whitespace-nowrap ripple relative"
                  [class]="isRecording() 
                    ? 'bg-google-red-500 text-white border border-google-red-600' 
                    : 'bg-google-gray-100 dark:bg-google-gray-700 hover:bg-google-gray-200 dark:hover:bg-google-gray-600 text-google-gray-700 dark:text-google-gray-300 border border-transparent'">
                  @if (isRecording()) {
                    <span class="absolute -top-1 -right-1 w-3 h-3 bg-google-red-500 rounded-full animate-ping"></span>
                  }
                  <span class="material-symbols-outlined text-lg">{{ isRecording() ? 'graphic_eq' : 'mic' }}</span>
                  {{ isRecording() ? 'Listening...' : 'Voice' }}
                </button>
                <button (click)="showAgentModal()" 
                  class="flex items-center gap-2 px-4 py-2 rounded-google-full text-sm transition-all whitespace-nowrap ripple relative"
                  [class]="agentEnabled() 
                    ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white border border-purple-600' 
                    : 'bg-google-gray-100 dark:bg-google-gray-700 hover:bg-google-gray-200 dark:hover:bg-google-gray-600 text-google-gray-700 dark:text-google-gray-300 border border-transparent'">
                  <span class="material-symbols-outlined text-lg">smart_toy</span>
                  Agent
                  <span class="px-1.5 py-0.5 text-[10px] rounded-full bg-google-yellow-500 text-white font-bold">BETA</span>
                </button>
              </div>

              <!-- Agent Permission Modal -->
              @if (showAgentPermissionModal()) {
                <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                  <div class="bg-white dark:bg-google-gray-800 rounded-google-xl shadow-google-xl max-w-md w-full mx-4 overflow-hidden animate-scale-in">
                    <!-- Modal Header -->
                    <div class="p-6 bg-gradient-to-r from-purple-500 to-pink-500">
                      <div class="flex items-center gap-3">
                        <div class="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                          <span class="material-symbols-outlined text-white text-2xl">smart_toy</span>
                        </div>
                        <div>
                          <h3 class="text-xl font-semibold text-white flex items-center gap-2">
                            AI Agent Access
                            <span class="px-2 py-0.5 text-xs rounded-full bg-white/20 text-white">BETA</span>
                          </h3>
                          <p class="text-white/80 text-sm">Experimental Feature</p>
                        </div>
                      </div>
                    </div>
                    
                    <!-- Modal Body -->
                    <div class="p-6">
                      <div class="flex items-start gap-3 p-4 bg-google-yellow-50 dark:bg-google-yellow-900/20 rounded-google-lg border border-google-yellow-200 dark:border-google-yellow-800 mb-4">
                        <span class="material-symbols-outlined text-google-yellow-600 dark:text-google-yellow-400">warning</span>
                        <div>
                          <p class="text-sm font-medium text-google-yellow-800 dark:text-google-yellow-300">Beta Feature Warning</p>
                          <p class="text-xs text-google-yellow-700 dark:text-google-yellow-400 mt-1">This feature is experimental and may not work as expected.</p>
                        </div>
                      </div>
                      
                      <p class="text-sm text-google-gray-600 dark:text-google-gray-300 mb-4">
                        The AI Agent requires access to your system to provide enhanced IT support. This includes:
                      </p>
                      
                      <ul class="space-y-3 mb-6">
                        <li class="flex items-center gap-3 text-sm">
                          <span class="w-8 h-8 rounded-full bg-google-blue-100 dark:bg-google-blue-900/30 flex items-center justify-center">
                            <span class="material-symbols-outlined text-google-blue-600 dark:text-google-blue-400 text-lg">computer</span>
                          </span>
                          <span class="text-google-gray-700 dark:text-google-gray-200">Access to laptop software & services</span>
                        </li>
                        <li class="flex items-center gap-3 text-sm">
                          <span class="w-8 h-8 rounded-full bg-google-green-100 dark:bg-google-green-900/30 flex items-center justify-center">
                            <span class="material-symbols-outlined text-google-green-600 dark:text-google-green-400 text-lg">language</span>
                          </span>
                          <span class="text-google-gray-700 dark:text-google-gray-200">Browser information & diagnostics</span>
                        </li>
                        <li class="flex items-center gap-3 text-sm">
                          <span class="w-8 h-8 rounded-full bg-google-yellow-100 dark:bg-google-yellow-900/30 flex items-center justify-center">
                            <span class="material-symbols-outlined text-google-yellow-600 dark:text-google-yellow-400 text-lg">settings_applications</span>
                          </span>
                          <span class="text-google-gray-700 dark:text-google-gray-200">System configuration details</span>
                        </li>
                        <li class="flex items-center gap-3 text-sm">
                          <span class="w-8 h-8 rounded-full bg-google-red-100 dark:bg-google-red-900/30 flex items-center justify-center">
                            <span class="material-symbols-outlined text-google-red-600 dark:text-google-red-400 text-lg">terminal</span>
                          </span>
                          <span class="text-google-gray-700 dark:text-google-gray-200">Execute diagnostic commands</span>
                        </li>
                      </ul>
                      
                      <p class="text-xs text-google-gray-500 dark:text-google-gray-400 mb-4">
                        By allowing access, you agree to let the AI Agent interact with your system for troubleshooting purposes. Your data is processed securely and not stored.
                      </p>
                    </div>
                    
                    <!-- Modal Footer -->
                    <div class="px-6 py-4 bg-google-gray-50 dark:bg-google-gray-700/50 flex gap-3 justify-end">
                      <button (click)="denyAgentAccess()" 
                        class="px-5 py-2.5 rounded-google-full text-sm font-medium text-google-gray-700 dark:text-google-gray-300 hover:bg-google-gray-200 dark:hover:bg-google-gray-600 transition-all">
                        Deny
                      </button>
                      <button (click)="allowAgentAccess()" 
                        class="px-5 py-2.5 rounded-google-full text-sm font-medium bg-gradient-to-r from-purple-500 to-pink-500 text-white hover:from-purple-600 hover:to-pink-600 transition-all shadow-google">
                        Allow Access
                      </button>
                    </div>
                  </div>
                </div>
              }

              <!-- Text Input -->
              <div class="flex items-end gap-3">
                <div class="flex-1 relative">
                  <textarea #textArea
                    [ngModel]="textInput()"
                    (ngModelChange)="textInput.set($event)"
                    (keydown.enter)="onEnterPress($event)"
                    placeholder="Describe your IT issue or ask a question..."
                    rows="1"
                    class="w-full px-4 py-3 pr-12 bg-google-gray-100 dark:bg-google-gray-700 border-0 rounded-google-full resize-none focus:outline-none focus:ring-2 focus:ring-google-blue-500 text-sm placeholder-google-gray-500 dark:text-white transition-all"
                    style="min-height: 48px; max-height: 200px;"
                  ></textarea>
                  <input #fileInput type="file" accept="image/*,video/*" (change)="onFileSelect($event)" class="hidden" />
                  <button (click)="fileInput.click()" 
                    class="absolute right-3 bottom-3 p-1.5 hover:bg-google-gray-200 dark:hover:bg-google-gray-600 rounded-full transition-colors">
                    <span class="material-symbols-outlined text-google-gray-500">attach_file</span>
                  </button>
                </div>
                <button (click)="submitMessage()" 
                  [disabled]="!canSubmit() || isLoading()"
                  class="p-3 rounded-full bg-google-blue-500 hover:bg-google-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-google hover:shadow-google-lg">
                  <span class="material-symbols-outlined text-white">{{ isLoading() ? 'hourglass_empty' : 'send' }}</span>
                </button>
              </div>

              @if (interimTranscript()) {
                <div class="mt-2 p-2 rounded-google bg-google-blue-50 dark:bg-google-blue-900/20 border border-google-blue-200 dark:border-google-blue-800">
                  <p class="text-sm text-google-blue-600 dark:text-google-blue-300 italic flex items-center gap-2">
                    <span class="material-symbols-outlined text-base animate-pulse">hearing</span>
                    {{ interimTranscript() }}
                  </p>
                </div>
              }

              <p class="text-xs text-google-gray-400 text-center mt-3">
                Powered by Google Gemini AI • Your data is processed securely
              </p>
            </div>
          </div>
        </div>

        <!-- Right Panel - Ticket Info -->
        @if (currentTicket()) {
          <aside class="w-80 border-l border-google-gray-200 dark:border-google-gray-700 bg-white dark:bg-google-gray-800 p-4 overflow-y-auto hidden lg:block">
            <h3 class="text-lg font-medium mb-4 flex items-center gap-2 text-google-gray-900 dark:text-white">
              <span class="material-symbols-outlined text-google-blue-500">confirmation_number</span>
              Ticket Details
            </h3>
            @if (currentTicket(); as ticket) {
              <div class="space-y-4">
                <div class="p-3 bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg">
                  <p class="text-xs text-google-gray-500 dark:text-google-gray-400 mb-1">Ticket ID</p>
                  <p class="font-mono text-google-blue-600 dark:text-google-blue-400 font-medium">{{ ticket.id }}</p>
                </div>
                <div class="p-3 bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg">
                  <p class="text-xs text-google-gray-500 dark:text-google-gray-400 mb-1">Status</p>
                  <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium"
                    [class]="getStatusClasses(ticket.status)">
                    <span class="w-1.5 h-1.5 rounded-full" [class]="getStatusDotClass(ticket.status)"></span>
                    {{ ticket.status }}
                  </span>
                </div>
                <div class="p-3 bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg">
                  <p class="text-xs text-google-gray-500 dark:text-google-gray-400 mb-1">Priority</p>
                  <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium"
                    [class]="getPriorityClasses(ticket.priority)">
                    {{ ticket.priority }}
                  </span>
                </div>
                <div class="p-3 bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg">
                  <p class="text-xs text-google-gray-500 dark:text-google-gray-400 mb-1">Category</p>
                  <p class="text-sm font-medium text-google-gray-700 dark:text-google-gray-200">{{ ticket.category }}</p>
                </div>
                <div class="p-3 bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg">
                  <p class="text-xs text-google-gray-500 dark:text-google-gray-400 mb-1">Title</p>
                  <p class="text-sm font-medium text-google-gray-900 dark:text-white">{{ ticket.title }}</p>
                </div>
                <div class="p-3 bg-google-gray-50 dark:bg-google-gray-700/50 rounded-google-lg">
                  <p class="text-xs text-google-gray-500 dark:text-google-gray-400 mb-1">Description</p>
                  <p class="text-sm text-google-gray-600 dark:text-google-gray-300">{{ ticket.description }}</p>
                </div>
                <div class="flex gap-2 mt-6">
                  <button class="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-google-blue-500 hover:bg-google-blue-600 text-white rounded-google-full text-sm font-medium transition-colors shadow-google ripple">
                    <span class="material-symbols-outlined text-lg">download</span>
                    Export
                  </button>
                  <button class="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-google-gray-100 dark:bg-google-gray-700 hover:bg-google-gray-200 dark:hover:bg-google-gray-600 text-google-gray-700 dark:text-google-gray-200 rounded-google-full text-sm font-medium transition-colors ripple">
                    <span class="material-symbols-outlined text-lg">forward</span>
                    Escalate
                  </button>
                </div>
              </div>
            }
          </aside>
        }

      }
    </div>
  }
    </main>
  </div>
</div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, FormsModule, MarkdownPipe],
})
export class AppComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('videoElement') videoElement?: ElementRef<HTMLVideoElement>;
  @ViewChild('cameraPreviewElement') cameraPreviewElement?: ElementRef<HTMLVideoElement>;
  @ViewChild('chatContainer') chatContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild('textArea') textArea?: ElementRef<HTMLTextAreaElement>;

  // User info
  userName = 'Enterprise User';
  userEmail = 'user@company.com';

  // UI State
  sidebarOpen = signal(true);
  activeMenu = signal('dashboard');
  inputMode = signal<InputMode>('text');
  isLoading = signal(false);
  isRecording = signal(false);
  isStreaming = signal(false);
  isCapturing = signal(false);
  showCameraPreview = signal(false);
  interimTranscript = signal('');
  textInput = signal('');
  themeMode = signal<ThemeMode>('system');
  errorMessage = signal('');
  micPermissionStatus = signal<'granted' | 'denied' | 'prompt'>('prompt');
  searchQuery = signal('');
  
  // Agent State
  agentEnabled = signal(false);
  showAgentPermissionModal = signal(false);

  // Computed
  isDarkMode = computed(() => {
    const mode = this.themeMode();
    if (mode === 'system') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return mode === 'dark';
  });

  isSessionActive = computed(() => this.messages().length > 0 || this.isLoading());

  // Data
  messages = signal<Message[]>([]);
  attachments = signal<{ type: string; data: string; name?: string }[]>([]);
  currentTicket = signal<Ticket | null>(null);
  currentSettings = signal<Settings | null>(null);
  analyticsData = signal<AnalyticsData | null>(null);
  recentSessions = signal<RecentSession[]>([
    { id: '1', title: 'Network connectivity issue', timestamp: new Date(), status: 'resolved' },
    { id: '2', title: 'Software installation help', timestamp: new Date(), status: 'resolved' },
    { id: '3', title: 'Password reset request', timestamp: new Date(), status: 'pending' },
  ]);

  canSubmit = computed(() =>
    this.textInput().trim().length > 0 || this.attachments().length > 0 || this.isStreaming()
  );

  // View Data
  tickets = this.ticketStorageService.tickets;
  filteredTickets = computed(() => {
    const query = this.searchQuery();
    return this.ticketStorageService.searchTickets(query);
  });
  knowledgeEntries = computed(() => {
    const query = this.searchQuery();
    return this.knowledgeBaseService.search(query);
  });

  menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', badge: '' },
    { id: 'tickets', label: 'My Tickets', icon: 'confirmation_number', badge: '' },
    { id: 'knowledge', label: 'Knowledge Base', icon: 'menu_book', badge: '' },
    { id: 'analytics', label: 'Analytics', icon: 'insights', badge: '' },
    { id: 'settings', label: 'Settings', icon: 'settings', badge: '' },
  ];

  getMenuBadge(itemId: string): string | number {
    if (itemId === 'tickets') {
      const count = this.tickets().length;
      return count > 0 ? count : '';
    }
    return '';
  }

  suggestions = [
    { text: "My computer won't turn on", icon: 'computer' },
    { text: 'VPN connection issues', icon: 'vpn_key' },
    { text: 'Software installation help', icon: 'install_desktop' },
    { text: 'Email not syncing', icon: 'mail' },
  ];

  private stream: MediaStream | null = null;
  private cameraStream: MediaStream | null = null;
  private recognition: any;
  private shouldScrollToBottom = false;

  viewTicket(ticket: StoredTicket): void {
    this.currentTicket.set(ticket);
  }

  deleteTicket(ev: Event, id: string): void {
    ev.stopPropagation();
    if (confirm('Are you sure you want to delete this ticket?')) {
      this.ticketStorageService.deleteTicket(id);
      if (this.currentTicket()?.id === id) {
        this.currentTicket.set(null);
      }
    }
  }

  copyToClipboard(text: string): void {
    navigator.clipboard.writeText(text);
  }



  constructor(
    private readonly geminiService: GeminiService,
    private readonly settingsService: SettingsService,
    private readonly analyticsService: AnalyticsService,
    public readonly ticketStorageService: TicketStorageService,
    private readonly knowledgeBaseService: KnowledgeBaseService,
    private readonly cdr: ChangeDetectorRef,
    private readonly ngZone: NgZone
  ) { }

  ngOnInit(): void {
    this.initSpeechRecognition();
    this.initTheme();
    this.checkMicPermission();
    this.loadSettings();
    this.refreshAnalyticsData();
  }

  private loadSettings(): void {
    const settings = this.settingsService.getSettings();
    this.currentSettings.set(settings);
    // Apply settings
    this.userName = settings.userName;
    this.userEmail = settings.userEmail;
    if (settings.theme !== 'system') {
      this.themeMode.set(settings.theme);
    }
  }

  saveSettings(): void {
    const settings = this.currentSettings();
    if (settings) {
      this.settingsService.saveSettings(settings);
      // Apply settings immediately
      this.userName = settings.userName;
      this.userEmail = settings.userEmail;
      this.themeMode.set(settings.theme);
      this.cdr.markForCheck();
    }
  }

  resetSettings(): void {
    const defaults = this.settingsService.resetSettings();
    this.currentSettings.set(defaults);
    this.userName = defaults.userName;
    this.userEmail = defaults.userEmail;
    this.themeMode.set(defaults.theme);
    this.cdr.markForCheck();
  }

  updateSettingsField<K extends keyof Settings>(field: K, value: Settings[K]): void {
    const current = this.currentSettings();
    if (current) {
      const updated = { ...current, [field]: value };
      this.currentSettings.set(updated);
    }
  }

  private async checkMicPermission(): Promise<void> {
    try {
      const result = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      this.micPermissionStatus.set(result.state as 'granted' | 'denied' | 'prompt');
      result.onchange = () => {
        this.ngZone.run(() => {
          this.micPermissionStatus.set(result.state as 'granted' | 'denied' | 'prompt');
          this.cdr.markForCheck();
        });
      };
    } catch (e) {
      // Permissions API not supported, assume prompt
      this.micPermissionStatus.set('prompt');
    }
  }

  async requestMicPermission(): Promise<void> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(t => t.stop());
      this.micPermissionStatus.set('granted');
      this.cdr.markForCheck();
    } catch (e) {
      this.micPermissionStatus.set('denied');
      this.errorMessage.set('Microphone permission denied. Please enable it in browser settings.');
      this.cdr.markForCheck();
    }
  }

  private initTheme(): void {
    const savedTheme = localStorage.getItem('theme') as ThemeMode | null;
    if (savedTheme) {
      this.themeMode.set(savedTheme);
    }
  }

  toggleTheme(): void {
    const newMode = this.isDarkMode() ? 'light' : 'dark';
    this.themeMode.set(newMode);
    localStorage.setItem('theme', newMode);
  }

  getUserInitials(): string {
    return this.userName
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }

  getStatusClasses(status: string): string {
    switch (status) {
      case 'Resolved':
        return 'bg-google-green-100 dark:bg-google-green-900/30 text-google-green-700 dark:text-google-green-400 border border-google-green-200 dark:border-google-green-800';
      case 'In Progress':
        return 'bg-google-yellow-100 dark:bg-google-yellow-900/30 text-google-yellow-700 dark:text-google-yellow-400 border border-google-yellow-200 dark:border-google-yellow-800';
      default:
        return 'bg-google-blue-100 dark:bg-google-blue-900/30 text-google-blue-700 dark:text-google-blue-400 border border-google-blue-200 dark:border-google-blue-800';
    }
  }

  getStatusDotClass(status: string): string {
    switch (status) {
      case 'Resolved': return 'bg-google-green-500';
      case 'In Progress': return 'bg-google-yellow-500';
      default: return 'bg-google-blue-500';
    }
  }

  getPriorityClasses(priority: string): string {
    switch (priority) {
      case 'High':
        return 'bg-google-red-100 dark:bg-google-red-900/30 text-google-red-700 dark:text-google-red-400 border border-google-red-200 dark:border-google-red-800';
      case 'Medium':
        return 'bg-google-yellow-100 dark:bg-google-yellow-900/30 text-google-yellow-700 dark:text-google-yellow-400 border border-google-yellow-200 dark:border-google-yellow-800';
      default:
        return 'bg-google-green-100 dark:bg-google-green-900/30 text-google-green-700 dark:text-google-green-400 border border-google-green-200 dark:border-google-green-800';
    }
  }

  private initSpeechRecognition(): void {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = 'en-US';

      this.recognition.onresult = (event: any) => {
        this.ngZone.run(() => {
          let interim = '';
          let final = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              final += event.results[i][0].transcript;
            } else {
              interim += event.results[i][0].transcript;
            }
          }
          this.interimTranscript.set(interim);
          if (final.trim()) {
            const currentText = this.textInput();
            this.textInput.set(currentText ? currentText + ' ' + final.trim() : final.trim());
            this.interimTranscript.set('');
          }
          this.cdr.markForCheck();
        });
      };

      this.recognition.onend = () => {
        this.ngZone.run(() => {
          this.isRecording.set(false);
          this.interimTranscript.set('');
          this.cdr.markForCheck();
        });
      };

      this.recognition.onerror = (event: any) => {
        this.ngZone.run(() => {
          console.error('Speech recognition error:', event.error);
          this.isRecording.set(false);
          if (event.error === 'not-allowed') {
            this.errorMessage.set('Microphone access denied. Please allow microphone access in your browser settings.');
            this.micPermissionStatus.set('denied');
          } else if (event.error === 'no-speech') {
            this.errorMessage.set('No speech detected. Please try speaking again.');
          } else {
            this.errorMessage.set(`Voice recognition error: ${event.error}`);
          }
          this.cdr.markForCheck();
        });
      };

      this.recognition.onstart = () => {
        this.ngZone.run(() => {
          this.errorMessage.set('');
          this.cdr.markForCheck();
        });
      };
    }
  }

  async toggleRecording(): Promise<void> {
    if (!this.recognition) {
      this.errorMessage.set('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    if (this.isRecording()) {
      this.recognition.stop();
    } else {
      try {
        // Request mic permission if needed
        if (this.micPermissionStatus() !== 'granted') {
          await this.requestMicPermission();
          if (this.micPermissionStatus() !== 'granted') {
            return;
          }
        }
        this.recognition.start();
        this.isRecording.set(true);
        this.errorMessage.set('');
        this.cdr.markForCheck();
      } catch (e: any) {
        console.error('Failed to start recording:', e);
        this.errorMessage.set('Failed to start voice recognition. Please try again.');
        this.isRecording.set(false);
        this.cdr.markForCheck();
      }
    }
  }

  onEnterPress(event: Event): void {
    const keyEvent = event as KeyboardEvent;
    if (!keyEvent.shiftKey) {
      keyEvent.preventDefault();
      this.submitMessage();
    }
  }

  async captureScreen(): Promise<void> {
    if (this.isCapturing()) return;

    try {
      this.isCapturing.set(true);
      this.inputMode.set('screen');
      this.cdr.markForCheck();

      const stream = await (navigator.mediaDevices as any).getDisplayMedia({
        video: {
          cursor: 'always',
          displaySurface: 'monitor'
        }
      });

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;

      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => {
          video.play().then(() => resolve()).catch(reject);
        };
        video.onerror = reject;
      });

      // Wait for video to be ready
      await new Promise(r => setTimeout(r, 300));

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0);
      }

      stream.getTracks().forEach((t: MediaStreamTrack) => t.stop());

      const base64 = canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
      this.attachments.update(a => [...a, { type: 'image', data: base64, name: 'screenshot.jpg' }]);

    } catch (err: any) {
      console.error('Screen capture failed:', err);
      if (err.name !== 'AbortError') {
        this.errorMessage.set('Screen capture failed. Please try again.');
      }
    } finally {
      this.isCapturing.set(false);
      this.inputMode.set('text');
      this.cdr.markForCheck();
    }
  }

  async openCamera(): Promise<void> {
    if (this.showCameraPreview()) {
      this.closeCameraPreview();
      return;
    }

    try {
      this.inputMode.set('camera');
      this.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      this.showCameraPreview.set(true);
      this.cdr.markForCheck();

      // Wait for view to update, then attach stream
      setTimeout(() => {
        if (this.cameraPreviewElement?.nativeElement) {
          this.cameraPreviewElement.nativeElement.srcObject = this.cameraStream;
        }
      }, 50);

    } catch (err: any) {
      console.error('Camera access failed:', err);
      this.errorMessage.set('Camera access denied or unavailable. Please check permissions.');
      this.inputMode.set('text');
      this.cdr.markForCheck();
    }
  }

  async takeCameraPhoto(): Promise<void> {
    if (!this.cameraPreviewElement?.nativeElement || !this.cameraStream) return;

    try {
      const video = this.cameraPreviewElement.nativeElement;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0);
      }

      const base64 = canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
      this.attachments.update(a => [...a, { type: 'image', data: base64, name: 'photo.jpg' }]);

      this.closeCameraPreview();
    } catch (err) {
      console.error('Photo capture failed:', err);
      this.errorMessage.set('Failed to capture photo. Please try again.');
      this.cdr.markForCheck();
    }
  }

  closeCameraPreview(): void {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach(t => t.stop());
      this.cameraStream = null;
    }
    this.showCameraPreview.set(false);
    this.inputMode.set('text');
    this.cdr.markForCheck();
  }

  async toggleVideoStream(): Promise<void> {
    if (this.isStreaming()) {
      this.stopStream();
    } else {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
        this.isStreaming.set(true);
        this.cdr.markForCheck();

        // Wait for view to update, then attach stream
        setTimeout(() => {
          if (this.videoElement?.nativeElement) {
            this.videoElement.nativeElement.srcObject = this.stream;
          }
          this.cdr.markForCheck();
        }, 50);

      } catch (err: any) {
        console.error('Video stream failed:', err);
        this.errorMessage.set('Video stream failed. Please check camera permissions.');
        this.cdr.markForCheck();
      }
    }
  }

  stopStream(): void {
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    this.isStreaming.set(false);
    this.cdr.markForCheck();
  }

  captureStreamFrame(): string | null {
    if (!this.videoElement?.nativeElement || !this.stream) return null;

    const video = this.videoElement.nativeElement;
    if (video.videoWidth === 0 || video.videoHeight === 0) return null;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0);
    }
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  }

  onFileSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      const file = input.files[0];

      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        this.errorMessage.set('File too large. Maximum size is 10MB.');
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        this.ngZone.run(() => {
          const base64 = (reader.result as string).split(',')[1];
          const type = file.type.startsWith('video') ? 'video' : 'image';
          this.attachments.update(a => [...a, { type, data: base64, name: file.name }]);
          this.cdr.markForCheck();
        });
      };
      reader.onerror = () => {
        this.ngZone.run(() => {
          this.errorMessage.set('Failed to read file. Please try again.');
          this.cdr.markForCheck();
        });
      };
      reader.readAsDataURL(file);
    }
    // Reset input so the same file can be selected again
    input.value = '';
  }

  removeAttachment(index: number): void {
    this.attachments.update(a => a.filter((_, i) => i !== index));
  }

  newSession(): void {
    // Track session end for previous session
    if (this.messages().length > 0) {
      this.analyticsService.trackSessionEnd();
    }

    this.messages.set([]);
    this.attachments.set([]);
    this.currentTicket.set(null);
    this.textInput.set('');
    this.errorMessage.set('');
    this.stopStream();
    this.closeCameraPreview();
    this.geminiService.clearHistory();

    // Track new session start
    this.analyticsService.trackSessionStart();
    this.refreshAnalyticsData();

    this.cdr.markForCheck();
  }

  async submitMessage(): Promise<void> {
    const text = this.textInput().trim();
    const atts = [...this.attachments()];

    // Capture frame from live stream if active
    if (this.isStreaming()) {
      const frame = this.captureStreamFrame();
      if (frame) {
        atts.push({ type: 'image', data: frame, name: 'live-frame.jpg' });
      }
    }

    if (!text && atts.length === 0) return;

    // Stop recording if active
    if (this.isRecording()) {
      this.recognition?.stop();
    }

    // Add user message
    this.messages.update(m => [...m, {
      author: 'user',
      text: text || 'Analyzing attached media...',
      timestamp: new Date(),
      attachments: atts.length > 0 ? atts : undefined
    }]);

    this.textInput.set('');
    this.attachments.set([]);
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.shouldScrollToBottom = true;
    this.cdr.markForCheck();

    try {
      const startTime = Date.now();
      const imageData = atts.find(a => a.type === 'image')?.data;
      const response = await this.geminiService.getSolution(
        text || 'Please analyze this image and identify any IT issues.',
        imageData
      );

      this.messages.update(m => [...m, {
        author: 'ai',
        text: response.solution,
        timestamp: new Date(),
        confidence: response.confidence,
        suggestedActions: response.suggestedActions
      }]);

      this.currentTicket.set(response.ticket);

      // Auto-save ticket to local storage with solution and conversation history
      const conversationHistory = this.messages().map(m => ({
        role: m.author as 'user' | 'ai',
        text: m.text,
        timestamp: m.timestamp
      }));
      this.ticketStorageService.saveTicket(
        response.ticket,
        response.solution,
        conversationHistory,
        atts.filter(a => a.type === 'image').map(a => a.data.substring(0, 200)) // Store thumbnails
      );

      // Track ticket and AI interaction analytics
      const responseTime = Date.now() - startTime;
      this.analyticsService.trackTicket(
        response.ticket.category,
        response.ticket.priority,
        response.ticket.status,
        response.ticket.title
      );
      this.analyticsService.trackAIInteraction(
        response.confidence,
        responseTime,
        `AI resolved: ${response.ticket.title}`
      );
      this.refreshAnalyticsData();
    } catch (err: any) {
      console.error('API Error:', err);
      this.messages.update(m => [...m, {
        author: 'ai',
        text: 'I apologize, but I encountered an error processing your request. Please try again or contact support if the issue persists.',
        timestamp: new Date()
      }]);
    } finally {
      this.isLoading.set(false);
      this.shouldScrollToBottom = true;
      this.cdr.markForCheck();
    }
  }

  ngAfterViewChecked(): void {
    if (this.shouldScrollToBottom) {
      this.scrollToBottom();
      this.shouldScrollToBottom = false;
    }
  }

  private scrollToBottom(): void {
    if (this.chatContainer) {
      const container = this.chatContainer.nativeElement;
      container.scrollTop = container.scrollHeight;
    }
  }

  // Agent Methods
  showAgentModal(): void {
    if (this.agentEnabled()) {
      // If already enabled, disable it
      this.agentEnabled.set(false);
      this.messages.update(msgs => [...msgs, {
        author: 'ai',
        text: '🤖 **Agent Mode Disabled**\n\nThe AI Agent has been disconnected from your system. You can re-enable it anytime by clicking the Agent button.',
        timestamp: new Date()
      }]);
    } else {
      // Show permission modal
      this.showAgentPermissionModal.set(true);
    }
  }

  allowAgentAccess(): void {
    this.showAgentPermissionModal.set(false);
    this.agentEnabled.set(true);
    
    // Collect system info
    const systemInfo = this.collectSystemInfo();
    
    this.messages.update(msgs => [...msgs, {
      author: 'ai',
      text: `🤖 **Agent Mode Activated** *(Beta)*\n\nI now have access to help diagnose your system. Here's what I detected:\n\n**System Information:**\n- **Browser:** ${systemInfo.browser}\n- **Platform:** ${systemInfo.platform}\n- **Language:** ${systemInfo.language}\n- **Screen:** ${systemInfo.screen}\n- **Cores:** ${systemInfo.cores} CPU cores\n- **Memory:** ${systemInfo.memory}\n- **Online:** ${systemInfo.online ? 'Yes' : 'No'}\n- **Cookies Enabled:** ${systemInfo.cookiesEnabled ? 'Yes' : 'No'}\n\nI can now provide more detailed diagnostics. How can I help you?`,
      timestamp: new Date(),
      suggestedActions: ['Run system diagnostics', 'Check network status', 'Analyze running processes', 'View system logs']
    }]);
    
    this.scrollToBottom();
  }

  denyAgentAccess(): void {
    this.showAgentPermissionModal.set(false);
    this.messages.update(msgs => [...msgs, {
      author: 'ai',
      text: '🔒 **Access Denied**\n\nNo problem! I\'ll continue to help you without system access. You can always enable Agent mode later if you change your mind.',
      timestamp: new Date()
    }]);
  }

  private collectSystemInfo(): any {
    const nav = navigator as any;
    return {
      browser: nav.userAgent.includes('Chrome') ? 'Chrome' : 
               nav.userAgent.includes('Firefox') ? 'Firefox' : 
               nav.userAgent.includes('Safari') ? 'Safari' : 
               nav.userAgent.includes('Edge') ? 'Edge' : 'Unknown',
      platform: nav.platform || 'Unknown',
      language: nav.language || 'Unknown',
      screen: `${screen.width}x${screen.height}`,
      cores: nav.hardwareConcurrency || 'Unknown',
      memory: nav.deviceMemory ? `${nav.deviceMemory} GB` : 'Unknown',
      online: nav.onLine,
      cookiesEnabled: nav.cookieEnabled
    };
  }

  ngOnDestroy(): void {
    this.stopStream();
    this.closeCameraPreview();
    if (this.recognition && this.isRecording()) {
      this.recognition.stop();
    }
    // Track session end on component destroy
    this.analyticsService.trackSessionEnd();
  }

  // Analytics Dashboard Helper Methods

  refreshAnalyticsData(): void {
    this.analyticsData.set(this.analyticsService.getAnalyticsData());
  }

  getCategoryStats(): { name: string; count: number; percentage: number }[] {
    const data = this.analyticsData();
    if (!data) return [];

    const categories = data.ticketsByCategory;
    const total = Object.values(categories).reduce((a, b) => a + b, 0);

    return Object.entries(categories).map(([name, count]) => ({
      name,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0
    }));
  }

  getPriorityStats(): { name: string; count: number; percentage: number }[] {
    const data = this.analyticsData();
    if (!data) return [];

    const priorities = data.ticketsByPriority;
    const total = Object.values(priorities).reduce((a, b) => a + b, 0);
    const maxCount = Math.max(...Object.values(priorities), 1);

    return Object.entries(priorities).map(([name, count]) => ({
      name,
      count,
      percentage: maxCount > 0 ? Math.round((count / maxCount) * 100) : 0
    }));
  }

  formatActivityTime(timestamp: Date | string): string {
    const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.round(diffMs / 60000);
    const diffHours = Math.round(diffMs / 3600000);
    const diffDays = Math.round(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }

  exportAnalytics(): void {
    this.analyticsService.exportAnalytics();
  }

  clearAnalytics(): void {
    if (confirm('Are you sure you want to clear all analytics data? This action cannot be undone.')) {
      this.analyticsService.clearAnalytics();
      this.refreshAnalyticsData();
      this.cdr.markForCheck();
    }
  }
}
