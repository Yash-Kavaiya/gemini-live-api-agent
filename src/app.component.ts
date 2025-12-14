
import { Component, ChangeDetectionStrategy, signal, ViewChild, ElementRef, OnDestroy, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GeminiService, Ticket } from './services/gemini.service';
import { MicVAD, defaultRealTimeVADOptions } from '@ricky0123/vad-web';

type SessionState = 'idle' | 'active' | 'loading' | 'error' | 'resolved';
type Message = { author: 'user' | 'ai'; text: string; };

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  // FIX: Corrected a syntax error in the ChangeDetectionStrategy property.
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule],
})
export class AppComponent implements OnDestroy {
  @ViewChild('videoElement') videoElement?: ElementRef<HTMLVideoElement>;
  
  sessionState = signal<SessionState>('idle');
  errorMessage = signal<string | null>(null);
  
  transcript = signal<Message[]>([]);
  currentTicket = signal<Ticket | null>(null);

  isSessionActive = computed(() => ['active', 'loading'].includes(this.sessionState()));

  // Signals for voice input
  isRecording = signal(false);
  isSpeaking = signal(false);
  interimTranscript = signal('');
  
  private stream: MediaStream | null = null;
  private videoError = signal<string | null>(null);
  private recognition: any; // Using 'any' for SpeechRecognition to handle browser prefixes
  private vad: MicVAD | null = null;
  private endOfSpeechTimer: any = null;

  constructor(private readonly geminiService: GeminiService) {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true; // VAD will determine when to stop
      this.recognition.interimResults = true;
      this.recognition.lang = 'en-US';

      this.recognition.onstart = () => {
        this.isRecording.set(true);
        this.errorMessage.set(null);
        this.interimTranscript.set('Listening...');
      };

      this.recognition.onend = () => {
        this.isRecording.set(false);
        this.interimTranscript.set('');
        this.vad?.pause();
      };

      this.recognition.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        this.errorMessage.set(`Speech recognition error: ${event.error}. Please try again.`);
        this.isRecording.set(false);
      };

      this.recognition.onresult = (event: any) => {
        let finalTranscript = '';
        let interimTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }
        this.interimTranscript.set(interimTranscript);
        if (finalTranscript.trim()) {
          this.submitIssue(finalTranscript.trim());
        }
      };
    } else {
      console.error('Speech Recognition not supported in this browser.');
    }
  }

  toggleRecording(): void {
    if (!this.recognition || !this.vad) {
      this.errorMessage.set('Audio processing is not available or not supported by your browser.');
      return;
    }

    if (this.isRecording()) {
      this.recognition.stop();
    } else if (this.sessionState() === 'active') {
      this.recognition.start();
      this.vad.start();
    }
  }

  async startSupportSession(): Promise<void> {
    this.sessionState.set('loading');
    this.videoError.set(null);
    this.errorMessage.set(null);
    this.currentTicket.set(null);
    this.transcript.set([{ author: 'ai', text: "Hello! I'm TechAssist AI. Please enable your camera and describe your IT issue." }]);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480 },
        audio: true
      });
      if (this.videoElement) {
        this.videoElement.nativeElement.srcObject = this.stream;
        this.sessionState.set('active');
        await this.initVAD(this.stream);
      }
    } catch (error) {
      console.error('Error accessing media devices.', error);
      this.videoError.set('Could not access camera or microphone. Please check permissions and try again.');
      this.sessionState.set('error');
    }
  }

  private async initVAD(stream: MediaStream): Promise<void> {
    this.vad?.destroy(); // Clean up previous instance
    try {
      this.vad = await MicVAD.new({
        ...defaultRealTimeVADOptions,
        stream: stream,
        onSpeechStart: () => {
          this.isSpeaking.set(true);
          clearTimeout(this.endOfSpeechTimer);
        },
        onSpeechEnd: () => {
          this.isSpeaking.set(false);
          clearTimeout(this.endOfSpeechTimer);
          this.endOfSpeechTimer = setTimeout(() => {
            if (this.isRecording()) {
              this.recognition.stop();
            }
          }, 1500); // 1.5 second pause before considering speech ended
        },
      });
    } catch (error) {
        console.error("Failed to initialize VAD", error);
        this.errorMessage.set("Could not initialize voice activity detection.");
    }
  }

  endSupportSession(): void {
    this.stopMediaStream();
    this.sessionState.set('idle');
    this.transcript.set([]);
    this.currentTicket.set(null);
  }

  async submitIssue(issueText: string): Promise<void> {
    if (!issueText.trim() || this.sessionState() === 'idle' || this.sessionState() === 'resolved') {
      return;
    }

    this.sessionState.set('loading');
    this.transcript.update(t => [...t, { author: 'user', text: issueText }]);

    const imageBase64 = this.captureVideoFrame();
    if (!imageBase64) {
      this.errorMessage.set('Could not capture an image from the video feed.');
      this.sessionState.set('error');
      return;
    }

    try {
      const response = await this.geminiService.getSolution(issueText, imageBase64);
      this.transcript.update(t => [...t, { author: 'ai', text: response.solution }]);
      this.currentTicket.set(response.ticket);
      
      if (response.ticket.status === 'Resolved') {
        this.sessionState.set('resolved');
        this.stopMediaStream();
      } else {
        this.sessionState.set('active');
      }

    } catch (error) {
      console.error('Error getting solution from Gemini:', error);
      const friendlyError = 'Sorry, I encountered an error trying to analyze the issue. Please try again.';
      this.errorMessage.set(friendlyError);
      this.transcript.update(t => [...t, { author: 'ai', text: friendlyError }]);
      this.sessionState.set('error');
    }
  }

  private captureVideoFrame(): string | null {
    if (!this.videoElement || !this.stream) return null;

    const video = this.videoElement.nativeElement;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (context) {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg').split(',')[1];
    }
    return null;
  }
  
  private stopMediaStream(): void {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.videoElement) {
      this.videoElement.nativeElement.srcObject = null;
    }
    this.vad?.destroy();
    this.vad = null;
    if (this.recognition && this.isRecording()) {
      this.recognition.abort();
    }
  }

  ngOnDestroy(): void {
    this.stopMediaStream();
  }
}
