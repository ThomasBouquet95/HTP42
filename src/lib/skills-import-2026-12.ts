// One-off import of member skills (December 2026), from the network skills
// spreadsheet: member code -> up to five skills. Applied once through
// /api/admin/members/import-skills; safe to delete with that route afterwards.
export const SKILLS_IMPORT: Record<string, string[]> = {
  "BOUPA1": [
    "Life sciences enterprise architecture",
    "Clinical development IT strategy",
    "Data governance & management",
    "Program direction & governance",
    "Clinical data platforms (Data42)"
  ],
  "NOUTA1": [
    "Talent acquisition & recruitment",
    "Consultant onboarding coordination",
    "Candidate & talent assessment",
    "Career & talent management strategy",
    "Training program design & delivery"
  ],
  "CONMA1": [
    "OpenStudyBuilder architecture & development",
    "Knowledge graphs & data modelling",
    "Graph-based data science",
    "Open-source software development",
    "Data & project architecture"
  ],
  "EICGA1": [
    "Data strategy & governance",
    "AI & advanced analytics",
    "Data anonymization & AI Act compliance",
    "Healthcare informatics & data platforms",
    "Digital transformation leadership"
  ],
  "DIBLI1": [
    "Data strategy & management",
    "Biostatistics & bioinformatics",
    "Machine learning & AI",
    "Big data analytics",
    "Clinical trial monitoring"
  ],
  "BORCH1": [
    "Digital health & clinical innovation",
    "Clinical development strategy",
    "Decentralized clinical trials (DCT)",
    "SaMD & digital therapeutics",
    "GxP regulatory compliance"
  ],
  "BOIFR1": [
    "Digital R&D strategy",
    "In-silico clinical trials & modeling",
    "Pharma partnerships & alliances",
    "Fundraising & deal structuring",
    "Corporate strategy & governance"
  ],
  "MEYMA1": [
    "Pharmaceutical engineering & operations",
    "Site transformation (CDO to CDMO)",
    "Large-scale CapEx project delivery",
    "Global engineering & procurement",
    "Strategic outsourcing & cost reduction"
  ],
  "PREMI1": [
    "Fractional CTO / CPO",
    "R&D IT strategy & operating model",
    "AI-driven translational research platforms",
    "Agile product leadership",
    "SaMD & regulatory compliance"
  ],
  "OUGRA1": [
    "Operational excellence & program management",
    "Digital transformation & IT strategy",
    "Procurement & supply chain",
    "Leadership & team development",
    "Mental health innovation"
  ],
  "PEBLA1": [
    "Project & program management",
    "Strategy & governance",
    "Change management & transformation",
    "Digital transformation programs",
    "Multicultural team management"
  ],
  "IVEAN1": [
    "Biotech & pharma strategy",
    "Cross-functional R&D leadership",
    "IP & regulatory strategy",
    "Start-up development & fundraising",
    "Global health policy & partnerships"
  ],
  "SHAFA1": [
    "Pharma / CDMO business development",
    "Strategic alliance management",
    "Drug development & regulatory risk",
    "CDMO strategy & supply chain",
    "Agile project management"
  ],
  "MATNU1": [
    "Tableau development & data visualization",
    "Dashboard design & visual analysis",
    "Requirements elicitation & data modelling",
    "SQL (Snowflake, Oracle, PostgreSQL)",
    "OpenStudyBuilder consulting & reporting"
  ],
  "FIOPA1": [
    "Clinical data platform architecture",
    "AWS, Databricks & SAS platforms",
    "Program management (PMP)",
    "Cloud transformation & digital innovation",
    "Vendor selection & solution implementation"
  ],
  "POUHO1": [
    "Enterprise architecture & IT strategy",
    "Systems design & integration",
    "Architecture governance & standards",
    "Digital transformation programs",
    "Software development leadership"
  ],
  "RAMSA1": [
    "Technical product management",
    "Scalable software architecture (APIs)",
    "Full-stack development (Angular, Node, Python)",
    "Cloud & DevOps (AWS, Docker)",
    "Financial systems architecture"
  ],
  "KHAAR1": [
    "Data & AI solution architecture",
    "Cloud data platforms (AWS, Databricks, Snowflake)",
    "GenAI & semantic layer design",
    "Data governance & privacy",
    "Commercial analytics & MarTech"
  ],
  "ROUST1": [
    "Digital health strategy & leadership",
    "Design thinking & patient-centric design",
    "Clinical data management",
    "Clinical systems integration (CTMS, EHR)",
    "Clinical outsourcing strategy"
  ],
  "RADAN1": [
    "Digital health strategy & innovation",
    "AI & data-driven health solutions",
    "Agile product development",
    "Regulatory compliance & SaMD",
    "Strategic partnerships & ecosystems"
  ],
  "HEICH1": [
    "Healthcare AI strategy",
    "Digital health transformation",
    "Venture capital & startup advisory",
    "Product & go-to-market strategy",
    "Strategic partnerships & ecosystems"
  ],
  "WASMA1": [
    "Life sciences legal & compliance",
    "Clinical trials legal advisory",
    "Data privacy & regulatory compliance",
    "Contract negotiation & management",
    "AI & digital law"
  ],
  "OAKED1": [
    "Genomic technologies & bioinformatics",
    "AI & machine learning applications",
    "Database management & integration",
    "Cloud computing & data storage",
    "Scientific programming & scripting"
  ],
  "CUBJE1": [
    "RWD/RWE study design (OMOP)",
    "Clinical trial management (CDISC)",
    "Regulatory compliance (ICH-GCP, GDPR)",
    "Data strategy, RBQM & IQRM",
    "Go-to-market strategy & fundraising"
  ],
  "TAHSK1": [
    "LLM fine-tuning & RAG",
    "Python, R & SQL programming",
    "Databricks, AWS & Docker",
    "CDISC SDTM & ADaM programming",
    "GxP-compliant clinical programming"
  ],
  "KLISO1": [
    "Biostatistics & clinical data analysis",
    "Drug development & clinical trial strategy",
    "Regulatory submissions (FDA, EMA, PMDA)",
    "Digital product management & data platforms",
    "Agile development & transformation"
  ],
  "HALST1": [
    "Data & AI strategy and use cases",
    "Data & AI governance (EU AI Act)",
    "Data products & data contracts",
    "Azure Databricks adoption",
    "Agent-based GenAI solutions"
  ],
  "GENER1": [
    "Clinical data science & biostatistics",
    "Digital health & AI strategy",
    "Adaptive trial design & innovation",
    "Clinical & regulatory development",
    "Global team leadership"
  ],
  "SABNA1": [
    "CDISC standards (SDTM, Define-XML)",
    "Clinical data management",
    "MedDRA & WHO Drug coding",
    "FDA submission & SDTM validation",
    "CDISC training & knowledge transfer"
  ],
  "KRAAG1": [
    "Clinical imaging & trial support",
    "Imaging modalities & DICOM standards",
    "Radiomics & AI",
    "Multi-modal imaging integration",
    "Imaging regulatory compliance"
  ],
  "KIMGW1": [
    "Data science & bioinformatics",
    "Data-driven decision making",
    "Strategic problem solving",
    "Clinical data science",
    "Scripting & automation (PowerShell)"
  ],
  "BARPH1": [
    "Statistical programming (SAS, R, Python)",
    "CDISC SDTM, ADaM & TFLs",
    "Regulatory submissions (ISS/ISE, P21)",
    "Clinical trial automation & open source",
    "Process optimization & quality oversight"
  ],
  "NGUAN1": [
    "Full-stack development (Python, Vue.js)",
    "Software architecture & REST APIs",
    "DevOps & CI/CD (Docker, GitLab)",
    "Cloud platforms (AWS, Azure)",
    "Open-source software architecture"
  ],
  "ROSJU1": [
    "Machine learning & predictive modeling",
    "Graph data science (Neo4j)",
    "Python, R, SQL & Spark",
    "Big data platforms (Cloudera, Kafka)",
    "RESTful API development"
  ],
  "LEVYA1": [
    "Clinical data management",
    "CDISC SDTM & ADaM, Pinnacle 21",
    "EDC tools (Medidata Rave, Inform)",
    "SAS programming & JReview",
    "Oncology, neurology & cardiology studies"
  ],
  "VUILLA1": [
    "Data science & machine learning",
    "NLP, LLM & RAG",
    "Graph analytics (Neo4j, Cypher)",
    "Python, R & Spark",
    "Research leadership & scientific publishing"
  ],
  "DEDNI1": [
    "CDISC standards (SDTM, CDASH, ADaM, USDM)",
    "SEND & device data standards",
    "SAS, Pinnacle21 & CDISC CORE",
    "Program direction (PRINCE2)",
    "Data standards governance"
  ],
  "STEED1": [
    "CDISC standards (USDM, SDTM, ADaM, ARS)",
    "Metadata-driven automation & tooling",
    "SAS & R programming",
    "Standards development & governance",
    "Team leadership & training"
  ],
  "GAMVI1": [
    "AI strategy & data governance",
    "Real-world evidence & HEOR",
    "Pragmatic & decentralized trials",
    "Biostatistics & advanced analytics",
    "Clinical development digital transformation"
  ],
  "JULHE1": [
    "Clinical drug development strategy",
    "Rare diseases & IND/PoC strategy",
    "Portfolio prioritization & resource planning",
    "Due diligence & alliance management",
    "Cross-functional team leadership"
  ],
  "DURSE1": [
    "Medical & clinical affairs leadership",
    "Clinical trial management (Phase II-IV)",
    "Medical & regulatory strategy (MDR)",
    "CRO coordination & vendor management",
    "Scientific & medical writing"
  ],
  "OSUTI1": [
    "Solution architecture on AWS",
    "OpenStudyBuilder deployment architecture",
    "API & MCP layer design",
    "Clinical development engineering (ex-Pfizer)",
    "Enterprise architecture & innovation strategy"
  ],
  "RANPA1": [
    "Data & cloud strategy advisory",
    "Cloud architecture (ex-Accenture DACH lead)",
    "Enterprise data & analytics platforms",
    "Pharma data platform migration (Bayer, Roche)",
    "Risk & finance analytics (IBM Cognos)"
  ],
  "AHEAO1": [
    "Portfolio & program management (PMO)",
    "Portfolio automation & reporting tools",
    "Portfolio governance & operating model",
    "Adoption measurement & feedback loops",
    "Stakeholder alignment & communication toolkits"
  ],
  "GOOBA1": [
    "Research & discovery domain architecture",
    "Research informatics (ELN, LIMS)",
    "Scientific data architecture (FAIR, ALCOA+)",
    "Agentic AI for drug discovery",
    "Architecture decision records & governance"
  ],
  "EVENI1": [
    "Enterprise & domain technology architecture",
    "G&A and commercialization architecture",
    "CRM strategy (Salesforce, Veeva, Dynamics)",
    "Commerce & CX platform architecture",
    "Cloud-native delivery on Azure"
  ],
  "SAISA1": [
    "Supply chain solution architecture",
    "Supply chain planning (Oracle Fusion, Anaplan)",
    "GxP pharmaceutical supply chain",
    "Manufacturing & distribution systems",
    "Applied AI for supply chain"
  ],
  "ROLAR1": [
    "Enterprise data & AI strategy",
    "Data mesh & data-as-a-product",
    "Data product operating models",
    "GenAI & agentic AI enablement",
    "TechOps & Quality data leadership"
  ],
  "PARJA1": [
    "Enterprise AI platform leadership",
    "MLOps & LLMOps frameworks",
    "AI platform strategy & roadmap",
    "Agentic AI & enterprise AI tools",
    "AI security, compliance & ethics"
  ],
  "UPAAN1": [
    "Product ownership & backlog management",
    "Citizen development portal",
    "Center of Excellence leadership"
  ],
  "HILBL1": [
    "Enterprise data platform architecture",
    "Data mesh & data product architecture",
    "Snowflake, Databricks & Azure",
    "Infrastructure as code (Terraform)",
    "Platform identity & access (RBAC)"
  ],
  "WILCH1": [
    "Stress science subject matter expertise",
    "Evidence-based wellbeing insights",
    "Scientific presentations & knowledge sharing"
  ],
  "REISH1": [
    "Data, analytics & AI leadership",
    "Data & AI strategy and roadmaps",
    "Data & AI operating model design",
    "G&A / Finance analytics (Novartis)",
    "Enterprise data platforms (AWS, Databricks, Qlik)"
  ],
  "SRUMA1": [
    "DataOps platform design & governance",
    "Python development & team leadership",
    "Data pipelines (Airflow, Celery, RabbitMQ)",
    "Docker, Kubernetes & ArgoCD",
    "AWS cloud data engineering"
  ],
  "RUBAL1": [
    "Back-end development & integration",
    "CI/CD pipelines (TeamCity, Octopus Deploy)",
    "Neo4j graph database consulting",
    "AWS infrastructure integration",
    "OpenStudyBuilder implementation support"
  ],
  "FOLTO1": [
    "Technology in clinical development",
    "Clinical operations & reporting",
    "Pharmacokinetics & pharmacodynamics",
    "Pharma leadership (20 years Novo Nordisk)"
  ]
};
