// Everything the website and the CV say about Trung lives here.
// After editing, run `npm run cv` to rebuild public/CV_Master.pdf from it.
//
// The CV prints the full `highlights` and `stack`. The website stays short: it
// shows each project's `brief` and, once it is opened, its `steps` and `tools`. The
// model beside a project acts out those steps (src/scene/stories.js), so change both.

export const PROFILE = {
  name: "Bui The Trung",
  jobTitle: "AI Engineer",
  employer: "FPT Software",
  location: "Cau Giay, Hanoi, Vietnam",
  email: "trune.naee@gmail.com",
  phoneDisplay: "(+84) 373 104 304",
  phoneHref: "tel:+84373104304",
  github: "https://github.com/Trungnef",
  linkedin: "https://www.linkedin.com/in/trune-nae-606128399/",
  siteUrl: "https://trungnef.github.io",
  siteLabel: "trungnef.github.io",
  cvPath: "/CV_Master.pdf",
  cvFileName: "Bui_The_Trung_AI_Engineer_CV.pdf",
  photo: "/portrait.webp",

  // Hero sentence on the website.
  intro: "I build LLM applications and keep multi-agent systems running in production.",

  // Opening paragraph of the CV.
  summary:
    "AI Engineer working on multi-agent platforms, retrieval-augmented generation (RAG), and LLM fine-tuning. Currently stabilizing an enterprise no-code agent platform at FPT Software; previously built systems for document QA, consistency checking, and administrative text generation at Aimesoft. First author of a 2026 paper on test-time scaling for reasoning in Vietnamese small language models.",
};

export const EXPERIENCE = [
  {
    company: "FPT Software",
    role: "AI Engineer",
    period: "Sep 2026 – Present",
    projects: [
      {
        id: "agent-platform",
        title: "Enterprise no-code AI agent platform",
        context:
          "LangGraph agent builder, deep-agent runtime with sub-agents, MCP connectors, and document-editing agents, served by FastAPI microservices on AWS EKS and Azure AKS. Team of four, focused on production stability.",
        brief: "I trace production bugs, fix them test-first, and check that answer quality does not drop.",
        tools: ["LangGraph", "MCP", "FastAPI", "Kubernetes", "Langfuse"],
        steps: [
          { title: "Trace", text: "Follow a failed run from agent to agent, to the spot where it broke." },
          { title: "Fix", text: "Write a test that fails first, then the fix that makes it pass." },
          { title: "Check", text: "Evaluate the agents again, so that no answer got worse." },
        ],
        highlights: [
          "Triage, reproduce, and fix production bugs across the agent runtime, LLM and MCP integrations, document processing, backend services (PostgreSQL, Redis), and the React frontend.",
          "Write a failing pytest regression test before every fix, attach reproduction evidence to each pull request, and review teammates’ PRs in a Git-flow workflow.",
          "Trace root causes with Langfuse and OpenTelemetry, and run DeepEval agent evaluations to confirm that fixes do not lower answer quality.",
          "Built an AI-assisted bug-fix workflow: coding agents (Claude Code, Codex) draft fixes for assigned issues and reviews of pull requests, with local pre-push gates before a human merges.",
        ],
        stack: [
          "Python",
          "FastAPI",
          "LangGraph",
          "deepagents",
          "MCP",
          "A2A",
          "Azure OpenAI",
          "Langfuse",
          "OpenTelemetry",
          "DeepEval",
          "PostgreSQL",
          "SQLAlchemy",
          "Alembic",
          "Redis",
          "React",
          "TypeScript",
          "Docker",
          "Kubernetes",
          "GitHub Actions",
        ],
      },
    ],
  },
  {
    company: "Aimesoft",
    role: "AI Engineer",
    location: "Hanoi",
    period: "Dec 2025 – Sep 2026",
    projects: [
      {
        id: "nttea",
        title: "NTTEA",
        subtitle: "Japanese administrative text generation",
        brief: "Fine-tuned Tsuzumi-28B to write Japanese administrative documents.",
        tools: ["LoRA", "PyTorch", "LlamaFactory"],
        steps: [
          { title: "Prepare", text: "Turn more than 120 Japanese government regulations into training data." },
          { title: "Fine-tune", text: "Slide small LoRA adapters into the model instead of retraining all of it." },
          { title: "Write", text: "Structured input goes in, a compliant document comes out." },
        ],
        highlights: [
          "Fine-tuned Tsuzumi-28B with LoRA on datasets derived from 120+ Japanese government regulations.",
          "Built the data preparation and fine-tuning pipelines, plus rewriting and generation workflows that turn structured inputs into compliant administrative documents.",
          "Supported model evaluation on the MT-Bench and JGLUE benchmarks.",
        ],
        stack: [
          "Python",
          "PyTorch",
          "Hugging Face",
          "LoRA",
          "LlamaFactory",
          "Tsuzumi-28B",
          "Azure",
          "Dify",
        ],
      },
      {
        id: "rakuyaku",
        title: "Rakuyaku",
        subtitle: "QC and consistency checking across PDFs",
        brief: "A RAG system that checks consistency across sets of PDFs.",
        tools: ["LlamaIndex", "Qdrant", "BM25"],
        steps: [
          { title: "Parse", text: "Read every PDF in the set and cut it into passages." },
          { title: "Search", text: "Look by keyword and by meaning, then merge both rankings." },
          { title: "Compare", text: "Lay matching passages side by side and point out what differs." },
        ],
        highlights: [
          "Built the AI backend services that check consistency across multi-document PDF collections.",
          "Implemented the RAG pipeline: PDF parsing, hybrid BM25 and vector retrieval, query fusion, and context filtering.",
          "Integrated Qdrant vector storage, Redis caching, and LLM response generation for document QA and review workflows.",
        ],
        stack: [
          "Python",
          "FastAPI",
          "LlamaIndex",
          "LlamaParse",
          "Azure OpenAI",
          "Qdrant",
          "Redis",
          "BM25",
          "Docker",
        ],
      },
      {
        id: "qa-assist",
        title: "QA Assist",
        subtitle: "Multi-turn question answering over documents",
        brief: "Answers questions about documents over many turns.",
        tools: ["Gemini API", "FastAPI"],
        steps: [
          { title: "Ask", text: "A question comes in about the uploaded documents." },
          { title: "Reuse", text: "Files that are already there are used again, not uploaded twice." },
          { title: "Answer", text: "Every answer builds on the turns before it." },
        ],
        highlights: [
          "Developed the LLM orchestration service behind document-based, multi-turn question answering.",
          "Implemented document reference management, file caching, and chat-history formatting so context carries across conversations.",
          "Reused valid AI file references instead of uploading again, and moved long-running upload and API operations to asynchronous processing.",
        ],
        stack: ["Python", "FastAPI", "Gemini API", "GenAI File API", "Amazon S3"],
      },
      {
        id: "linebot",
        title: "Linebot Meisei",
        subtitle: "Ordering bot in a LINE Mini App",
        brief: "An agent that takes product orders inside a LINE Mini App.",
        tools: ["LangChain", "LINE Messaging API"],
        steps: [
          { title: "Chat", text: "A customer writes in the LINE Mini App." },
          { title: "Look up", text: "The agent calls a tool to find the product." },
          { title: "Order", text: "It fills in the order and places it." },
        ],
        highlights: [
          "Built LangChain agents with tool calling for product inquiries and order placement.",
          "Developed backend services and product features for the ordering bot, which is integrated with a LINE Mini App.",
        ],
        stack: [
          "Python",
          "FastAPI",
          "LangChain",
          "LINE Messaging API",
          "LINE Mini App",
          "Docker",
        ],
      },
      {
        id: "aimedoc",
        title: "AimeDoc",
        subtitle: "Proposal generation",
        siteOnly: true, // left out of the PDF, as in the previous CV
        brief: "Turns requirement documents into proposal decks.",
        tools: [],
        steps: [
          { title: "Collect", text: "Requirements, specifications and reference material come in." },
          { title: "Present", text: "A PowerPoint proposal comes out." },
        ],
        highlights: [
          "Contributed to an internal product that turns requirement documents, specifications, and reference materials into PowerPoint proposal decks.",
        ],
        stack: [],
      },
    ],
  },
];

// The website shows short names; the CV spells these out for keyword search.
export const CV_LABELS = {
  LoRA: "LoRA (PEFT)",
  "Hugging Face": "Hugging Face Transformers",
  BM25: "BM25/vector hybrid search",
  "Gemini API": "Google Gemini API",
  Kubernetes: "Kubernetes (EKS, AKS)",
};

export const PUBLICATION = {
  title:
    "Bridging the Reasoning Gap in Vietnamese with Small Language Models via Test-Time Scaling",
  authors: ["Bui The Trung", "Do Minh Duc", "Nguyen Van Vinh", "Bui Nguyen Quoc Trinh"],
  venue: "STDJ",
  year: "2026",
  arxivId: "2604.17794",
  url: "https://arxiv.org/abs/2604.17794",
  brief: "Fine-tuning a 1.7B-parameter model raised its explanation quality by 77%.",
  highlights: [
    "Built Vi-S1K, a reasoning dataset for training, and Vi-Elementary-Bench, a benchmark for Vietnamese elementary mathematics.",
    "Supervised fine-tuning raised explanation quality by 77% on a 1.7B-parameter model.",
    "Found that chain-of-thought with self-consistency works better than ReAct prompting at this model size.",
  ],
};

export const RESEARCH = [
  {
    title: "Chain-of-thought techniques in large language models",
    organization: "Vietnam Japan University",
    period: "Feb 2025 – Jun 2025",
    highlights: [
      "Compared zero-shot, few-shot, CoT, self-consistency, and ReAct prompting on Vietnamese reasoning problems, using local and hosted LLMs.",
      "Measured accuracy and inference performance to weigh reasoning quality against cost and latency.",
    ],
  },
  {
    title: "Vietnamese language model on the Mamba-2 hybrid architecture",
    organization: "Vietnam Japan University",
    period: "Jul 2024 – Nov 2024",
    highlights: [
      "Developed a Vietnamese language model on the Mamba hybrid architecture, extending Falcon Mamba 7B for Vietnamese vocabulary and syntax.",
      "Evaluated long-context performance and presented the findings at academic and professional forums.",
    ],
  },
];

export const SKILLS = [
  {
    title: "Agents and LLM apps",
    items: [
      "LangGraph",
      "deepagents",
      "LangChain",
      "MCP",
      "A2A",
      "Azure OpenAI",
      "Gemini API",
      "Dify",
    ],
    cvItems: ["Multi-agent systems", "tool calling", "prompt engineering"],
  },
  {
    title: "Fine-tuning and NLP",
    items: ["LoRA", "PyTorch", "Hugging Face", "LlamaFactory"],
    cvItems: ["Machine learning", "deep learning", "NLP"],
  },
  {
    title: "Retrieval and data",
    items: ["RAG", "LlamaIndex", "LlamaParse", "Qdrant", "BM25", "PostgreSQL", "Redis"],
    cvItems: ["Semantic search", "document QA"],
  },
  {
    title: "Evaluation and tracing",
    items: ["DeepEval", "Langfuse", "OpenTelemetry", "pytest"],
  },
  {
    title: "Programming and backend",
    items: ["Python", "TypeScript", "FastAPI", "SQLAlchemy", "Alembic", "React"],
  },
  {
    title: "Cloud and delivery",
    items: ["Docker", "Kubernetes", "GitHub Actions", "Git", "AWS", "Azure", "GCP"],
  },
];

export const EDUCATION = {
  institution: "Vietnam Japan University (VJU), Vietnam National University, Hanoi",
  degree: "Bachelor of Computer Science and Engineering",
  period: "2021 – 2025",
  gpa: "3.61/4",
  coursework: [
    "Algorithms for Data Science",
    "Natural Language Processing",
    "Machine Learning",
    "Deep Learning",
    "Statistical Methods for Data Analysis",
  ],
};

// The website lists those marked `first` and folds the rest away.
export const HONORS = [
  { title: "Academic Encouragement Scholarship, VJU", period: "2021 – 2025", first: true },
  { title: "10th Youth Global Leadership Program, Seoul, Korea", period: "2024", first: true },
  {
    title: "Certificate of Commendation, Youth Union of Vietnam National University / VJU",
    period: "2024",
  },
  {
    title:
      "Encouragement Award, Path of Light VII, contest on Marxism-Leninism, Ho Chi Minh Thought, and Party History",
    period: "2024",
    siteOnly: true, // left out of the PDF, as in the previous CV
  },
  { title: "Outstanding Young Face of VJU", period: "2023", first: true },
  { title: "Toshiba Scholarship", period: "2023", first: true },
  {
    title:
      "Second Place, Law Propagation Contest “Gender Equality Through the Lens of Students”",
    period: "2023",
  },
  { title: "BIDV Scholarship", period: "2021" },
];

export const CERTIFICATIONS = [{ title: "IELTS 6.5", period: "2025" }];

export const SOCIAL_LINKS = [
  { name: "Email", value: PROFILE.email, url: `mailto:${PROFILE.email}` },
  { name: "Phone", value: PROFILE.phoneDisplay, url: PROFILE.phoneHref },
  { name: "LinkedIn", value: "trune-nae-606128399", url: PROFILE.linkedin },
  { name: "GitHub", value: "Trungnef", url: PROFILE.github },
];
