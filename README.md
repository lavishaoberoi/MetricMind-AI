# MetricMind — Enterprise AI Business Intelligence Assistant (Phase 1)

MetricMind is a privacy-first, full-stack Business Intelligence assistant that translates plain-English questions into read-only DuckDB SQL queries, generates interactive Plotly visualizations, detects statistical anomalies (`IsolationForest` + Z-score `> 2.5σ`), and formats every insight into **Observation → Root Cause Hypothesis → Recommended Action** executive cards.

## Architecture & Tech Stack

- **Frontend (`/frontend`)**: React, TypeScript, Vite, Tailwind CSS, Lucide Icons, Plotly.js
- **Backend (`/backend`)**: Python FastAPI, Pandas, DuckDB (in-memory SQL), Scikit-Learn, Unified LLM Router (`google-genai`, `openai`, local Ollama, and built-in deterministic local fallback)
- **Strict Zero-Row Exposure Firewall (`backend/privacy_guard.py`)**: Strips all raw dataset rows and PII before any LLM call—only column names, data types, cardinality, and aggregate summary stats are exposed.

## Quick Start

### Option 1: Using `start.sh` (Linux/macOS/Git Bash)
```bash
chmod +x start.sh
./start.sh
```

### Option 2: Manual Startup
1. **Backend**:
   ```bash
   cd backend
   python -m venv .venv
   # Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```
2. **Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173`.

## Running Tests
```bash
backend/.venv/Scripts/python -m pytest backend/tests -v
```
