# Real-Time-Collaborative-Code-Editor
Real-time collaborative code editor with multi-language Docker-based code execution, WebSockets, Redis, code playback and time travel.

Overview
The project combines a browser-based code editor with WebSocket communication and a Redis-backed execution pipeline. Users can join a coding room, exchange editor updates and submit programs for execution in Docker containers. Session-level snapshots provide a foundation for reviewing earlier edits and replaying coding activity.

The repository is organized as an npm workspaces monorepo, with Turborepo coordinating development and build tasks across the frontend, API, WebSocket server and execution worker.
Features
Capability	Description
Collaborative editing	Room-based exchange of code, input and language updates over WebSockets.
Editor experience	React interface using Monaco Editor in the editor page.
Multi-language execution	Worker handlers for JavaScript, Python, C++, Java, Rust and Go.
Asynchronous processing	Redis list queue decouples submissions from execution.
Execution results	Redis Pub/Sub delivers results to the WebSocket service.
Playback and time travel	Client-side snapshot history, timeline navigation and playback controls.
Containerized execution	Per-submission Docker containers with CPU, memory and process limits.


Project status: Local startup has been achieved. End-to-end verification of every language and collaboration feature is ongoing. History is session-level; durable storage and complete cross-client history synchronization are not established.

Architecture
```mermaid
flowchart TD
    A[Browser / React + Monaco] -->|HTTP POST /submit| B[Express API :3000]
    A <-->|WebSocket messages| C[WebSocket server :5000]
    B -->|LPUSH problems| D[(Redis :6379)]
    D -->|BRPOP problems| E[Execution worker]
    E -->|Run program| F[Docker container]
    F -->|Output or error| E
    E -->|Publish room result| D
    D -->|Pub/Sub result| C
```
Execution flow
1. The frontend submits source code, language, room ID and standard input to the Express API.
2. The API adds the submission to the Redis problems queue.
3. A worker consumes the submission, prepares temporary source and input files, and invokes the appropriate Docker runtime.
4. The worker publishes the result to a Redis channel associated with the room.
5. The WebSocket server receives the result and forwards it to connected clients.
Collaboration messages travel through the WebSocket server separately from the execution queue.
Technology stack
Layer	Technologies
Frontend	React, TypeScript, Vite, Monaco Editor, Recoil, Tailwind CSS
API	Node.js, Express.js
Real-time communication	Native WebSockets (ws)
Messaging	Redis lists and Pub/Sub
Execution	Node.js worker, Docker
Build tooling	npm workspaces, Turborepo, TypeScript
Version control	Git, GitHub


Project structure
Real-Time-Collaborative-Code-Editor/
├── apps/
│   ├── frontend/           # React editor and playback interface
│   ├── express-server/     # Submission API
│   ├── websocket-server/   # Room communication and results
│   └── worker/             # Queue consumer and Docker execution
├── packages/
│   ├── eslint-config/      # Shared lint configuration
│   └── typescript-config/  # Shared TypeScript configuration
├── docker-compose.yml      # Redis service
├── package.json            # Workspace scripts
├── turbo.json              # Build orchestration
└── README.md


Getting started
Prerequisites
- Git
- Node.js (repository declares >=18; Node.js 22 recommended for local setup)
- npm (repository declares npm 10.8.1)
- Docker Desktop or Docker Engine with Docker Compose and Linux container support
- Internet access for npm dependencies and initial Docker image pulls
1. Clone and install
git clone https://github.com/repakulatharun/Real-Time-Collaborative-Code-Editor.git
cd Real-Time-Collaborative-Code-Editor
npm install
2. Start Docker and Redis
Start Docker Desktop first if using Windows or macOS.
1) docker ps --->
2) docker compose up -d ---->
3) docker exec redis-cache redis-cli ping
Expected Redis response: PONG.
3. Build and launch
npm run build --->
npm run dev
Open http://localhost:5173 or the frontend URL printed in the terminal. Keep the development terminal running.
Service	Local port
Frontend (Vite default)	5173
Express API	3000
WebSocket server	5000
Redis	6379
Worker	Background process


The Compose file starts Redis only; the workspace development command starts the application services. Docker runtime images may download on first execution.
Daily startup
From the repository root, with Docker running:
docker compose up -d
docker exec redis-cache redis-cli ping
npm run build
npm run dev
Shutdown
Press Ctrl+C in the development terminal, then run:
docker compose stop
Usage
1. Open the frontend and enter a coding room.
2. Select a language, enter a small trusted program and submit it for execution.
3. Inspect the output panel. The first run may take longer while Docker downloads an image.
4. Open another browser window and join the same room to test synchronization.
5. Make several edits and explore the history and playback controls.
Example program
console.log("Hello, collaborative coding!");
Expected output: Hello, collaborative coding!
Execution runtimes
Language	Docker image configured in worker
JavaScript	node:18
Python	python:3.9
C++	gcc:11
Java	openjdk:17
Rust	rust:latest
Go	golang:1.18


These are source-configured runtimes, not a claim that every image or language has passed current testing.
API reference
POST /submit
{
  "code": "console.log('Hello World');",
  "language": "javascript",
  "roomId": "demo-room",
  "input": ""
}
The API acknowledges successful queue insertion with HTTP 200. Execution output is delivered asynchronously through the WebSocket service, rather than returned directly in the HTTP response.
Troubleshooting
Problem	Check
Docker daemon unavailable	Start Docker Desktop and run docker ps.
Redis connection failure	Run docker compose up -d and verify PONG.
Dependency installation error	Check Node/npm versions and workspace manifests; avoid forced dependency upgrades.
Missing editor dependency	Verify the frontend manifest includes @monaco-editor/react; the editor imports it.
Port already in use	Stop the conflicting process or update the corresponding service configuration.
Execution fails	Check worker logs, Docker image availability and bind-mount permissions.
Collaboration fails	Check WebSocket connectivity and use the same room ID.


Security and limitations
This is a local development project, not a hardened public code-execution service. Run only trusted code on a trusted machine. Container resource limits alone do not provide a complete security boundary. Do not expose the current API, Redis or execution worker publicly.

The current implementation uses room-based broadcasts rather than a verified conflict-free editing algorithm. Client-side history retains up to 100 snapshots; persistence across sessions is not implemented in the reviewed source. Production deployment requires stronger isolation, authentication, validation, timeouts, network restrictions and abuse controls.
Roadmap
- [ ] Verify clean-clone installation and all language runtimes
- [ ] Add automated API and collaboration tests
- [ ] Improve cross-client history synchronization and durable storage
- [ ] Add robust conflict handling and reconnection behavior
- [ ] Add execution timeouts, stronger sandboxing and rate limiting
- [ ] Externalize service URLs and production configuration
- [ ] Add CI build checks and deployment documentation
- [ ] Publish a verified demo video and screenshots
Development workflow
git status
git diff
git add <changed-file>
git commit -m "Describe the actual change"
git push
Keep secrets, dependencies, build output and temporary execution files out of version control.
Maintainer
Repakula Tharun · GitHub profile

Original source attribution and license notices, where applicable, should be retained. This README does not grant a new license or assert exclusive authorship of the original source.
