// Subject-aware mock data. Replace this layer with the real backend later.
export const SUBJECTS = [
  { id: "dbms", course: "Course 4", name: "Database Management Systems", shortName: "DBMS" },
  { id: "english", course: "Course 4", name: "English", shortName: "English" }
];

export function findSampleSubject(name) {
  const normalized = name.trim().toLowerCase();
  return SUBJECTS.find((subject) =>
    [subject.name, subject.shortName].some((label) => label.toLowerCase() === normalized)
  );
}

export const SUBJECT_DATA = {
  dbms: {
files: [
    { id: 1, name: "DBMS_Unit1-3_Notes.pdf", size: "4.2 MB", kind: "notes", date: "12 Sep" },
    { id: 2, name: "DBMS_Handwritten_Class.pdf", size: "7.8 MB", kind: "notes", date: "12 Sep" },
    { id: 3, name: "DBMS_PYQ_2021-2024.pdf", size: "2.1 MB", kind: "pyq", date: "14 Sep" },
    { id: 4, name: "MidSem_PYQ_2023.pdf", size: "860 KB", kind: "pyq", date: "14 Sep" }
  ],

  topics: [
    { id: "norm", name: "Normalization", freq: 7, priority: "high",
      desc: "1NF to BCNF, functional dependencies and decomposition of relations.", done: true },
    { id: "sql", name: "SQL Queries", freq: 6, priority: "high",
      desc: "Joins, nested queries, aggregate functions and group-by clauses.", done: true },
    { id: "txn", name: "Transactions & ACID", freq: 4, priority: "medium",
      desc: "Atomicity, consistency, isolation, durability and transaction states.", done: false },
    { id: "idx", name: "Indexing", freq: 3, priority: "medium",
      desc: "B+ trees, dense vs sparse indexes and their effect on query cost.", done: false },
    { id: "er", name: "ER Modelling", freq: 2, priority: "low",
      desc: "Entities, relationships, cardinality and conversion to relational schema.", done: false },
    { id: "cc", name: "Concurrency Control", freq: 2, priority: "low",
      desc: "Locking protocols, deadlock handling and schedule serializability.", done: false }
  ],

  explanation: {
    simple:
      "Normalization is just tidying up your tables. If the same information keeps repeating in a table, you split that table into smaller ones so each fact is stored in exactly one place.",
    detailed:
      "A relation is normalized in stages. 1NF removes multi-valued attributes so every cell holds a single value. 2NF removes partial dependency, where a non-key attribute depends on only part of a composite key. 3NF removes transitive dependency, where a non-key attribute depends on another non-key attribute. BCNF tightens 3NF further: for every functional dependency X to Y, X must be a superkey. Each stage is reached by decomposing the relation while preserving the ability to rejoin it without losing information.",
    points: [
      "1NF: every attribute holds one atomic value",
      "2NF: no partial dependency on a composite key",
      "3NF: no transitive dependency between non-key attributes",
      "BCNF: the left side of every dependency is a superkey",
      "Decomposition must be lossless and should preserve dependencies"
    ],
    example:
      "STUDENT(roll, name, course, instructor) stores the instructor's name again for every student in that course. Because instructor depends on course, not on roll, the table breaks 3NF. Splitting it into STUDENT(roll, name, course) and COURSE(course, instructor) stores each instructor once.",
    pyq:
      "Appeared 7 times across the uploaded PYQ sets — most often as a 10-mark question asking you to normalize a given relation up to 3NF or BCNF and state the dependencies at each step."
  },

  lecture: {
    title: "Normalization, step by step",
    duration: 512,
    text: [
      "Let's understand normalization step by step. Before we touch any rule, ask yourself one question: is the same fact written in more than one row of my table? If the answer is yes, the table needs work.",
      "Start with first normal form. Every cell must hold a single value. A phone column holding two numbers separated by a comma breaks this rule, so we split it into separate rows.",
      "Now second normal form. This one only matters when your primary key is made of two or more columns. If some attribute depends on just one half of that key, pull it out into its own table.",
      "Third normal form deals with a chain. Roll number decides the course, and the course decides the instructor. So instructor depends on roll number only indirectly, through course. Break that chain into two tables.",
      "BCNF is a stricter version of third normal form. For every dependency you write down, the determinant on the left must be a superkey. If it isn't, decompose again.",
      "In your papers this topic is usually a ten mark question with a relation and a set of dependencies given. Write the dependencies, find the candidate keys, then justify each normal form in order. Do not skip the justification — that is where most marks are lost."
    ]
  },

  quiz: [
    { q: "A relation is in 1NF when:",
      o: ["Every attribute holds a single atomic value", "There is no transitive dependency",
          "Every determinant is a superkey", "There are no composite keys"],
      a: 0, why: "1NF only requires atomic values in every cell." },
    { q: "Partial dependency is removed in:",
      o: ["1NF", "2NF", "3NF", "BCNF"],
      a: 1, why: "2NF removes dependency of a non-key attribute on part of a composite key." },
    { q: "R(roll, course, instructor) where roll determines course and course determines instructor violates:",
      o: ["1NF", "2NF", "3NF", "No normal form"],
      a: 2, why: "instructor depends transitively on roll through course, which 3NF forbids." },
    { q: "BCNF requires that for every functional dependency X to Y:",
      o: ["Y must be atomic", "X must be a superkey", "Y must be a foreign key", "X must be a single attribute"],
      a: 1, why: "BCNF's condition is that the determinant X is a superkey." },
    { q: "A lossless decomposition guarantees that:",
      o: ["No table grows in size", "The original relation can be rebuilt by a join",
          "All dependencies are preserved", "Indexes stay valid"],
      a: 1, why: "Lossless means a natural join of the parts returns exactly the original relation." }
  ],

  progress: {
    overall: 62,
    quizAvg: 78,
    topicsDone: 2,
    topicsTotal: 6,
    lectures: 3,
    recent: [
      { t: "Normalization", s: 80, d: "18 Sep" },
      { t: "SQL Queries", s: 60, d: "17 Sep" },
      { t: "Normalization", s: 100, d: "15 Sep" },
      { t: "ER Modelling", s: 70, d: "13 Sep" },
      { t: "SQL Queries", s: 80, d: "11 Sep" }
    ],
    byTopic: [
      { t: "Normalization", s: 90 },
      { t: "SQL Queries", s: 70 },
      { t: "Transactions & ACID", s: 45 },
      { t: "Indexing", s: 0 },
      { t: "ER Modelling", s: 70 },
      { t: "Concurrency Control", s: 0 }
    ]
  },

  activity: [
    { a: "Quiz completed — Normalization", m: "Scored 8/10", d: "Today, 6:40 PM" },
    { a: "Audio lecture finished — SQL Queries", m: "9 min 12 s", d: "Yesterday" },
    { a: "PYQ set analysed", m: "4 papers, 26 topics detected", d: "14 Sep" },
    { a: "Notes uploaded", m: "DBMS_Unit1-3_Notes.pdf", d: "12 Sep" }
  ]
  },
  english: {
    files: [
      { id: "en1", name: "English_Unit1_Notes.pdf", size: "3.1 MB", kind: "notes", date: "12 Sep" },
      { id: "en2", name: "English_Literature_Notes.pdf", size: "2.6 MB", kind: "notes", date: "13 Sep" },
      { id: "en3", name: "English_PYQ_2021-2024.pdf", size: "1.8 MB", kind: "pyq", date: "14 Sep" }
    ],
    topics: [
      { id: "grammar", name: "Grammar & Usage", freq: 6, priority: "high", desc: "Tenses, sentence correction, active-passive voice and common usage.", done: true },
      { id: "writing", name: "Writing Skills", freq: 5, priority: "high", desc: "Formal letters, reports, essays and structured academic writing.", done: false },
      { id: "comprehension", name: "Reading Comprehension", freq: 4, priority: "medium", desc: "Finding main ideas, inference, tone and evidence from passages.", done: false },
      { id: "literature", name: "Literary Devices", freq: 3, priority: "medium", desc: "Figures of speech, imagery, symbolism and poetic devices.", done: false }
    ],
    explanation: {
      simple: "Writing a good answer is like arranging ideas in a clear order: understand the question, choose the main points, explain them simply, and finish with a clear conclusion.",
      detailed: "Strong academic writing uses a clear structure. Start with the purpose or main idea, develop it with relevant evidence and examples, and use transitions so each paragraph connects to the next. Grammar and word choice should support clarity rather than make the answer unnecessarily complex.",
      points: ["Understand the question first", "Use a clear introduction and structure", "Support points with relevant examples", "Use correct grammar and transitions", "End with a focused conclusion"],
      example: "For a short report, write the purpose first, explain the key findings in separate paragraphs, and close with the main conclusion or recommendation.",
      pyq: "Appeared repeatedly across the uploaded PYQ sets, especially in questions on writing skills, grammar and comprehension."
    },
    lecture: {
      title: "Writing skills, step by step",
      duration: 420,
      text: ["Let's make academic writing simple.", "First understand exactly what the question asks.", "Next make a quick structure with an introduction, key points and conclusion.", "Use short, clear sentences and connect ideas with transitions.", "Finally, check grammar, spelling and whether every point answers the question."]
    },
    quiz: [
      { q: "A clear academic answer should begin by:", o: ["Ignoring the question", "Understanding what the question asks", "Adding unrelated examples", "Writing the conclusion first"], a: 1, why: "Understanding the question keeps the answer relevant." },
      { q: "Which helps connect ideas between paragraphs?", o: ["Random facts", "Transitions", "Repeated sentences", "Only headings"], a: 1, why: "Transitions show the relationship between ideas." },
      { q: "A conclusion should mainly:", o: ["Introduce a new unrelated topic", "Restate every sentence", "Close the main argument clearly", "Add random quotations"], a: 2, why: "A conclusion brings the main discussion to a focused close." }
    ],
    progress: { overall: 48, quizAvg: 72, topicsDone: 1, topicsTotal: 4, lectures: 2,
      recent: [{t:"Grammar & Usage",s:75,d:"18 Sep"},{t:"Writing Skills",s:65,d:"16 Sep"},{t:"Grammar & Usage",s:80,d:"14 Sep"}],
      byTopic: [{t:"Grammar & Usage",s:80},{t:"Writing Skills",s:65},{t:"Reading Comprehension",s:45},{t:"Literary Devices",s:0}] },
    activity: [{a:"Quiz completed — Grammar & Usage",m:"Scored 8/10",d:"Today"},{a:"Notes uploaded",m:"English_Unit1_Notes.pdf",d:"13 Sep"}]
  }
};

export const MOCK = {
  student: { name: "Aarav Sharma", email: "aarav@college.edu", branch: "B.Tech CSE", semester: 5, subject: "Database Management Systems" },
  ...SUBJECT_DATA.dbms
};

export default MOCK;
