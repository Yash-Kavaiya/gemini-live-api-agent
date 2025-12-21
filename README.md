# 🤖 Madad AI - Enterprise IT Support

<div align="center">

![Gemini AI](https://img.shields.io/badge/Powered%20by-Google%20Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-21-DD0031?style=for-the-badge&logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

**An enterprise-grade AI IT support platform powered by Google Gemini AI**

Live Demo :- https://youtu.be/Ln5Uyxk9C8A


<img width="1024" height="559" alt="image" src="https://github.com/user-attachments/assets/2e27cbbc-62a0-4a9d-9908-a4b07422add5" />

</div>

## ✨ Features

<img width="1024" height="1536" alt="image" src="https://github.com/user-attachments/assets/0e31906f-711f-4a49-84e0-c9bad488c8a4" />

### 🎯 Core Capabilities
- **AI-Powered Diagnostics** - Leverages Google Gemini 2.5 Flash for intelligent issue analysis
- **Multi-Modal Input** - Supports text, voice, screenshots, camera, and live video streaming
- **Automatic Ticket Generation** - Creates structured IT tickets with categorization and priority
- **Real-time Voice Recognition** - Speak your issues naturally with speech-to-text

### 🎨 User Experience
- **Google Material Design 3** - Beautiful, modern UI following Google's design language
- **Dark Mode Support** - Seamless light/dark theme switching
- **Responsive Layout** - Works perfectly on desktop, tablet, and mobile
- **Animated Gradients** - Premium Gemini-inspired visual effects

### 🏢 Enterprise Features
- **Conversation History** - Maintains context across multiple interactions
- **Session Management** - Track and manage support sessions
- **Ticket Export** - Export tickets for integration with ticketing systems
- **Escalation Workflow** - Built-in escalation pathways for complex issues

<img width="1722" height="803" alt="image" src="https://github.com/user-attachments/assets/33f306bf-c360-4355-bc02-2c497b3aa068" />
<img width="1722" height="803" alt="image" src="https://github.com/user-attachments/assets/f05ea7da-8f69-4a31-b520-ba8a79f961b8" />
<img width="1722" height="803" alt="image" src="https://github.com/user-attachments/assets/31ef2803-5d19-40d8-8e3d-aa058b8468fe" />
<img width="1722" height="803" alt="image" src="https://github.com/user-attachments/assets/73779a68-3fe4-4cc3-8dfa-1a35dd720af1" />

## 🎯 Usage

### Text Input
Simply type your IT issue in the chat input and press Enter or click the send button.

### Voice Input
Click the microphone button to activate voice recognition. Speak clearly and your words will be transcribed in real-time.

### Screenshot Capture
Click "Screenshot" to capture your current screen. The AI can analyze what you're seeing to provide contextual help.

### Camera Capture
Use "Camera" to take a photo of hardware issues, error messages on external displays, or equipment problems.

### Live Video Stream
Enable "Live Video" for real-time assistance. The AI can analyze frames from your video stream to provide continuous support.

<img width="1024" height="572" alt="image" src="https://github.com/user-attachments/assets/1b54093d-f89e-4f26-939e-97ac3a086e76" />

## 🔧 API Reference

### GeminiService

```typescript
// Get AI solution for an IT issue
const response = await geminiService.getSolution(
  issueText: string,
  imageBase64?: string
);

// Response structure
interface GeminiSolutionResponse {
  solution: string;
  ticket: Ticket;
  confidence: number;
  suggestedActions?: string[];
}
```

### Ticket Structure

```typescript
interface Ticket {
  id: string;           // Format: INC-XXXXXX
  title: string;
  description: string;
  category: 'Hardware' | 'Software' | 'Network' | 'Access' | 'Other';
  priority: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Progress' | 'Resolved';
  createdAt: Date;
  updatedAt: Date;
}
```

---

## 🎨 Theming

The application uses Google's Material Design 3 color system:

| Color | Light Mode | Dark Mode | Usage |
|-------|------------|-----------|-------|
| Primary | `#1a73e8` | `#8ab4f8` | Actions, links |
| Surface | `#ffffff` | `#1f1f1f` | Backgrounds |
| Error | `#d93025` | `#f28b82` | Error states |
| Success | `#1e8e3e` | `#81c995` | Success states |

---

## 🔒 Security

- API keys are stored in environment variables, never in source code
- `.env` files are gitignored by default
- All communication with Google APIs uses HTTPS
- No sensitive data is logged or persisted locally

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [Google Gemini AI](https://deepmind.google/technologies/gemini/) - For powering the AI capabilities
- [Angular](https://angular.io/) - For the robust frontend framework
- [Tailwind CSS](https://tailwindcss.com/) - For utility-first styling
- [Material Design](https://m3.material.io/) - For design guidelines

---

<div align="center">

**Built with ❤️ using Google Gemini AI**

</div>
