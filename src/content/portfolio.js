/* ─── Site content ───────────────────────────────────────────────────────────
   The one source of truth for everything the site says. The page, the 3D
   desk, its terminal and the JARVIS guide (including /api/guide on the
   server) all read this file, so keep it plain data: no JSX, no browser APIs.
   `**text**` marks the emphasis the résumé bolds; it renders as a highlight.

   To add a project, append an entry to PROJECTS. It shows up on the page, as a
   corkboard card, ~/projects/<id>.md in the terminal and in JARVIS's answers. */

export const PROFILE = {
  name: 'Sarthak Gupta',
  headline: 'Dreamer. Thinker. Builder.',
  email: 'sarthakgupta1703@gmail.com',
  linkedin: 'https://www.linkedin.com/in/sarthak-gupta17/',
  linkedinLabel: 'linkedin.com/in/sarthak-gupta17',
  github: 'https://github.com/sgupta1703',
  githubUser: 'sgupta1703',
  location: 'Gainesville, FL',
  resume: '/Sarthak_Gupta_Resume.pdf',
  resumeUpdated: 'Oct 2026', // update alongside the PDF
};

export const EDUCATION = {
  school: 'University of Florida',
  degree: 'B.S./M.S. Computer Science',
  program: 'combined B.S./M.S. Computer Science program',
  minor: 'Economics',
  year: 'junior',
  period: 'Aug 2024 – Dec 2028',
  location: 'Gainesville, FL',
  coursework: [
    'Data Structures & Algorithms',
    'Operating Systems',
    'Computer Organization',
    'Database Systems',
    'Linear Algebra',
    'Advanced Data Structures',
    'Algorithm Abstraction and Design',
  ],
};

export const ABOUT = {
  lead: `I’m a ${EDUCATION.year} at the ${EDUCATION.school} in the ${EDUCATION.program}, with a minor in ${EDUCATION.minor}.`,
  body: 'I build AI that has to hold up outside a notebook: on-device pipelines on Snapdragon at Qualcomm, LLM agents for wireless research at UF’s EdgeAI Lab, generative video on a supercomputer for the U.S. Air Force, and robotics software at UF’s Machine Intelligence Lab. I also co-founded Lingua, an AI-powered LMS that’s live in Florida schools.',
  offClock: 'When I’m not building, you’ll find me on the tennis or pickleball court.',
  // Shorter intros the page can use instead of lead + body (see src/site/style.js, `intro`).
  line: 'Computer science at the University of Florida. Co-founder of Lingua, previously at Qualcomm.',
  short: `I’m a ${EDUCATION.year} at the ${EDUCATION.school} in the ${EDUCATION.program}. I co-founded Lingua, an AI-powered LMS that’s live in Florida schools.`,
};

/* The home page when the site is split into pages (src/site/style.js, `pages`):
   short lines, each an array of segments. `href` links out, `to` opens one
   of the site's pages (work, projects, more), `i` is italic. null is a gap.
   The lines before the first gap are also on the link preview image: after
   changing them, run `node scripts/og-image.mjs`. */
export const HOME = {
  lines: [
    [{ t: 'Co-founder @ ' }, { t: 'Lingua', href: 'https://linguaclassroom.com' }, { t: '.' }],
    [{ t: 'CS + Econ @ ' }, { t: 'University of Florida', href: 'https://www.ufl.edu' }, { t: ' ’28.' }],
    [{ t: 'Prev @ ' }, { t: 'Qualcomm', href: 'https://www.qualcomm.com' }, { t: '.' }],
    null,
    [{ t: 'Researching LLM agents for wireless systems at UF’s EdgeAI Lab.' }],
    [{ t: 'Previously robotics software for an autonomous submarine.' }],
    null,
    [{ t: 'Check out my ' }, { t: 'work', to: 'work' }, { t: ' and ' }, { t: 'projects', to: 'projects' }, { t: '!' }],
  ],
};

/* The film on the home page, after its opening (src/site/film). Each entry is a
   scene: `id` is the job it's about, `stats` which of that job's stats it shows,
   and `shows` describes the pictures for anyone who can't see them.
   `message` is what the voice says in the Qualcomm scene: [text, role], where a
   role is the part's place in the calendar event it becomes. */
export const SCENES = [
  { scene: 'lingua', id: 'lingua', stats: [0, 1], shows: 'Lingua’s quetzal flies in, weaves between cards from the product (a voice recording, a live call, a graded rubric, a corrected sentence) and hovers beside the name. As it leaves, one of the cards spins round, and its back is a Snapdragon chip.' },
  {
    scene: 'qualcomm', id: 'qualcomm',
    message: [['Lunch', 'title'], ['Thursday', 'day'], ['at'], ['noon', 'time'], ['?', 'tight'], ['Let’s'], ['do'], ['the taco place on Fifth', 'place'], ['this'], ['time.']],
    shows: 'The chip lands on a circuit board. A voice message plays, and its waveform runs down the copper into the chip. The lid lifts off, the bars rise out of the silicon and turn into words, and the words that matter land in a calendar: Thursday, noon, lunch, the taco place on Fifth.',
  },
  { scene: 'verg', id: 'verg', stats: [1, 0], shows: 'A wall of two hundred screens, all static. One by one they tune in, some to a classroom of cadets, until together they show a single summer sky with four jets crossing from screen to screen.' },
  { scene: 'mil', id: 'mil', stats: [0, 1, 2], shows: 'A small orange submarine comes out of blue water and holds over the sand. Four sonar beams reach down from it, and rings spread where they land.' },
  { scene: 'edgeai', id: 'edgeai', shows: 'Rings of signal spread across a wall from a radio with two antennas. It arrives as a white drawing; a line of light goes up it and leaves the real circuit board behind.' },
  { scene: 'fci', id: 'fci', stats: [0, 1], shows: 'A storm of flyers, forms and pages circles a blue room and files itself into a wooden drawer of index cards. One card comes back up and turns over; what’s written on its back is how this page ends.' },
];

export const CONTACT = {
  title: 'Let’s build something together.',
  blurb: 'Open to collaborations and interesting projects.',
};

export const EXPERIENCE = [
  {
    id: 'qualcomm',
    shape: 'chip',
    org: 'Qualcomm',
    role: 'AI Software Engineering Intern',
    period: 'May 2026 – Aug 2026',
    location: 'San Diego, CA',
    headline: 'On-device AI that never leaves the phone.',
    bullets: [
      'Developed an **on-device AI pipeline** for **voice and image** processing that runs entirely on **Snapdragon** chips.',
      'Enabled use cases such as extracting meeting details (date, time, location) from a voice message in any messaging app and adding the event to the user’s calendar automatically, **without data leaving the device**.',
    ],
    stack: ['On-device AI', 'Snapdragon', 'Voice', 'Vision'],
  },
  {
    id: 'lingua',
    shape: 'product',
    org: 'Lingua',
    url: 'https://linguaclassroom.com',
    urlLabel: 'linguaclassroom.com',
    role: 'Co-Founder & Lead Engineer',
    period: 'Jan 2026 – Present',
    location: 'Gainesville, FL',
    headline: 'Reinventing the world language classroom workflow.',
    bullets: [
      'Shipped an AI-powered LMS for K-12 world language teachers (**Next.js**, **Node.js**, **PostgreSQL**), live in Florida schools with **400+ users** and **3,000+ submissions**; led **FERPA/COPPA** compliance and cleared a school’s full technology and data-privacy review.',
      'Built **Deo**, a teacher-facing AI agent running a bounded **tool-calling loop** over **20+ tools**, with confirmation before any significant action and all-or-nothing creates, cutting setup from about 25 minutes to **under 90 seconds**.',
      'Validated AI output in code before it reaches students: server checks enforce structure and vocabulary coverage, a legibility check gates handwritten work, and scores are computed from per-turn model labels.',
      'Engineered the **Canvas LMS** integration on **LTI 1.3** (OIDC login, JWT verification, nonce replay protection, AGS grade passback) and moved tenant isolation into **Postgres Row-Level Security** with **40+ policies** over a 31-table schema.',
    ],
    stats: [
      { value: 400, suffix: '+', label: 'users' },
      { value: 3000, suffix: '+', label: 'submissions' },
      { text: '25m → 90s', label: 'course setup' },
      { value: 40, suffix: '+', label: 'RLS policies' },
    ],
    stack: ['Next.js', 'Node.js', 'PostgreSQL', 'LTI 1.3', 'Canvas LMS'],
  },
  {
    id: 'fci',
    shape: 'database',
    org: 'Florida Community Innovation Foundation',
    orgShort: 'FCI @ UF',
    role: 'AI Software Developer',
    period: 'Oct 2025 – May 2026',
    location: 'Gainesville, FL',
    headline: 'Agents that turn the messy web into a directory.',
    bullets: [
      'Designed and deployed **LangChain**-based **agentic pipelines** (**OpenAI APIs**, Python) that autonomously extract, validate, and structure nonprofit and government service data from unstructured web sources.',
      'Built scraping and data-cleaning pipelines for **5,000+ resource listings**, improving data coverage by **35%**.',
    ],
    stats: [
      { value: 5000, suffix: '+', label: 'resource listings' },
      { value: 35, suffix: '%', label: 'more coverage' },
    ],
    stack: ['LangChain', 'OpenAI API', 'Python', 'Scraping'],
  },
  {
    id: 'edgeai',
    shape: 'wave',
    org: 'EdgeAI Lab @ University of Florida',
    orgShort: 'EdgeAI Lab',
    role: 'Undergraduate Student Researcher',
    period: 'Aug 2026 – Present',
    location: 'Gainesville, FL',
    headline: 'Testing AI-designed radios on real hardware.',
    bullets: [
      'Researching a **hardware-in-the-loop (HIL)** extension of NVIDIA’s **AI Telco Engineer**, an LLM-agent framework that designs wireless communication protocols in **Sionna** simulation, so candidate designs are evaluated on real radio hardware.',
      'Validating that the HIL testbed performs as expected by benchmarking hardware results against simulated-channel baselines.',
    ],
    stack: ['LLM agents', 'Sionna', 'Hardware-in-the-loop', 'Wireless'],
  },
  {
    id: 'verg',
    shape: 'film',
    org: 'Virtual Experiences Research Group @ UF',
    orgShort: 'VERG Lab',
    role: 'Undergraduate Student Researcher',
    period: 'May 2025 – Present',
    location: 'Gainesville, FL',
    headline: 'Generative video for Air Force cadet training.',
    bullets: [
      'Developing an end-to-end **AI video generation pipeline** in **ComfyUI** for the **U.S. Air Force**, producing cadet training content on sexual assault prevention.',
      'Scaled the pipeline on **HiPerGator HPC** using **multi-node Slurm** jobs and parallelized **CUDA** workflows, processing **500 GB** of raw video/image data to generate **200 training videos** with automated text, voice, and visual effects.',
      'Co-authored an oral presentation at UF’s **Digital Health Symposium** (Feb 2026): “Leveraging generative AI’s ability to adapt sexual assault prevention training for Air Force Cadets: Establishing proof of concept.”',
    ],
    stats: [
      { value: 500, suffix: ' GB', label: 'raw video & images' },
      { value: 200, label: 'training videos' },
    ],
    stack: ['ComfyUI', 'HiPerGator', 'Slurm', 'CUDA'],
  },
  {
    id: 'mil',
    shape: 'arm',
    org: 'Machine Intelligence Lab @ UF',
    orgShort: 'Machine Intelligence Lab',
    role: 'Robotics Software Engineer',
    period: 'Jan 2025 – May 2026',
    location: 'Gainesville, FL',
    headline: 'Software for an autonomous submarine.',
    bullets: [
      'Developed a C++ **Gazebo** plugin in the **ROS2 control** framework for the SubjuGator 9 submarine’s gripper, integrating JointController and JointTrajectoryController for **2-DOF** velocity and position control.',
      'Integrated a Water Linked **Doppler Velocity Log (DVL)** in C++, Python, and Bash on Linux, raising the localization update rate to **10 Hz** and cutting drift from **12 m/hr to 4 m/hr** in sea trials.',
      'Advanced SubjuGator 9 to the **RoboSub 2025 semifinals**, placing **12th of 55** international teams.',
    ],
    stats: [
      { value: 10, suffix: ' Hz', label: 'localization' },
      { text: '12 → 4', label: 'drift, m/hr' },
      { text: '12th / 55', label: 'RoboSub 2025' },
    ],
    stack: ['C++', 'ROS2', 'Gazebo', 'Python', 'Linux'],
  },
];

export const PROJECTS = [
  {
    id: 'epoch',
    name: 'Epoch',
    period: '2025 – Present',
    stack: ['React', 'Node.js', 'Express', 'Supabase', 'PostgreSQL', 'Gemini 2.5 Flash'],
    desc: 'Full-stack AI history education platform with role-based middleware, Supabase auth, multi-stage inference grading, and AI-generated learning content.',
    bullets: [
      '15+ Express route modules with teacher/student middleware and PostgreSQL jsonb units, quizzes, notes, timelines, and glossaries.',
      'Classroom assistant with structured function calling, plus a multi-stage pipeline grading free-text answers at 25-point resolution.',
    ],
  },
  {
    id: 'jarvis',
    name: 'JARVIS',
    period: '2025 – Present',
    stack: ['Python', 'Gemini 2.5 Flash', 'Whisper', 'openWakeWord', 'Kokoro ONNX', 'PyQt6', 'Chrome MV3'],
    desc: 'Local, always-on voice assistant: a multi-threaded daemon pipeline, a bounded tool-use orchestrator over 30+ tools, and a two-tier memory system.',
    bullets: [
      'Wake word → Whisper → Gemini → Kokoro TTS, with workers for Gmail push, notifications, screen watching, and a Chrome MV3 bridge.',
      'Two-stage confirmation for destructive operations and a direct-route fast path that bypasses the LLM.',
    ],
  },
  {
    id: 'dreammaker',
    name: 'DreamMaker',
    period: 'Mar – Apr 2026',
    award: '1st Place',
    stack: ['Python', 'OpenClaw', 'LangChain', 'Prompt engineering'],
    desc: '1st place at the Vobile Innovation Challenge × IGNITE: a multi-stage prompt-chaining pipeline that generates coherent two-minute AI video for Vobile’s DreamMaker platform.',
    bullets: [
      'Generates, evaluates, and refines creative concepts, held consistent with JSON-mode schemas and few-shot exemplars.',
      'Sliding-window visual grounding: 5-second segments, each re-anchored on the previous clip’s keyframe to stop cross-segment hallucination.',
    ],
  },
  {
    id: 'audionomous',
    name: 'Audionomous',
    period: 'Oct – Nov 2025',
    stack: ['Python', 'OpenCV', 'MediaPipe', 'PyCAW', 'Arduino'],
    desc: 'Real-time vision-to-audio system that adjusts headphone volume from facial motion cues at 30 FPS, with ~95% detection stability under 200 ms latency.',
    bullets: [
      'MediaPipe FaceMesh (468 landmarks) with EMA temporal filtering.',
      'Serial pipeline with framing and checksum validation; multi-threaded PyCAW volume ramping.',
    ],
  },
  {
    id: 'playcast',
    name: 'PlayCast',
    period: 'Sep – Dec 2025',
    stack: ['React Native', 'Node.js', 'FFmpeg', 'Gemini API', 'Firebase'],
    desc: 'Cross-platform app delivering TikTok-style highlight reels from live sports, using SportsRadar timestamps and Gemini to score clips automatically.',
    bullets: [
      'Live-to-highlight FFmpeg pipeline with automated clip trimming.',
      'REST backend with range-enabled media streaming; Firestore for personalization.',
    ],
  },
  {
    id: 'faro',
    name: 'Faro',
    period: 'Jan 2026',
    stack: ['React', 'Node.js', 'Express', 'Cohere', 'Yelp API', 'Leaflet', 'OSRM'],
    desc: 'Itinerary engine that turns a natural-language mood into a structured, map-rendered local plan with live routing and resilient multi-API orchestration.',
    bullets: [
      'Semantic tag generation and AI itinerary synthesis with structured JSON validation.',
      'Leaflet map with OSRM polyline routing and lifecycle-safe reflows.',
    ],
  },
  {
    id: 'one',
    name: 'One',
    period: 'Feb 2026',
    stack: ['React Native', 'Expo', 'TypeScript', 'Node.js', 'Cohere'],
    desc: 'Self-development app with category-based daily tasks and a conversational AI coach, backed by a Cohere-powered Node/Express API.',
    bullets: [
      'Category task feed with search and rapid task injection.',
      'AI coach with contextual guidance and session continuity.',
    ],
  },
];

export const AWARDS = [
  {
    title: '1st Place',
    event: 'Vobile Innovation Challenge × IGNITE',
    date: 'Apr 2026',
    note: 'DreamMaker: prompt-chained, keyframe-grounded AI video.',
  },
  {
    title: 'Regional Winner',
    event: 'ITServe Synergy Startup Cube Pitch Competition',
    date: '2026',
    note: 'Pitched Lingua.',
  },
  {
    title: 'Semifinalist · 12th of 55',
    event: 'RoboSub 2025',
    date: '2025',
    note: 'SubjuGator 9 with UF’s Machine Intelligence Lab.',
  },
  {
    title: 'Oral presentation',
    event: 'UF Digital Health Symposium',
    date: 'Feb 2026',
    note: 'Co-author: generative AI for Air Force cadet training.',
  },
];

export const CERTS = [
  { name: 'AWS Certified AI Practitioner', provider: 'Amazon Web Services' },
  { name: 'Fundamentals of Deep Learning', provider: 'NVIDIA DLI' },
  { name: 'Building Transformer-Based NLP Applications', provider: 'NVIDIA DLI' },
];

export const SKILLS = [
  { group: 'Languages', items: ['Python', 'C++', 'TypeScript', 'JavaScript', 'Java', 'SQL', 'Bash'] },
  { group: 'AI / ML', items: ['PyTorch', 'TensorFlow', 'LangChain', 'OpenAI API', 'CUDA', 'ComfyUI', 'OpenCV'] },
  { group: 'Systems & Robotics', items: ['Linux', 'Slurm (HPC)', 'ROS2', 'Gazebo', 'NVIDIA Isaac Sim', 'Git'] },
  { group: 'Web & Data', items: ['Next.js', 'React', 'React Native', 'Node.js', 'Express.js', 'FastAPI', 'PostgreSQL', 'MongoDB', 'Firebase'] },
];
