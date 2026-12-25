<div align="center">

# 🧠 MetricMind
### Privacy-First AI Business Intelligence Assistant

Turn natural language questions into verified SQL queries, interactive charts, ML anomaly alerts, and executive recommendations—powered by a **Zero-Row Exposure** privacy firewall.

<p>
  <img src="https://shields.io" alt="Python" />
  <img src="https://shields.io" alt="FastAPI" />
  <img src="https://shields.io" alt="React" />
  <img src="https://shields.io" alt="DuckDB" />
  <img src="https://shields.io" alt="Scikit-Learn" />
  <img src="https://shields.io" alt="Power BI" />
</p>

</div>

---

## 💡 Why MetricMind?

Most AI data tools require uploading raw company spreadsheets directly to external LLM APIs—creating serious compliance and hallucination risks. **MetricMind** strictly separates **AI reasoning** from **deterministic data execution**:

| Pillar | How MetricMind Solves It |
| :--- | :--- |
| 🔒 **Zero-Row Exposure Firewall** | Raw CSV/Excel rows and PII **never leave your local session**. Only sanitized schema metadata (`column_name`, `data_type`) and aggregate stats reach the LLM. |
| 🔀 **Hybrid AI Routing** | Supports **Google Gemini**, **OpenAI / Azure**, **Enterprise BYOK** (volatile session headers), **Air-Gapped Ollama**, and a zero-cost **Deterministic Local Fallback**. |
| ✅ **Verified Query Cache** | Approve trusted SQL outputs once with **Verify & Save Metric** to serve future identical queries in **`< 5ms`** with zero LLM latency or hallucination risk. |
| 📖 **Semantic Business Layer** | Define plain-English KPI rules (e.g., `Net Revenue = Revenue - Refunds`) that automatically inject into every generated SQL query. |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Frontend["🖥️ React + TypeScript Workspace"]
        UI["Analytics Notebook & Anomaly Monitor"]
    end

    subgraph Privacy["🔒 Privacy Guard"]
        PG["Schema-Only Sanitizer\n(Zero Raw Rows)"]
    end

    subgraph AI["🤖 Hybrid LLM Router"]
        LLM["Gemini / OpenAI (BYOK)\nOllama / Local Fallback"]
    end

    subgraph Engine["⚡ Deterministic Analytics Engine"]
        VC["Verified SQL Cache (< 5ms)"]
        DB["DuckDB In-Memory SQL\n(Read-Only + 3x Auto-Retry)"]
        ML["IsolationForest & Z-Score\nAnomaly Detection"]
    end

    UI -->|"Prompt + Schema"| PG
    PG -->|"Sanitized Metadata"| LLM
    LLM -->|"Read-Only SELECT SQL"| DB
    UI <-->|"Exact Match Check"| VC
    DB -->|"Computed Data + Charts"| UI
    ML -->|"Outlier Alerts (> 2.5σ)"| UI
```

---

## ✨ Core Features

### 🛡️ 1. Enterprise Privacy & Hybrid AI Controls
* **Live AI Payload Inspector:** Click the **`Zero-Row Exposure Active`** badge in the sidebar to inspect the exact JSON metadata transmitted to the LLM on any request.
* **Enterprise BYOK (Bring Your Own Key):** Corporate users can supply their own paid API keys via volatile `X-Custom-API-Key` session headers—never written to disk or backend logs.
* **Air-Gapped Deployment Ready:** Switch to local `http://localhost:11434` (`qwen2.5-coder` or `llama3.3`) for 100% offline execution.

### 💬 2. Conversational NL-to-SQL & Trust Layer
* **Self-Correcting SQL Engine:** Translates plain-English questions into read-only DuckDB queries with an automatic **3-attempt error recovery loop**.
* **Multi-Turn Drill-Down Memory:** Retains stateful context across the last 3 turns for natural follow-up filtering (*"Break that down by month"* → *"Exclude refunded orders"*).
* **Custom Business Glossary:** Store persistent KPI definitions (`backend/glossary.json`) so AI-generated queries always match company accounting standards.

### 📊 3. Automated EDA, Anomaly Detection & Power BI Sync
* **Dynamic KPI Profiling:** Automatically computes top KPIs, sparklines, correlations, and distributions upon uploading any `.csv` or `.xlsx` dataset.
* **Multivariate Outlier Detection:** Uses Scikit-Learn `IsolationForest` and rolling Z-scores (`> 2.5σ`) to surface hidden spikes and drops with one-click root-cause analysis.
* **Power BI Integration Hub:** Generates copy-ready **Power BI REST API** Python push scripts, translates glossary rules into **DAX measures**, and exports anomaly-tagged CSVs.

---

## 🚀 Quick Start

### Prerequisites
* **Python 3.11+**
* **Node.js 18+** & `npm`
* *(Optional)* A **Google Gemini API Key**, **OpenAI API Key**, or local **Ollama** instance

### 1. Clone the Repository
```bash
git clone https://github.com
cd metricmind
```

### 2. Configure Environment (Optional)
MetricMind works out of the box with its built-in deterministic local engine. To enable cloud LLM reasoning, create `backend/.env`:
```env
GEMINI_API_KEY=your_gemini_api_key_here
OPENAI_API_KEY=your_openai_api_key_here
OLLAMA_BASE_URL=http://localhost:11434
```

### 3. Launch Application

**Option A — Single-Command Startup:**
```bash
chmod +x start.sh
./start.sh
```

**Option B — Run Backend & Frontend Separately:**
```bash
# Terminal 1: FastAPI Backend
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

```bash
# Terminal 2: React Frontend
cd frontend
npm install
npm run dev
```

Visit **`http://localhost:5173`** in your browser. A 1,200-row sample business dataset loads automatically on startup, or you can drag and drop your own CSV/Excel file.

---

## 🧪 Running Tests

```bash
cd backend
pytest
```

---

## 📄 License

Distributed under the **MIT License**. Built for Data Analysts, Analytics Engineers, and AI Engineers.
