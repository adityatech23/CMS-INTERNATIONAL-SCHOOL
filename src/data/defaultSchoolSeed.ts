import { DEFAULT_SCHOOL_ID } from '../lib/firebase';
import {
  AcademicClass,
  AcademicProgram,
  AcademicSession,
  AcademicYear,
  Achievement,
  AdmissionSettings,
  AttendanceSettings,
  Facility,
  FeeCategory,
  FeeDiscount,
  GalleryCategory,
  GalleryItem,
  HomepageSettings,
  ManagementMember,
  NewsArticle,
  Notice,
  NotificationPreference,
  PaymentSettings,
  PublicDocument,
  SchoolClass,
  SchoolEvent,
  SchoolMessage,
  SchoolSection,
  SchoolSettings,
  SeoMetadata,
  SubjectItem,
  WebsitePage,
  WebsiteSection,
} from '../types/cms';

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolId: DEFAULT_SCHOOL_ID,
  schoolName: 'Alderbrook International Academy',
  shortName: 'AIA',
  tagline: 'Cultivating Curiosity, Rigor, and Character Across K–12',
  logoUrl: '',
  faviconUrl: '',
  description:
    'Alderbrook International Academy is an accredited K-12 institution dedicated to academic rigor, character formation, modern laboratories, and holistic student development.',
  establishedYear: 1998,
  board: 'CBSE & Cambridge Assessment',
  affiliationCode: 'AIA-2026-K12',
  currentAcademicYear: '2026-2027',
  address: '140 Alderbrook Campus Road, Knowledge Park, New Delhi 110075',
  phone: '+91 11 4082 6500',
  email: 'admissions@alderbrookacademy.edu.in',
  officeHours: 'Monday – Saturday, 8:00 AM – 4:00 PM',
  whatsappNumber: '+91 98100 40826',
  googleMapsUrl: '',
  facebookUrl: '',
  instagramUrl: '',
  youtubeUrl: '',
  linkedinUrl: '',
  websiteTitle: 'Alderbrook International Academy — Excellence in K-12 Education',
  footerSummary:
    'An accredited K-12 learning community combining inquiry-led scholarship, ethical leadership, and modern campus infrastructure.',
  copyrightText: '© 2026 Alderbrook International Academy. All rights reserved.',
  admissionAnnouncement:
    'Admissions Open for Academic Session 2026–2027 (Nursery to Grade XI). Limited seats available.',
  primaryCtaText: 'Apply for Admission',
  primaryCtaLink: '/admission-application',
  maintenanceMode: false,
  primaryColor: '#162C4E',
  secondaryColor: '#9A6B2F',
  themeMode: 'editorial-ivory',
  privacyPolicyText:
    'Alderbrook International Academy collects student and guardian information solely for academic administration, admissions processing, attendance communication, and regulatory compliance. Confidential records are encrypted and never shared with unauthorized third parties.',
  termsText:
    'Use of the school website, admissions portal, and parent/teacher portals is governed by institutional academic policies, fee schedules, and the student code of conduct.',
};

export const DEFAULT_HOMEPAGE_SETTINGS: HomepageSettings = {
  schoolId: DEFAULT_SCHOOL_ID,
  heroSlides: [
    {
      id: 'slide-1',
      badge: 'Academic Session 2026–2027',
      heading: 'Where Intellectual Curiosity Meets Character Formation',
      description:
        'A purposeful K–12 learning community preparing thoughtful scholars, compassionate leaders, and resilient problem-solvers.',
      imageUrl: '/src/assets/images/hero_school_campus_1796715013121.jpg',
      ctaText: 'Explore Admissions',
      ctaLink: '/admissions',
      secondaryCtaText: 'Academic Overview',
      secondaryCtaLink: '/academics',
      active: true,
    },
    {
      id: 'slide-2',
      badge: 'Modern STEM & Research Labs',
      heading: 'Inquiry-Driven Laboratories & Discovery Spaces',
      description:
        'Dedicated Physics, Chemistry, Biology, and Robotics studios empowering hands-on experimentation from Primary through Senior Secondary.',
      imageUrl: '/src/assets/images/facility_science_lab_1796715010791.jpg',
      ctaText: 'View Campus Facilities',
      ctaLink: '/facilities',
      secondaryCtaText: 'Schedule a Visit',
      secondaryCtaLink: '/contact',
      active: true,
    },
  ],
  introTitle: 'A Tradition of Academic Excellence Since 1998',
  introSummary:
    'At Alderbrook International Academy, small seminar-style classes, mentored research projects, and vibrant co-curricular life work together so every child builds deep foundational mastery.',
  introPhilosophy:
    'We pair structured CBSE & international pedagogy with individualized faculty mentorship, ensuring students grow in intellect, ethics, and civic responsibility.',
  whyChooseCards: [
    {
      id: 'why-1',
      title: '14:1 Student–Faculty Ratio',
      description:
        'Dedicated mentors track every learner’s academic progress, curiosity, and emotional wellbeing.',
      iconName: 'GraduationCap',
      displayOrder: 1,
    },
    {
      id: 'why-2',
      title: 'Purpose-Built Campus',
      description:
        'Spacious smart classrooms, science laboratories, library commons, and championship sports grounds.',
      iconName: 'Building2',
      displayOrder: 2,
    },
    {
      id: 'why-3',
      title: 'Concept-First Curriculum',
      description:
        'Balanced emphasis on analytical mathematics, bilingual fluency, humanities, and applied sciences.',
      iconName: 'BookOpenCheck',
      displayOrder: 3,
    },
    {
      id: 'why-4',
      title: 'Digital Parent & Teacher Portals',
      description:
        'Transparent daily attendance, homework worksheets, fee receipts, and direct faculty communication.',
      iconName: 'MonitorPlay',
      displayOrder: 4,
    },
  ],
  admissionCtaHeadline: 'Begin Your Child’s Journey at Alderbrook',
  admissionCtaSubtext:
    'Submit an online admission enquiry or complete the full application for the 2026–2027 academic session.',
  testimonials: [
    {
      id: 'test-1',
      parentName: 'Dr. Meera Kulkarni',
      studentClass: 'Parent of Aarav (Grade VIII)',
      quote:
        'The teachers genuinely know each student’s strengths. Aarav’s confidence in science and public speaking has grown remarkably over three years.',
      approved: true,
    },
    {
      id: 'test-2',
      parentName: 'Rajeshwar Menon',
      studentClass: 'Parent of Ananya (Grade XI)',
      quote:
        'From transparent communication in the Parent Portal to rigorous board preparation, Alderbrook maintains calm, high standards.',
      approved: true,
    },
  ],
};

export const DEFAULT_SCHOOL_MESSAGES: SchoolMessage[] = [
  {
    id: 'msg-overview',
    schoolId: DEFAULT_SCHOOL_ID,
    type: 'overview',
    title: 'About Alderbrook International Academy',
    content:
      'Founded in 1998, Alderbrook International Academy has grown into a premier K–12 institution recognized for disciplined scholarship, compassionate mentorship, and modern campus infrastructure.',
    secondaryContent:
      'Spread across a green 12-acre campus, our school nurtures learners from Nursery through Grade XII in an atmosphere of mutual respect, intellectual rigor, and cultural breadth.',
    highlights: [
      'Accredited K–12 curriculum with continuous diagnostic assessment',
      'Dedicated Innovation, Robotics & Composite Science Laboratories',
      '22,000-volume Central Library & Digital Research Commons',
      'Comprehensive sports complex, arts conservatory, and GPS-enabled transport',
    ],
  },
  {
    id: 'msg-vision-mission',
    schoolId: DEFAULT_SCHOOL_ID,
    type: 'vision_mission',
    title: 'Vision, Mission & Core Values',
    content:
      'To nurture reflective, principled, and intellectually fearless young citizens prepared to contribute meaningfully to an interconnected world.',
    secondaryContent:
      'Our mission is to deliver rigorous, inclusive K–12 education grounded in inquiry, ethical stewardship, creative expression, and partnership with families.',
    highlights: [
      'Intellectual Integrity & Lifelong Inquiry',
      'Respect, Empathy & Civic Responsibility',
      'Balanced Excellence in Academics, Arts & Athletics',
      'Transparent Partnership Between School & Parents',
    ],
  },
  {
    id: 'msg-chairman',
    schoolId: DEFAULT_SCHOOL_ID,
    type: 'chairman',
    title: "Chairman's Message",
    personName: 'Dr. Arvind Narayan',
    designation: 'Chairman, Board of Trustees',
    photoUrl: '/src/assets/images/chairman_portrait_1796715010773.jpg',
    content:
      'Education is an enduring covenant with the next generation. When we established Alderbrook International Academy, our aim was clear: to build a school where academic depth is never separated from character, humility, and service.\n\nAcross rapidly changing times, our commitment remains steadfast—investing in remarkable teachers, safe learning spaces, and transparent governance so every student thrives.',
  },
  {
    id: 'msg-principal',
    schoolId: DEFAULT_SCHOOL_ID,
    type: 'principal',
    title: "Principal's Message",
    personName: 'Dr. Nandini Deshmukh',
    designation: 'Principal',
    qualification: 'Ph.D. in Education, M.Sc. Physics',
    photoUrl: '/src/assets/images/principal_portrait_1796715010777.jpg',
    content:
      'Every morning on our campus begins with curiosity—younger learners discovering patterns in nature and senior scholars debating ethics, history, and scientific models.\n\nOur faculty focus on cultivating disciplined habits of mind: asking thoughtful questions, reading deeply, collaborating respectfully, and taking ownership of one’s learning journey.',
  },
];

export const DEFAULT_MANAGEMENT_MEMBERS: ManagementMember[] = [
  {
    id: 'mgmt-1',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Dr. Arvind Narayan',
    designation: 'Chairman, Board of Trustees',
    photoUrl: '/src/assets/images/chairman_portrait_1796715010773.jpg',
    biography:
      'Educationist and policy advisor with over 30 years of leadership in establishing research-oriented K–12 institutions.',
    displayOrder: 1,
    published: true,
  },
  {
    id: 'mgmt-2',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Dr. Nandini Deshmukh',
    designation: 'Principal & Academic Head',
    photoUrl: '/src/assets/images/principal_portrait_1796715010777.jpg',
    biography:
      'Former national curriculum advisor and Physics educator leading instructional quality, faculty mentoring, and student welfare.',
    displayOrder: 2,
    published: true,
  },
];

export const DEFAULT_ACADEMIC_YEARS: AcademicYear[] = [
  {
    id: 'ay-2026-2027',
    schoolId: DEFAULT_SCHOOL_ID,
    label: '2026-2027',
    startDate: '2026-04-06',
    endDate: '2027-03-20',
    isActive: true,
  },
];

export const DEFAULT_ACADEMIC_PROGRAMS: AcademicProgram[] = [
  {
    id: 'prog-pre-primary',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Pre-Primary Wing',
    gradeRange: 'Nursery – UKG',
    ageGroup: '3 to 6 Years',
    description:
      'Play-way, Montessori-inspired foundational learning nurturing language, numeracy readiness, motor coordination, and social confidence.',
    methodology: 'Experiential storytelling, sensory studios, music, and guided discovery.',
    offered: true,
    displayOrder: 1,
  },
  {
    id: 'prog-primary',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Primary School',
    gradeRange: 'Grades I – V',
    ageGroup: '6 to 11 Years',
    description:
      'Strong literacy, conceptual mathematics, environmental inquiry, and creative arts integrated through thematic projects.',
    methodology: 'Activity-based conceptual mastery with continuous formative feedback.',
    offered: true,
    displayOrder: 2,
  },
  {
    id: 'prog-middle',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Middle School',
    gradeRange: 'Grades VI – VIII',
    ageGroup: '11 to 14 Years',
    description:
      'Structured disciplinary study in sciences, mathematics, humanities, languages, and coding with laboratory practicums.',
    methodology: 'Socratic seminars, lab experiments, and interdisciplinary research projects.',
    offered: true,
    displayOrder: 3,
  },
  {
    id: 'prog-senior',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Secondary & Senior Secondary',
    gradeRange: 'Grades IX – XII',
    ageGroup: '14 to 18 Years',
    description:
      'Focused board and university-preparatory tracks across Science, Commerce, and Humanities with career counseling.',
    methodology: 'Rigorous analytical problem-solving, mock assessments, and academic mentoring.',
    offered: true,
    displayOrder: 4,
  },
];

export const DEFAULT_ACADEMIC_CLASSES: AcademicClass[] = [
  {
    id: 'ac-nursery-ukg',
    schoolId: DEFAULT_SCHOOL_ID,
    programName: 'Pre-Primary Wing',
    className: 'Nursery, LKG & UKG',
    subjects: ['English Phonics', 'Early Numeracy', 'Environmental Discovery', 'Art & Music'],
    curriculumSummary: 'Foundational sensory and language development with joyful daily routines.',
    examinationInfo: 'Continuous observational portfolio and milestone sharing with parents.',
    sections: ['A', 'B'],
    status: 'published',
    displayOrder: 1,
  },
  {
    id: 'ac-primary',
    schoolId: DEFAULT_SCHOOL_ID,
    programName: 'Primary School',
    className: 'Grades I – V',
    subjects: ['English', 'Hindi', 'Mathematics', 'EVS / Science', 'Computer Studies'],
    curriculumSummary: 'Core literacy, mathematical fluency, scientific curiosity, and coding fundamentals.',
    examinationInfo: 'Periodic assessments, project rubrics, and two term evaluations.',
    sections: ['A', 'B', 'C'],
    status: 'published',
    displayOrder: 2,
  },
  {
    id: 'ac-middle',
    schoolId: DEFAULT_SCHOOL_ID,
    programName: 'Middle School',
    className: 'Grades VI – VIII',
    subjects: ['English', 'Hindi / Sanskrit', 'Mathematics', 'Science', 'Social Science', 'AI & Coding'],
    curriculumSummary: 'Deepening analytical reasoning, lab investigation, and structured essay writing.',
    examinationInfo: 'Mid-Term and Annual Examinations supplemented by lab & project grades.',
    sections: ['A', 'B', 'C'],
    status: 'published',
    displayOrder: 3,
  },
  {
    id: 'ac-senior',
    schoolId: DEFAULT_SCHOOL_ID,
    programName: 'Secondary & Senior Secondary',
    className: 'Grades IX – XII',
    subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Computer Science', 'Economics', 'Accountancy'],
    curriculumSummary: 'Board-aligned specialized streams preparing students for national & global universities.',
    examinationInfo: 'Pre-board series, practical board assessments, and final CBSE examinations.',
    sections: ['A', 'B'],
    status: 'published',
    displayOrder: 4,
  },
];

export const DEFAULT_FACILITIES: Facility[] = [
  {
    id: 'fac-library',
    schoolId: DEFAULT_SCHOOL_ID,
    slug: 'library',
    title: 'Central Library & Media Commons',
    summary:
      'A serene 22,000-volume print and digital library supporting independent reading and research.',
    description:
      'Our sunlit Central Library houses over 22,000 curated titles, academic periodicals, quiet study carrels, and digital research terminals guided by full-time librarians.',
    featuredImage: '/src/assets/images/facility_library_1796715011925.jpg',
    additionalImages: [],
    highlights: [
      '22,000+ books across fiction, reference, and olympiad prep',
      'Dedicated quiet reading zones for Junior and Senior wings',
      'Digital catalog and curated research databases',
    ],
    published: true,
    displayOrder: 1,
  },
  {
    id: 'fac-science-lab',
    schoolId: DEFAULT_SCHOOL_ID,
    slug: 'science-laboratory',
    title: 'Composite Science Laboratories',
    summary:
      'Separate Physics, Chemistry, and Biology laboratories built to modern safety standards.',
    description:
      'Equipped with precision optical instruments, fume hoods, digital probes, and individual student workstations so every learner conducts hands-on experiments.',
    featuredImage: '/src/assets/images/facility_science_lab_1796715010791.jpg',
    additionalImages: [],
    highlights: [
      'Dedicated Physics, Chemistry & Biology practical labs',
      'Certified safety ventilation and eyewash stations',
      'Guided STEM research mentorship for Grades VI–XII',
    ],
    published: true,
    displayOrder: 2,
  },
  {
    id: 'fac-computer-lab',
    schoolId: DEFAULT_SCHOOL_ID,
    slug: 'computer-laboratory',
    title: 'Computing & Robotics Studio',
    summary:
      'High-speed computing lab for programming, data literacy, and robotics prototyping.',
    description:
      'Students learn Python, web engineering, algorithmic thinking, and microcontroller robotics in an ergonomic studio with 1:1 workstations.',
    featuredImage: '/src/assets/images/facility_science_lab_1796715010791.jpg',
    additionalImages: [],
    highlights: [
      '1:1 modern desktop workstations with high-speed fiber link',
      'Robotics kits, 3D printing, and AI literacy workshops',
      'Supervised digital citizenship curriculum',
    ],
    published: true,
    displayOrder: 3,
  },
  {
    id: 'fac-sports',
    schoolId: DEFAULT_SCHOOL_ID,
    slug: 'sports',
    title: 'Athletic Grounds & Sports Complex',
    summary:
      'Regulation turf fields, basketball courts, athletics track, and indoor games pavilion.',
    description:
      'Physical vitality is integral to student life at Alderbrook. Qualified coaches train students in football, basketball, cricket, athletics, badminton, and yoga.',
    featuredImage: '/src/assets/images/campus_sports_field_1796715011901.jpg',
    additionalImages: [],
    highlights: [
      '400m athletics track and full-size football pitch',
      'Floodlit basketball and badminton courts',
      'Inter-school tournament coaching and annual sports meet',
    ],
    published: true,
    displayOrder: 4,
  },
  {
    id: 'fac-transportation',
    schoolId: DEFAULT_SCHOOL_ID,
    slug: 'transportation',
    title: 'Safe Campus Transportation',
    summary:
      'GPS-tracked, CCTV-monitored air-conditioned buses covering major residential corridors.',
    description:
      'Every school route is staffed by trained drivers and female attendants, with real-time GPS route monitoring and strict boarding verification.',
    featuredImage: '/src/assets/images/hero_school_campus_1796715013121.jpg',
    additionalImages: [],
    highlights: [
      'Live GPS tracking and on-board CCTV cameras',
      'Trained bus attendant on every route',
      'Speed-governed fleet with regular safety audits',
    ],
    published: true,
    displayOrder: 5,
  },
];

export const DEFAULT_GALLERY_CATEGORIES: GalleryCategory[] = [
  { id: 'gcat-campus', schoolId: DEFAULT_SCHOOL_ID, name: 'Campus & Architecture', slug: 'campus', displayOrder: 1 },
  { id: 'gcat-academics', schoolId: DEFAULT_SCHOOL_ID, name: 'Labs & Academics', slug: 'academics', displayOrder: 2 },
  { id: 'gcat-sports', schoolId: DEFAULT_SCHOOL_ID, name: 'Sports & Athletics', slug: 'sports', displayOrder: 3 },
];

export const DEFAULT_GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'gal-1',
    schoolId: DEFAULT_SCHOOL_ID,
    categoryId: 'gcat-campus',
    categoryName: 'Campus & Architecture',
    title: 'Main Academic Quad & Campus Facade',
    description: 'Morning assembly lawn and heritage brick academic block.',
    imageUrl: '/src/assets/images/hero_school_campus_1796715013121.jpg',
    published: true,
  },
  {
    id: 'gal-2',
    schoolId: DEFAULT_SCHOOL_ID,
    categoryId: 'gcat-academics',
    categoryName: 'Labs & Academics',
    title: 'Central Library Reading Hall',
    description: 'Students researching in our sunlit library commons.',
    imageUrl: '/src/assets/images/facility_library_1796715011925.jpg',
    published: true,
  },
  {
    id: 'gal-3',
    schoolId: DEFAULT_SCHOOL_ID,
    categoryId: 'gcat-academics',
    categoryName: 'Labs & Academics',
    title: 'Senior Science Laboratory',
    description: 'Hands-on chemistry and physics experimentation.',
    imageUrl: '/src/assets/images/facility_science_lab_1796715010791.jpg',
    published: true,
  },
  {
    id: 'gal-4',
    schoolId: DEFAULT_SCHOOL_ID,
    categoryId: 'gcat-sports',
    categoryName: 'Sports & Athletics',
    title: 'Campus Sports Ground',
    description: 'Track, football pitch, and outdoor athletics complex.',
    imageUrl: '/src/assets/images/campus_sports_field_1796715011901.jpg',
    published: true,
  },
];

export const DEFAULT_NEWS_ARTICLES: NewsArticle[] = [
  {
    id: 'news-1',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Admissions Open for Academic Session 2026–2027',
    slug: 'admissions-open-2026-2027',
    summary:
      'Online enquiries and application forms are now open across Pre-Primary, Primary, Middle, and Senior Secondary classes.',
    content:
      'Alderbrook International Academy invites applications from prospective families for the 2026–2027 academic session. Parents may submit an online admission enquiry or complete the direct online application form with digital document upload.',
    imageUrl: '/src/assets/images/hero_school_campus_1796715013121.jpg',
    status: 'published',
    publishedDate: '2026-11-15',
  },
  {
    id: 'news-2',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Annual Science & Robotics Exhibition Showcases 48 Student Projects',
    slug: 'annual-science-robotics-exhibition',
    summary:
      'Middle and Senior school scholars presented sustainable energy and sensor-driven prototypes to visiting researchers.',
    content:
      'Over 160 students collaborated in teams across water conservation, solar tracking, and assistive robotics prototypes during our Annual Science & Innovation Symposium.',
    imageUrl: '/src/assets/images/facility_science_lab_1796715010791.jpg',
    status: 'published',
    publishedDate: '2026-10-28',
  },
];

export const DEFAULT_EVENTS: SchoolEvent[] = [
  {
    id: 'evt-1',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Annual Founders Day & Academic Honours',
    eventDate: '2026-12-18',
    location: 'Main Campus Auditorium',
    description:
      'Celebrating institutional milestones, student scholarship awards, and classical choral performances.',
    imageUrl: '/src/assets/images/hero_school_campus_1796715013121.jpg',
    eventStatus: 'upcoming',
    published: true,
  },
  {
    id: 'evt-2',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Parent–Teacher Academic Interaction (Term II)',
    eventDate: '2026-12-22',
    location: 'Respective Classrooms',
    description:
      'Individual progress reviews with class teachers and subject faculty from 9:00 AM to 1:30 PM.',
    imageUrl: '/src/assets/images/facility_library_1796715011925.jpg',
    eventStatus: 'upcoming',
    published: true,
  },
];

export const DEFAULT_NOTICES: Notice[] = [
  {
    id: 'notice-1',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Term II Winter Uniform & School Timings Circular',
    category: 'General Circular',
    description:
      'Updated winter assembly timings (8:00 AM – 2:15 PM) and formal winter uniform guidelines effective November 1.',
    pdfUrl: '/uploads/samples/winter-uniform-notice.pdf',
    noticeDate: '2026-11-01',
    expiryDate: '2027-03-15',
    status: 'published',
  },
  {
    id: 'notice-2',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Academic Calendar 2026–2027 Published',
    category: 'Academics',
    description:
      'Complete schedule of examinations, vacations, and parent-teacher conferences for the 2026–2027 academic session.',
    pdfUrl: '/uploads/samples/academic-calendar-2026-27.pdf',
    noticeDate: '2026-04-01',
    expiryDate: '2027-03-31',
    status: 'published',
  },
];

export const DEFAULT_PUBLIC_DOCUMENTS: PublicDocument[] = [
  {
    id: 'doc-calendar',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Academic Calendar 2026–2027',
    category: 'Academic Calendar',
    section: 'downloads',
    description: 'Term dates, vacation breaks, and examination windows for 2026–2027.',
    pdfUrl: '/uploads/samples/academic-calendar-2026-27.pdf',
    publishedDate: '2026-04-01',
    publicAccess: true,
  },
  {
    id: 'doc-fee',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Annual Fee Structure 2026–2027',
    category: 'Fee Circular',
    section: 'downloads',
    description: 'Official division-wise tuition schedule and admission fee circular.',
    pdfUrl: '/uploads/samples/fee-structure-2026-27.pdf',
    publishedDate: '2026-04-01',
    publicAccess: true,
  },
  {
    id: 'doc-disclosure',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Mandatory Public Disclosure & Recognition Certificate',
    category: 'Regulatory Disclosure',
    section: 'both',
    description: 'Board affiliation, campus safety, fire, building stability, and sanitation records.',
    pdfUrl: '/uploads/samples/mandatory-public-disclosure.pdf',
    publishedDate: '2026-04-01',
    publicAccess: true,
  },
  {
    id: 'doc-winter-notice',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Winter Schedule & Uniform Circular',
    category: 'Circular',
    section: 'downloads',
    description: 'Official circular AIA/2026/CIR-042 regarding winter schedule.',
    pdfUrl: '/uploads/samples/winter-uniform-notice.pdf',
    publishedDate: '2026-11-01',
    publicAccess: true,
  },
];

export const DEFAULT_ACHIEVEMENTS: Achievement[] = [
  {
    id: 'ach-1',
    schoolId: DEFAULT_SCHOOL_ID,
    category: 'Board Results',
    title: '100% First-Division Pass Record',
    metric: '98.4% Avg Top Decile',
    description: 'Consistent distinction results across Grade X and Grade XII Board Examinations.',
    year: '2026',
    published: true,
  },
  {
    id: 'ach-2',
    schoolId: DEFAULT_SCHOOL_ID,
    category: 'Academic',
    title: 'National Science Olympiad Finalists',
    metric: '14 Gold Medals',
    description: 'Students honored at state and national Mathematics and Science Olympiads.',
    year: '2026',
    published: true,
  },
  {
    id: 'ach-3',
    schoolId: DEFAULT_SCHOOL_ID,
    category: 'Sports',
    title: 'Inter-School Athletics & Football Champions',
    metric: '1st Place Regional',
    description: 'Under-17 Girls Football and Track & Field Relay regional championship winners.',
    year: '2026',
    published: true,
  },
];

export const DEFAULT_WEBSITE_PAGES: WebsitePage[] = [
  {
    id: 'page-home',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'Home',
    slug: 'home',
    subtitle: 'Alderbrook International Academy',
    bannerImageUrl: '/src/assets/images/hero_school_campus_1796715013121.jpg',
    status: 'published',
    isSystem: true,
    showInNav: false,
  },
  {
    id: 'page-about',
    schoolId: DEFAULT_SCHOOL_ID,
    title: 'About Us',
    slug: 'about',
    subtitle: 'Institutional History & Philosophy',
    bannerImageUrl: '/src/assets/images/hero_school_campus_1796715013121.jpg',
    status: 'published',
    isSystem: true,
    showInNav: false,
  },
];

export const DEFAULT_WEBSITE_SECTIONS: WebsiteSection[] = [];

export const DEFAULT_SEO_METADATA: SeoMetadata[] = [
  {
    id: 'seo-home',
    schoolId: DEFAULT_SCHOOL_ID,
    pageKey: 'home',
    slug: '/',
    seoTitle: 'Alderbrook International Academy — Excellence in K-12 Education',
    metaDescription:
      'Alderbrook International Academy is an accredited K-12 institution dedicated to academic rigor, character formation, modern laboratories, and holistic student development.',
    canonicalUrl: '',
    ogImage: '',
    ogDescription:
      'Explore our academic programs, campus facilities, admissions process, notices, and school life at Alderbrook International Academy.',
    noIndex: false,
  },
];

export const DEFAULT_ADMISSION_SETTINGS: AdmissionSettings = {
  schoolId: DEFAULT_SCHOOL_ID,
  applicationsOpen: true,
  instructions:
    'Please upload clear scanned copies (PDF, JPG, or PNG, max 10 MB each). Originals will be verified during campus interaction.',
  mandatoryDocuments: [
    {
      docType: 'student_photo',
      label: 'Student Passport Photograph',
      required: true,
      description: 'Recent color passport-size photograph of the applicant.',
    },
    {
      docType: 'birth_certificate',
      label: 'Birth Certificate',
      required: true,
      description: 'Official municipal/hospital birth certificate.',
    },
    {
      docType: 'address_proof',
      label: 'Parent Identity & Address Proof',
      required: true,
      description: 'Aadhaar, Passport, or utility proof of current residence.',
    },
    {
      docType: 'marksheet',
      label: 'Previous Academic Marksheet / Report Card',
      required: false,
      description: 'Required for applicants entering Grade II and above.',
    },
    {
      docType: 'transfer_certificate',
      label: 'Transfer Certificate (TC)',
      required: false,
      description: 'Required prior to final enrollment for incoming transfers.',
    },
  ],
};

export const DEFAULT_ACADEMIC_SESSIONS: AcademicSession[] = [
  {
    id: 'ses-2026-2027',
    schoolId: DEFAULT_SCHOOL_ID,
    label: '2026-2027',
    startDate: '2026-04-06',
    endDate: '2027-03-20',
    isCurrent: true,
    status: 'active',
  },
  {
    id: 'ses-2027-2028',
    schoolId: DEFAULT_SCHOOL_ID,
    label: '2027-2028',
    startDate: '2027-04-05',
    endDate: '2028-03-20',
    isCurrent: false,
    status: 'upcoming',
  },
];

export const DEFAULT_SCHOOL_CLASSES: SchoolClass[] = [
  { id: 'cls-nursery', schoolId: DEFAULT_SCHOOL_ID, className: 'Nursery', programName: 'Pre-Primary Wing', displayOrder: 1, status: 'active' },
  { id: 'cls-lkg', schoolId: DEFAULT_SCHOOL_ID, className: 'LKG', programName: 'Pre-Primary Wing', displayOrder: 2, status: 'active' },
  { id: 'cls-ukg', schoolId: DEFAULT_SCHOOL_ID, className: 'UKG', programName: 'Pre-Primary Wing', displayOrder: 3, status: 'active' },
  { id: 'cls-1', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade I', programName: 'Primary School', displayOrder: 4, status: 'active' },
  { id: 'cls-2', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade II', programName: 'Primary School', displayOrder: 5, status: 'active' },
  { id: 'cls-3', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade III', programName: 'Primary School', displayOrder: 6, status: 'active' },
  { id: 'cls-4', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade IV', programName: 'Primary School', displayOrder: 7, status: 'active' },
  { id: 'cls-5', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade V', programName: 'Primary School', displayOrder: 8, status: 'active' },
  { id: 'cls-6', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade VI', programName: 'Middle School', displayOrder: 9, status: 'active' },
  { id: 'cls-7', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade VII', programName: 'Middle School', displayOrder: 10, status: 'active' },
  { id: 'cls-8', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade VIII', programName: 'Middle School', displayOrder: 11, status: 'active' },
  { id: 'cls-9', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade IX', programName: 'Secondary & Senior Secondary', displayOrder: 12, status: 'active' },
  { id: 'cls-10', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade X', programName: 'Secondary & Senior Secondary', displayOrder: 13, status: 'active' },
  { id: 'cls-11', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade XI', programName: 'Secondary & Senior Secondary', displayOrder: 14, status: 'active' },
  { id: 'cls-12', schoolId: DEFAULT_SCHOOL_ID, className: 'Grade XII', programName: 'Secondary & Senior Secondary', displayOrder: 15, status: 'active' },
];

export const DEFAULT_SCHOOL_SECTIONS: SchoolSection[] = DEFAULT_SCHOOL_CLASSES.flatMap((cls) => [
  {
    id: `sec-${cls.id}-a`,
    schoolId: DEFAULT_SCHOOL_ID,
    classId: cls.id,
    className: cls.className,
    sectionName: 'A',
    capacity: 32,
    status: 'active' as const,
  },
  {
    id: `sec-${cls.id}-b`,
    schoolId: DEFAULT_SCHOOL_ID,
    classId: cls.id,
    className: cls.className,
    sectionName: 'B',
    capacity: 32,
    status: 'active' as const,
  },
]);

export const DEFAULT_ATTENDANCE_SETTINGS: AttendanceSettings = {
  schoolId: DEFAULT_SCHOOL_ID,
  notifyAbsent: true,
  notifyLate: true,
  notifyPendingClass: true,
  notifyCorrection: true,
  inAppEnabled: true,
  emailEnabled: false,
  smsEnabled: false,
  whatsappEnabled: false,
  lateCutoffTime: '08:30',
  workingDaysOfWeek: [1, 2, 3, 4, 5, 6],
  lockTeacherEditAfterCutoff: false,
  teacherEditCutoffTime: '14:00',
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  schoolId: DEFAULT_SCHOOL_ID,
  gatewayProvider: 'razorpay',
  testMode: true,
  allowPartialPayments: true,
  defaultLateFeePerDayPaise: 5000,
  defaultGraceDays: 7,
  currencyCode: 'INR',
};

export const DEFAULT_FEE_CATEGORIES: FeeCategory[] = [
  {
    id: 'fcat-tuition',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Tuition Fee',
    code: 'TUITION',
    description: 'Core academic instruction and classroom learning fee.',
    isDefault: true,
    active: true,
    displayOrder: 1,
  },
  {
    id: 'fcat-admission',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Admission Fee',
    code: 'ADMISSION',
    description: 'One-time admission confirmation fee for new entrants.',
    isDefault: true,
    active: true,
    displayOrder: 2,
  },
  {
    id: 'fcat-lab',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Laboratory & Computing',
    code: 'LAB_TECH',
    description: 'Annual science, robotics, and computer laboratory resources.',
    isDefault: true,
    active: true,
    displayOrder: 3,
  },
  {
    id: 'fcat-transport',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'School Transport',
    code: 'TRANSPORT',
    description: 'Optional GPS-monitored bus transport service.',
    isDefault: false,
    active: true,
    displayOrder: 4,
  },
  {
    id: 'fcat-exam',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Examination & Assessment',
    code: 'EXAM',
    description: 'Term assessment, progress records, and board registration support.',
    isDefault: true,
    active: true,
    displayOrder: 5,
  },
];

export const DEFAULT_FEE_DISCOUNTS: FeeDiscount[] = [
  {
    id: 'fdisc-sibling',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Sibling Concession (10%)',
    category: 'sibling',
    discountType: 'percentage',
    value: 10,
    requiresApproval: true,
    description: '10% tuition fee concession for younger sibling enrolled concurrently.',
    active: true,
  },
  {
    id: 'fdisc-merit',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Academic Merit Scholarship (25%)',
    category: 'merit',
    discountType: 'percentage',
    value: 25,
    requiresApproval: true,
    description: 'Merit-based scholarship awarded by the Principal and Academic Committee.',
    active: true,
  },
  {
    id: 'fdisc-staff',
    schoolId: DEFAULT_SCHOOL_ID,
    name: 'Staff Ward Concession (50%)',
    category: 'staff_ward',
    discountType: 'percentage',
    value: 50,
    requiresApproval: true,
    description: 'Concession applicable to children of permanent school faculty and staff.',
    active: true,
  },
];

export const DEFAULT_SUBJECTS: SubjectItem[] = [
  { id: 'subj-eng', schoolId: DEFAULT_SCHOOL_ID, name: 'English Language & Literature', code: 'ENG', department: 'Languages', active: true, displayOrder: 1 },
  { id: 'subj-hin', schoolId: DEFAULT_SCHOOL_ID, name: 'Hindi', code: 'HIN', department: 'Languages', active: true, displayOrder: 2 },
  { id: 'subj-math', schoolId: DEFAULT_SCHOOL_ID, name: 'Mathematics', code: 'MATH', department: 'Mathematics', active: true, displayOrder: 3 },
  { id: 'subj-sci', schoolId: DEFAULT_SCHOOL_ID, name: 'General Science', code: 'SCI', department: 'Sciences', active: true, displayOrder: 4 },
  { id: 'subj-sst', schoolId: DEFAULT_SCHOOL_ID, name: 'Social Studies', code: 'SST', department: 'Humanities', active: true, displayOrder: 5 },
  { id: 'subj-cs', schoolId: DEFAULT_SCHOOL_ID, name: 'Computer Science & AI', code: 'CS', department: 'Technology', active: true, displayOrder: 6 },
  { id: 'subj-phy', schoolId: DEFAULT_SCHOOL_ID, name: 'Physics', code: 'PHY', department: 'Sciences', active: true, displayOrder: 7 },
  { id: 'subj-chem', schoolId: DEFAULT_SCHOOL_ID, name: 'Chemistry', code: 'CHEM', department: 'Sciences', active: true, displayOrder: 8 },
  { id: 'subj-bio', schoolId: DEFAULT_SCHOOL_ID, name: 'Biology', code: 'BIO', department: 'Sciences', active: true, displayOrder: 9 },
];

export function buildDefaultNotificationPreference(email: string): NotificationPreference {
  return {
    schoolId: DEFAULT_SCHOOL_ID,
    email: email.trim().toLowerCase(),
    inAppEnabled: true,
    emailEnabled: false,
    smsEnabled: false,
    whatsappEnabled: false,
    attendanceAlerts: true,
    feeAlerts: true,
    homeworkAlerts: true,
    noticeAlerts: true,
    queryAlerts: true,
  };
}
