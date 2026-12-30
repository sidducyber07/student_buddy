import type { ChapterItem, SubjectItem } from '../types/prepcard';

export type InbuiltSubjectCategory =
  | 'Sciences'
  | 'Computer Science'
  | 'Mathematics'
  | 'Commerce'
  | 'Humanities'
  | 'Engineering'
  | 'Competitive';

export interface InbuiltSubjectTemplate {
  templateId: string;
  category: InbuiltSubjectCategory;
  name: string;
  code: string;
  maxMarks: number;
  durationMinutes: number;
  description: string;
  units: Array<{
    title: string;
    topics: string[];
  }>;
}

export const INBUILT_SUBJECT_CATEGORIES: Array<'All' | InbuiltSubjectCategory> = [
  'All',
  'Sciences',
  'Mathematics',
  'Computer Science',
  'Engineering',
  'Commerce',
  'Humanities',
  'Competitive',
];

export const INBUILT_SUBJECT_CATALOG: InbuiltSubjectTemplate[] = [
  {
    templateId: 'physics-core',
    category: 'Sciences',
    name: 'Physics',
    code: 'PHY-101',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Mechanics, electromagnetism, optics, and modern physics.',
    units: [
      {
        title: 'Mechanics & Laws of Motion',
        topics: ['Kinematics in 1D & 2D', 'Newton’s Laws & Friction', 'Work, Energy & Power', 'Rotational Motion'],
      },
      {
        title: 'Electrostatics & Capacitance',
        topics: ['Coulomb’s Law & Electric Field', 'Gauss’s Law Applications', 'Electric Potential', 'Dielectrics & Capacitors'],
      },
      {
        title: 'Magnetism & Electromagnetic Induction',
        topics: ['Biot–Savart & Ampère’s Law', 'Lorentz Force', 'Faraday’s Law & Lenz’s Law', 'AC Circuits & Resonance'],
      },
      {
        title: 'Optics & Modern Physics',
        topics: ['Ray Optics & Lenses', 'Wave Interference & Diffraction', 'Photoelectric Effect', 'Nuclear Structure'],
      },
    ],
  },
  {
    templateId: 'chemistry-core',
    category: 'Sciences',
    name: 'Chemistry',
    code: 'CHE-101',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Physical, organic, and inorganic chemistry fundamentals.',
    units: [
      {
        title: 'Atomic Structure & Bonding',
        topics: ['Quantum Numbers & Orbitals', 'Periodic Trends', 'VSEPR & Hybridization', 'Molecular Orbital Theory'],
      },
      {
        title: 'Chemical Thermodynamics & Kinetics',
        topics: ['Enthalpy & Entropy', 'Gibbs Free Energy', 'Rate Laws & Order of Reaction', 'Arrhenius Equation'],
      },
      {
        title: 'Electrochemistry & Equilibrium',
        topics: ['Nernst Equation', 'Electrochemical Cells', 'Acid–Base Equilibrium', 'Buffer Solutions'],
      },
      {
        title: 'Organic Functional Groups',
        topics: ['Hydrocarbons & Isomerism', 'Alcohols, Phenols & Ethers', 'Aldehydes & Ketones', 'Amines & Biomolecules'],
      },
    ],
  },
  {
    templateId: 'biology-core',
    category: 'Sciences',
    name: 'Biology',
    code: 'BIO-101',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Cell biology, genetics, physiology, and ecology.',
    units: [
      {
        title: 'Cell Structure & Function',
        topics: ['Prokaryotic vs Eukaryotic Cells', 'Cell Organelles', 'Mitosis & Meiosis', 'Biomolecules & Enzymes'],
      },
      {
        title: 'Genetics & Molecular Biology',
        topics: ['Mendelian Inheritance', 'DNA Replication', 'Transcription & Translation', 'Biotechnology & PCR'],
      },
      {
        title: 'Human Physiology',
        topics: ['Digestion & Respiration', 'Circulatory System', 'Neural Control', 'Endocrine Regulation'],
      },
      {
        title: 'Ecology & Evolution',
        topics: ['Ecosystem Energy Flow', 'Biodiversity Conservation', 'Natural Selection', 'Population Ecology'],
      },
    ],
  },
  {
    templateId: 'mathematics-core',
    category: 'Mathematics',
    name: 'Mathematics',
    code: 'MATH-101',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Calculus, linear algebra, probability, and differential equations.',
    units: [
      {
        title: 'Differential Calculus',
        topics: ['Limits & Continuity', 'Differentiation Rules', 'Maxima & Minima', 'Mean Value Theorem'],
      },
      {
        title: 'Integral Calculus & ODEs',
        topics: ['Definite & Indefinite Integrals', 'Area Under Curves', 'First-Order Differential Equations', 'Second-Order Linear ODEs'],
      },
      {
        title: 'Matrices & Linear Algebra',
        topics: ['Determinants & Inverses', 'Rank & Linear Systems', 'Eigenvalues & Eigenvectors', 'Vector Spaces'],
      },
      {
        title: 'Probability & Statistics',
        topics: ['Conditional Probability & Bayes Theorem', 'Random Variables', 'Binomial & Normal Distributions', 'Mean & Variance'],
      },
    ],
  },
  {
    templateId: 'discrete-math',
    category: 'Mathematics',
    name: 'Discrete Mathematics',
    code: 'MATH-204',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Logic, set theory, combinatorics, and graph theory.',
    units: [
      {
        title: 'Propositional & Predicate Logic',
        topics: ['Truth Tables & Equivalences', 'Quantifiers', 'Rules of Inference', 'Proof Techniques'],
      },
      {
        title: 'Sets, Relations & Functions',
        topics: ['Set Operations', 'Equivalence Relations', 'Partial Orders & Hasse Diagrams', 'Bijections & Inverse Functions'],
      },
      {
        title: 'Combinatorics & Recurrence',
        topics: ['Permutations & Combinations', 'Pigeonhole Principle', 'Inclusion–Exclusion', 'Recurrence Relations'],
      },
      {
        title: 'Graph Theory & Trees',
        topics: ['Graph Representations', 'Euler & Hamilton Paths', 'Planar Graphs & Coloring', 'Spanning Trees'],
      },
    ],
  },
  {
    templateId: 'cs-dsa',
    category: 'Computer Science',
    name: 'Data Structures & Algorithms',
    code: 'CS-201',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Linear structures, trees, graphs, sorting, and dynamic programming.',
    units: [
      {
        title: 'Linear Data Structures',
        topics: ['Asymptotic Complexity', 'Arrays & Linked Lists', 'Stacks & Queues', 'Hash Tables'],
      },
      {
        title: 'Trees & Heaps',
        topics: ['Binary Trees & Traversals', 'Binary Search Trees', 'AVL Balancing', 'Priority Queues & Heaps'],
      },
      {
        title: 'Graph Algorithms',
        topics: ['BFS & DFS', 'Topological Sort', 'Dijkstra’s Shortest Path', 'Minimum Spanning Trees'],
      },
      {
        title: 'Algorithm Design Paradigms',
        topics: ['Divide & Conquer', 'Sorting Algorithms', 'Greedy Strategy', 'Dynamic Programming'],
      },
    ],
  },
  {
    templateId: 'cs-os',
    category: 'Computer Science',
    name: 'Operating Systems',
    code: 'CS-202',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Processes, scheduling, concurrency, memory, and file systems.',
    units: [
      {
        title: 'Processes & CPU Scheduling',
        topics: ['Process States & PCB', 'Threads & Context Switching', 'FCFS, SJF & Round Robin', 'Multilevel Queues'],
      },
      {
        title: 'Synchronization & Deadlocks',
        topics: ['Critical Section Problem', 'Mutexes & Semaphores', 'Deadlock Prevention', 'Banker’s Algorithm'],
      },
      {
        title: 'Memory Management',
        topics: ['Contiguous Allocation', 'Paging & TLB', 'Virtual Memory & Page Faults', 'Page Replacement Policies'],
      },
      {
        title: 'File Systems & Storage',
        topics: ['File Allocation Methods', 'Directory Structures', 'Disk Scheduling', 'I/O & Security Basics'],
      },
    ],
  },
  {
    templateId: 'cs-dbms',
    category: 'Computer Science',
    name: 'Database Management Systems',
    code: 'CS-203',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'ER modeling, SQL, normalization, transactions, and indexing.',
    units: [
      {
        title: 'Relational Model & ER Design',
        topics: ['ER Diagrams & Cardinality', 'Keys & Constraints', 'Relational Algebra', 'Schema Mapping'],
      },
      {
        title: 'SQL & Query Processing',
        topics: ['DDL & DML Queries', 'Joins & Subqueries', 'Aggregation & Views', 'Query Optimization Basics'],
      },
      {
        title: 'Normalization & Functional Dependencies',
        topics: ['Functional Dependencies', '1NF, 2NF & 3NF', 'BCNF', 'Lossless Decomposition'],
      },
      {
        title: 'Transactions & Indexing',
        topics: ['ACID Properties', 'Concurrency & Two-Phase Locking', 'B+ Tree Indexing', 'Crash Recovery'],
      },
    ],
  },
  {
    templateId: 'cs-networks',
    category: 'Computer Science',
    name: 'Computer Networks',
    code: 'CS-204',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'OSI/TCP-IP layers, routing, transport protocols, and network security.',
    units: [
      {
        title: 'Physical & Data Link Layers',
        topics: ['OSI & TCP/IP Models', 'Error Detection & CRC', 'Flow Control & ARQ', 'MAC Protocols & Ethernet'],
      },
      {
        title: 'Network Layer & Routing',
        topics: ['IPv4 Subnetting & CIDR', 'IPv6 Overview', 'Distance Vector & Link State', 'OSPF & BGP Basics'],
      },
      {
        title: 'Transport Layer',
        topics: ['TCP vs UDP', 'Three-Way Handshake', 'Congestion Control', 'Flow Control Windows'],
      },
      {
        title: 'Application Layer & Security',
        topics: ['DNS, HTTP & HTTPS', 'SMTP & FTP', 'Symmetric & Asymmetric Crypto', 'TLS & Firewalls'],
      },
    ],
  },
  {
    templateId: 'eng-circuits',
    category: 'Engineering',
    name: 'Electrical Circuits',
    code: 'EE-101',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Network theorems, transient analysis, AC phasors, and two-port networks.',
    units: [
      {
        title: 'DC Circuits & Theorems',
        topics: ['Ohm’s & Kirchhoff’s Laws', 'Nodal & Mesh Analysis', 'Thevenin & Norton Theorems', 'Superposition Theorem'],
      },
      {
        title: 'Transient Analysis',
        topics: ['RC & RL Step Response', 'RLC Damped Circuits', 'Initial & Final Conditions', 'Laplace Domain Analysis'],
      },
      {
        title: 'Sinusoidal Steady State',
        topics: ['Phasors & Impedance', 'Real, Reactive & Apparent Power', 'Power Factor Correction', 'Three-Phase Systems'],
      },
      {
        title: 'Two-Port Networks & Filters',
        topics: ['Z, Y & ABCD Parameters', 'Series & Parallel Resonance', 'Passive RC/RL Filters', 'Bode Plots Basics'],
      },
    ],
  },
  {
    templateId: 'comm-economics',
    category: 'Commerce',
    name: 'Economics',
    code: 'ECON-101',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Microeconomics, market structures, macroeconomics, and fiscal policy.',
    units: [
      {
        title: 'Demand, Supply & Elasticity',
        topics: ['Law of Demand & Supply', 'Price & Income Elasticity', 'Consumer Surplus', 'Utility & Indifference Curves'],
      },
      {
        title: 'Production & Market Structures',
        topics: ['Cost & Revenue Curves', 'Perfect Competition', 'Monopoly & Price Discrimination', 'Oligopoly Basics'],
      },
      {
        title: 'Macroeconomics & National Income',
        topics: ['GDP, GNP & Measurement', 'Inflation & Price Indices', 'Money & Banking', 'Aggregate Demand & Supply'],
      },
      {
        title: 'Fiscal Policy & Trade',
        topics: ['Government Budget & Deficit', 'Monetary Policy Tools', 'Balance of Payments', 'Exchange Rates'],
      },
    ],
  },
  {
    templateId: 'comm-accountancy',
    category: 'Commerce',
    name: 'Accountancy',
    code: 'ACC-101',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Accounting principles, journal entries, financial statements, and ratios.',
    units: [
      {
        title: 'Accounting Foundations',
        topics: ['GAAP & Accounting Equation', 'Journal & Ledger Posting', 'Trial Balance', 'Bank Reconciliation'],
      },
      {
        title: 'Depreciation & Adjustments',
        topics: ['Straight-Line vs WDV', 'Provisions & Reserves', 'Accruals & Prepayments', 'Rectification of Errors'],
      },
      {
        title: 'Financial Statements',
        topics: ['Trading & Profit & Loss Account', 'Balance Sheet Structure', 'Cash Flow Statement', 'Inventory Valuation'],
      },
      {
        title: 'Ratio Analysis & Corporate Accounts',
        topics: ['Liquidity & Solvency Ratios', 'Profitability Ratios', 'Issue of Shares & Debentures', 'Partnership Basics'],
      },
    ],
  },
  {
    templateId: 'hum-english',
    category: 'Humanities',
    name: 'English Literature & Composition',
    code: 'ENG-101',
    maxMarks: 100,
    durationMinutes: 180,
    description: 'Reading comprehension, critical essays, grammar, and literary analysis.',
    units: [
      {
        title: 'Reading & Comprehension',
        topics: ['Main Idea & Inference', 'Tone & Rhetoric', 'Summary Writing', 'Unseen Passages'],
      },
      {
        title: 'Writing & Composition',
        topics: ['Argumentative Essays', 'Analytical Reports', 'Formal Letters & Proposals', 'Coherence & Style'],
      },
      {
        title: 'Grammar & Language',
        topics: ['Tenses & Voice', 'Clauses & Sentence Structure', 'Punctuation & Editing', 'Vocabulary in Context'],
      },
      {
        title: 'Literary Analysis',
        topics: ['Poetry Devices & Imagery', 'Character & Theme Analysis', 'Narrative Structure', 'Drama & Dialogue'],
      },
    ],
  },
  {
    templateId: 'comp-quant',
    category: 'Competitive',
    name: 'Quantitative Aptitude & Reasoning',
    code: 'APT-101',
    maxMarks: 100,
    durationMinutes: 120,
    description: 'Arithmetic, algebra, data interpretation, and logical reasoning.',
    units: [
      {
        title: 'Number System & Arithmetic',
        topics: ['Percentages & Ratios', 'Profit, Loss & Interest', 'Time, Speed & Distance', 'Time & Work'],
      },
      {
        title: 'Algebra & Geometry',
        topics: ['Linear & Quadratic Equations', 'Progressions & Series', 'Lines, Angles & Triangles', 'Mensuration'],
      },
      {
        title: 'Logical Reasoning',
        topics: ['Syllogisms & Deductions', 'Blood Relations & Direction', 'Seating Arrangements', 'Coding–Decoding'],
      },
      {
        title: 'Data Interpretation',
        topics: ['Bar & Line Charts', 'Pie Charts & Tables', 'Caselets & Approximation', 'Data Sufficiency'],
      },
    ],
  },
];

export function instantiateInbuiltSubject(
  template: InbuiltSubjectTemplate,
  options?: { examDate?: string; includeStarterChapters?: boolean; idSuffix?: string }
): { subject: SubjectItem; chapters: ChapterItem[] } {
  const stamp = options?.idSuffix || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const subjectId = `subj_${template.templateId}_${stamp}`.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);

  const subject: SubjectItem = {
    id: subjectId,
    name: template.name.slice(0, 120),
    code: template.code.slice(0, 40),
    examDate: options?.examDate || '',
    maxMarks: Math.max(1, Math.min(1000, template.maxMarks)),
    durationMinutes: Math.max(5, Math.min(600, template.durationMinutes)),
  };

  const includeChapters = options?.includeStarterChapters !== false;
  const chapters: ChapterItem[] = includeChapters
    ? template.units.slice(0, 20).map((unit, uIdx) => ({
        id: `ch_${template.templateId}_${uIdx + 1}_${stamp}`.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100),
        subjectId,
        unitNumber: uIdx + 1,
        title: unit.title.slice(0, 180),
        topics: unit.topics.slice(0, 40).map((title, tIdx) => ({
          id: `top_${uIdx + 1}_${tIdx + 1}_${stamp}`.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80),
          title: title.slice(0, 140),
          completed: false,
        })),
      }))
    : [];

  return { subject, chapters };
}
