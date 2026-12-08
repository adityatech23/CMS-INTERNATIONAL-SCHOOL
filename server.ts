import express, { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

dotenv.config();

if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAuth();

type StaffRole =
  | 'super_admin'
  | 'school_admin'
  | 'accountant'
  | 'teacher'
  | 'attendance_officer'
  | 'admission_officer'
  | 'data_entry_operator'
  | 'content_editor';

interface StaffRegistryEntry {
  email: string;
  role: StaffRole;
  schoolId: string;
  taskPermissions?: string[];
  active: boolean;
}

interface ParentRegistryEntry {
  email: string;
  schoolId: string;
  linkedStudentDocIds: string[];
  active: boolean;
}

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
  staffEntry?: StaffRegistryEntry;
  parentEntry?: ParentRegistryEntry;
  rawBody?: Buffer;
}

interface PaymentOrderLedgerRecord {
  orderCode: string;
  providerOrderId: string;
  provider: 'razorpay';
  schoolId: string;
  assignmentId: string;
  installmentId?: string;
  studentDocId: string;
  studentName: string;
  amountPaise: number;
  currency: string;
  status: 'created' | 'paid' | 'failed';
  idempotencyKey: string;
  providerPaymentId?: string;
  failureReason?: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'inboxaditya23@gmail.com';
const DEFAULT_SCHOOL_ID = 'alderbrook-academy';

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const SAMPLES_DIR = path.resolve(UPLOADS_DIR, 'samples');
const PRIVATE_UPLOADS_DIR = path.resolve(process.cwd(), 'private_uploads');
const PORTAL_UPLOADS_DIR = path.resolve(process.cwd(), 'portal_uploads');
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STAFF_REGISTRY_FILE = path.resolve(DATA_DIR, 'staff-registry.json');
const PARENT_REGISTRY_FILE = path.resolve(DATA_DIR, 'parent-registry.json');
const PAYMENT_ORDERS_FILE = path.resolve(DATA_DIR, 'payment-orders.json');
const PAYMENT_WEBHOOK_EVENTS_FILE = path.resolve(DATA_DIR, 'payment-webhook-events.json');

for (const dir of [UPLOADS_DIR, SAMPLES_DIR, PRIVATE_UPLOADS_DIR, PORTAL_UPLOADS_DIR, DATA_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function loadStaffRegistry(): Record<string, StaffRegistryEntry> {
  const base: Record<string, StaffRegistryEntry> = {
    [BOOTSTRAP_SUPER_ADMIN_EMAIL]: {
      email: BOOTSTRAP_SUPER_ADMIN_EMAIL,
      role: 'super_admin',
      schoolId: DEFAULT_SCHOOL_ID,
      taskPermissions: ['attendance', 'fees'],
      active: true,
    },
  };
  try {
    if (fs.existsSync(STAFF_REGISTRY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STAFF_REGISTRY_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return { ...parsed, ...base };
      }
    }
  } catch {
    // fallback to bootstrap super admin
  }
  return base;
}

function saveStaffRegistry(registry: Record<string, StaffRegistryEntry>): void {
  fs.writeFileSync(STAFF_REGISTRY_FILE, JSON.stringify(registry, null, 2), 'utf8');
}

function loadParentRegistry(): Record<string, ParentRegistryEntry> {
  try {
    if (fs.existsSync(PARENT_REGISTRY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PARENT_REGISTRY_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch {
    // start empty
  }
  return {};
}

function saveParentRegistry(registry: Record<string, ParentRegistryEntry>): void {
  fs.writeFileSync(PARENT_REGISTRY_FILE, JSON.stringify(registry, null, 2), 'utf8');
}

function loadPaymentOrders(): Record<string, PaymentOrderLedgerRecord> {
  try {
    if (fs.existsSync(PAYMENT_ORDERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PAYMENT_ORDERS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore corrupted file and start clean
  }
  return {};
}

function savePaymentOrders(orders: Record<string, PaymentOrderLedgerRecord>): void {
  fs.writeFileSync(PAYMENT_ORDERS_FILE, JSON.stringify(orders, null, 2), 'utf8');
}

function loadProcessedWebhookEvents(): Record<string, { eventType: string; processedAt: string }> {
  try {
    if (fs.existsSync(PAYMENT_WEBHOOK_EVENTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PAYMENT_WEBHOOK_EVENTS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function saveProcessedWebhookEvents(events: Record<string, { eventType: string; processedAt: string }>): void {
  fs.writeFileSync(PAYMENT_WEBHOOK_EVENTS_FILE, JSON.stringify(events, null, 2), 'utf8');
}

function createValidPdfBuffer(title: string, lines: string[]): Buffer {
  const escapePdf = (txt: string) =>
    txt.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const textOps = [
    'BT',
    '/F1 18 Tf',
    '50 750 Td',
    `(${escapePdf(title)}) Tj`,
    '/F1 11 Tf',
    '0 -28 Td',
    ...lines.flatMap((line) => [`(${escapePdf(line)}) Tj`, '0 -18 Td']),
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(textOps, 'utf8')} >>\nstream\n${textOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body, 'utf8');
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, 'utf8');
}

function ensureSampleDocuments() {
  const sampleDocs: Array<{ file: string; title: string; lines: string[] }> = [
    {
      file: 'academic-calendar-2026-27.pdf',
      title: 'Alderbrook International Academy - Academic Calendar 2026-2027',
      lines: [
        'Term I Begins: April 6, 2026',
        'Summer Break: May 25 - June 28, 2026',
        'Mid-Term Assessments: September 14 - September 25, 2026',
        'Annual Founders Day: November 14, 2026',
        'Winter Recess: December 24, 2026 - January 4, 2027',
        'Annual Examinations: February 22 - March 12, 2027',
      ],
    },
    {
      file: 'fee-structure-2026-27.pdf',
      title: 'Alderbrook International Academy - Annual Fee Schedule 2026-2027',
      lines: [
        'Registration & Processing Fee (One-time): INR 1,500',
        'Admission Confirmation Fee (New Students): INR 25,000',
        'Pre-Primary (Nursery - KG): INR 22,500 per quarter',
        'Primary (Grades I - V): INR 26,000 per quarter',
        'Middle School (Grades VI - VIII): INR 29,500 per quarter',
        'Secondary & Senior Secondary (Grades IX - XII): INR 33,000 per quarter',
        'Optional School Transport: Based on distance zone.',
      ],
    },
    {
      file: 'mandatory-public-disclosure.pdf',
      title: 'Mandatory Public Disclosure & Recognition Certificate',
      lines: [
        'Institution Name: Alderbrook International Academy',
        'Affiliation / Board Code: Configurable Institutional Affiliation Record',
        'Trust / Society Registration: Alderbrook Educational Foundation Trust',
        'Campus Safety, Fire & Building Stability Certificates: Verified & Active',
        'Drinking Water & Sanitation Compliance: Certified Municipal Inspection 2026',
      ],
    },
    {
      file: 'winter-uniform-notice.pdf',
      title: 'Official Circular - Term II & Winter Schedule Notice',
      lines: [
        'Notice Reference: AIA/2026/CIR-042',
        'Effective Date: November 1, 2026',
        'School Timings: 8:00 AM to 2:15 PM (Monday to Friday)',
        'Students are requested to transition to the formal winter uniform.',
        'Parent-Teacher Interaction is scheduled for Saturday, November 21, 2026.',
      ],
    },
  ];

  for (const docItem of sampleDocs) {
    const target = path.resolve(SAMPLES_DIR, docItem.file);
    if (target.startsWith(SAMPLES_DIR + path.sep) && !fs.existsSync(target)) {
      fs.writeFileSync(target, createValidPdfBuffer(docItem.title, docItem.lines));
    }
  }
}

ensureSampleDocuments();

function detectMagicMime(buffer: Buffer): string | null {
  if (buffer.length < 4) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buffer.subarray(0, 4).toString('ascii') === '%PDF') {
    return 'application/pdf';
  }
  return null;
}

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

function handleUploadMulter(req: Request, res: Response, next: NextFunction) {
  uploadMiddleware.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'File exceeds the 10 MB maximum upload limit.' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    if (err) {
      res.status(400).json({ error: 'Upload failed.' });
      return;
    }
    next();
  });
}

function requireAuthorizedStaff(allowedRoles?: StaffRole[]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      if (!decoded.email || decoded.email_verified !== true) {
        res.status(403).json({ error: 'Forbidden: Verified email account required.' });
        return;
      }

      const email = decoded.email.toLowerCase();
      const registry = loadStaffRegistry();
      const entry = registry[email];

      if (!entry || !entry.active) {
        res.status(403).json({ error: 'Forbidden: Account does not have active school staff access.' });
        return;
      }

      if (allowedRoles && !allowedRoles.includes(entry.role)) {
        res.status(403).json({ error: 'Forbidden: Insufficient role permissions for this operation.' });
        return;
      }

      req.user = decoded;
      req.staffEntry = entry;
      next();
    } catch (err) {
      console.error('Token verification failed:', err);
      res.status(401).json({ error: 'Unauthorized: Invalid or expired token.' });
    }
  };
}

function isFeeAuthorizedStaff(entry?: StaffRegistryEntry): boolean {
  if (!entry || !entry.active) return false;
  if (entry.role === 'super_admin' || entry.role === 'school_admin' || entry.role === 'accountant') {
    return true;
  }
  if (
    entry.role === 'data_entry_operator' &&
    Array.isArray(entry.taskPermissions) &&
    entry.taskPermissions.includes('fees')
  ) {
    return true;
  }
  return false;
}

function requireFeeStaff() {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    requireAuthorizedStaff()(req, res, () => {
      if (!isFeeAuthorizedStaff(req.staffEntry)) {
        res.status(403).json({
          error: 'Forbidden: Only School Admin, Accountant, or Fees-authorized Data Entry Operator can access payment operations.',
        });
        return;
      }
      next();
    });
  };
}

function requireVerifiedPortalUser() {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      if (!decoded.email || decoded.email_verified !== true) {
        res.status(403).json({ error: 'Forbidden: Verified email account required.' });
        return;
      }

      const email = decoded.email.toLowerCase();
      const staffRegistry = loadStaffRegistry();
      const staffEntry = staffRegistry[email];
      if (staffEntry && staffEntry.active) {
        req.user = decoded;
        req.staffEntry = staffEntry;
        next();
        return;
      }

      const parentRegistry = loadParentRegistry();
      const parentEntry = parentRegistry[email];
      if (parentEntry && parentEntry.active) {
        req.user = decoded;
        req.parentEntry = parentEntry;
        next();
        return;
      }

      res.status(403).json({ error: 'Forbidden: Account does not have active school portal access.' });
    } catch (err) {
      console.error('Portal token verification failed:', err);
      res.status(401).json({ error: 'Unauthorized: Invalid or expired token.' });
    }
  };
}

function requirePaymentAuthorizedUser() {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    requireVerifiedPortalUser()(req, res, () => {
      if (req.staffEntry && isFeeAuthorizedStaff(req.staffEntry)) {
        next();
        return;
      }
      if (req.parentEntry && req.parentEntry.active) {
        next();
        return;
      }
      res.status(403).json({
        error: 'Forbidden: Only authorized finance staff or active linked parents can access payment operations.',
      });
    });
  };
}

function verifyHmacHex(secret: string, payload: string | Buffer, receivedSig: string): boolean {
  if (!secret || !receivedSig || !/^[a-fA-F0-9]+$/.test(receivedSig)) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(receivedSig.toLowerCase(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

function isSafeWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    }),
  );

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as AuthenticatedRequest).rawBody = buf;
      },
    }),
  );

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const publicUploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Super Admin syncs active staff roles so Express protected file endpoints enforce RBAC without IAM Firestore access
  app.put(
    '/api/staff-registry/sync',
    requireAuthorizedStaff(['super_admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const list = req.body?.staff;
      if (!Array.isArray(list) || list.length > 200) {
        res.status(400).json({ error: 'Invalid staff registry payload.' });
        return;
      }

      const validRoles: StaffRole[] = [
        'super_admin',
        'school_admin',
        'accountant',
        'teacher',
        'attendance_officer',
        'admission_officer',
        'data_entry_operator',
        'content_editor',
      ];

      const nextRegistry: Record<string, StaffRegistryEntry> = {
        [BOOTSTRAP_SUPER_ADMIN_EMAIL]: {
          email: BOOTSTRAP_SUPER_ADMIN_EMAIL,
          role: 'super_admin',
          schoolId: DEFAULT_SCHOOL_ID,
          taskPermissions: ['attendance', 'fees'],
          active: true,
        },
      };

      for (const item of list) {
        if (!item || typeof item.email !== 'string' || !validRoles.includes(item.role)) continue;
        const email = item.email.trim().toLowerCase();
        if (!email || email.length > 200) continue;
        const rawTasks = Array.isArray(item.taskPermissions)
          ? item.taskPermissions.filter((t: unknown): t is string => t === 'attendance' || t === 'fees')
          : [];
        nextRegistry[email] = {
          email,
          role: item.role,
          schoolId: typeof item.schoolId === 'string' && item.schoolId ? item.schoolId.slice(0, 64) : DEFAULT_SCHOOL_ID,
          taskPermissions: rawTasks,
          active: Boolean(item.active),
        };
      }

      saveStaffRegistry(nextRegistry);
      res.json({ synced: Object.keys(nextRegistry).length });
    },
  );

  // School Admin & Super Admin can sync individual teacher accounts into Express RBAC registry (strictly role='teacher')
  app.put(
    '/api/staff-registry/sync-teacher',
    requireAuthorizedStaff(['super_admin', 'school_admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 200) {
        res.status(400).json({ error: 'Invalid teacher email address.' });
        return;
      }
      if (rawEmail === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
        res.status(403).json({ error: 'Cannot modify bootstrap super admin role via teacher sync.' });
        return;
      }
      const registry = loadStaffRegistry();
      const existing = registry[rawEmail];
      if (existing && existing.role !== 'teacher') {
        res.status(409).json({ error: `Email belongs to existing non-teacher staff role (${existing.role}).` });
        return;
      }
      registry[rawEmail] = {
        email: rawEmail,
        role: 'teacher',
        schoolId:
          typeof req.body?.schoolId === 'string' && req.body.schoolId
            ? req.body.schoolId.slice(0, 64)
            : req.staffEntry?.schoolId || DEFAULT_SCHOOL_ID,
        taskPermissions: [],
        active: Boolean(req.body?.active),
      };
      saveStaffRegistry(registry);
      res.json({ synced: true, email: rawEmail, active: registry[rawEmail].active });
    },
  );

  // Admin / Admission / Data Entry syncs Parent Portal registry so Express protects files & parent payments
  app.put(
    '/api/parent-registry/sync',
    requireAuthorizedStaff(['super_admin', 'school_admin', 'admission_officer', 'data_entry_operator']),
    (req: AuthenticatedRequest, res: Response) => {
      const list = req.body?.parents;
      if (!Array.isArray(list) || list.length > 1000) {
        res.status(400).json({ error: 'Invalid parent registry payload.' });
        return;
      }

      const nextRegistry: Record<string, ParentRegistryEntry> = {};
      for (const item of list) {
        if (!item || typeof item.email !== 'string') continue;
        const email = item.email.trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) continue;
        const linked = Array.isArray(item.linkedStudentDocIds)
          ? item.linkedStudentDocIds.filter((id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)).slice(0, 20)
          : [];
        nextRegistry[email] = {
          email,
          schoolId: typeof item.schoolId === 'string' && item.schoolId ? item.schoolId.slice(0, 64) : DEFAULT_SCHOOL_ID,
          linkedStudentDocIds: linked,
          active: Boolean(item.active),
        };
      }

      saveParentRegistry(nextRegistry);
      res.json({ synced: Object.keys(nextRegistry).length });
    },
  );

  app.post(
    '/api/parent-registry/upsert',
    requireAuthorizedStaff(['super_admin', 'school_admin', 'admission_officer', 'data_entry_operator']),
    (req: AuthenticatedRequest, res: Response) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
        res.status(400).json({ error: 'Invalid parent email.' });
        return;
      }
      const linked = Array.isArray(req.body?.linkedStudentDocIds)
        ? req.body.linkedStudentDocIds.filter((id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)).slice(0, 20)
        : [];
      const registry = loadParentRegistry();
      registry[email] = {
        email,
        schoolId:
          typeof req.body?.schoolId === 'string' && req.body.schoolId
            ? req.body.schoolId.slice(0, 64)
            : req.staffEntry?.schoolId || DEFAULT_SCHOOL_ID,
        linkedStudentDocIds: linked,
        active: Boolean(req.body?.active),
      };
      saveParentRegistry(registry);
      res.json({ synced: true, email, active: registry[email].active });
    },
  );

  // Phase 1 Public CMS Media Upload (Images/PDFs for pages, gallery, notices, disclosures)
  app.post(
    '/api/uploads',
    requireAuthorizedStaff(['super_admin', 'school_admin', 'content_editor']),
    handleUploadMulter,
    (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file uploaded.' });
        return;
      }

      const detectedMime = detectMagicMime(file.buffer);
      if (!detectedMime || !ALLOWED_MIME_TO_EXT[detectedMime]) {
        res.status(400).json({
          error:
            'Unsupported or invalid file format. Only valid JPG, JPEG, PNG, WebP images and PDF documents are permitted.',
        });
        return;
      }

      const ext = ALLOWED_MIME_TO_EXT[detectedMime];
      const baseSlug =
        path
          .basename(file.originalname, path.extname(file.originalname))
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 48) || 'asset';

      const uniqueName = `${baseSlug}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, uniqueName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }

      fs.writeFileSync(targetPath, file.buffer);

      res.status(201).json({
        url: `/uploads/${uniqueName}`,
        fileName: file.originalname.slice(0, 180),
        storedName: uniqueName,
        mimeType: detectedMime,
        fileType: detectedMime === 'application/pdf' ? 'pdf' : 'image',
        sizeBytes: file.size,
      });
    },
  );

  app.delete(
    '/api/uploads/:filename',
    requireAuthorizedStaff(['super_admin', 'school_admin']),
    (req: Request, res: Response) => {
      const filename = req.params.filename;
      if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
        res.status(400).json({ error: 'Invalid filename.' });
        return;
      }

      const targetPath = path.resolve(UPLOADS_DIR, filename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }

      res.json({ deleted: true });
    },
  );

  // Phase 2 Protected Application Document Upload (Not exposed publicly!)
  app.post(
    '/api/private-uploads/application-doc',
    publicUploadLimiter,
    handleUploadMulter,
    (req: Request, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No document file uploaded.' });
        return;
      }

      const detectedMime = detectMagicMime(file.buffer);
      if (!detectedMime || !ALLOWED_MIME_TO_EXT[detectedMime]) {
        res.status(400).json({
          error: 'Unsupported document format. Please upload JPG, PNG, WebP, or PDF (max 10 MB).',
        });
        return;
      }

      const ext = ALLOWED_MIME_TO_EXT[detectedMime];
      const docKey = `appdoc-${Date.now()}-${crypto.randomBytes(16).toString('hex')}${ext}`;
      const targetPath = path.resolve(PRIVATE_UPLOADS_DIR, docKey);
      if (!targetPath.startsWith(PRIVATE_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }

      fs.writeFileSync(targetPath, file.buffer);

      res.status(201).json({
        docKey,
        fileName: file.originalname.slice(0, 180),
        mimeType: detectedMime,
        sizeBytes: file.size,
        secureUrl: `/api/private-files/${docKey}`,
      });
    },
  );

  // Phase 2 Protected Student Document Upload (Staff only)
  app.post(
    '/api/private-uploads/student-doc',
    requireAuthorizedStaff(['super_admin', 'school_admin', 'admission_officer', 'data_entry_operator']),
    handleUploadMulter,
    (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No document file uploaded.' });
        return;
      }

      const detectedMime = detectMagicMime(file.buffer);
      if (!detectedMime || !ALLOWED_MIME_TO_EXT[detectedMime]) {
        res.status(400).json({
          error: 'Unsupported document format. Only JPG, PNG, WebP, or PDF (max 10 MB) allowed.',
        });
        return;
      }

      const ext = ALLOWED_MIME_TO_EXT[detectedMime];
      const docKey = `studoc-${Date.now()}-${crypto.randomBytes(16).toString('hex')}${ext}`;
      const targetPath = path.resolve(PRIVATE_UPLOADS_DIR, docKey);
      if (!targetPath.startsWith(PRIVATE_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }

      fs.writeFileSync(targetPath, file.buffer);

      res.status(201).json({
        docKey,
        fileName: file.originalname.slice(0, 180),
        mimeType: detectedMime,
        sizeBytes: file.size,
        secureUrl: `/api/private-files/${docKey}`,
      });
    },
  );

  // Authenticated-only student & application document retrieval (never publicly exposed)
  app.get(
    '/api/private-files/:docKey',
    requireAuthorizedStaff(['super_admin', 'school_admin', 'admission_officer', 'data_entry_operator']),
    (req: AuthenticatedRequest, res: Response) => {
      const docKey = req.params.docKey;
      if (!docKey || !/^[a-zA-Z0-9._-]+$/.test(docKey)) {
        res.status(400).json({ error: 'Invalid document key.' });
        return;
      }

      const resolved = path.resolve(PRIVATE_UPLOADS_DIR, docKey);
      if (!resolved.startsWith(PRIVATE_UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).json({ error: 'Protected document not found.' });
        return;
      }

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      if (req.query.download === '1') {
        res.download(resolved);
        return;
      }
      res.sendFile(resolved);
    },
  );

  app.delete(
    '/api/private-files/:docKey',
    requireAuthorizedStaff(['super_admin', 'school_admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const docKey = req.params.docKey;
      if (!docKey || !/^[a-zA-Z0-9._-]+$/.test(docKey)) {
        res.status(400).json({ error: 'Invalid document key.' });
        return;
      }

      const resolved = path.resolve(PRIVATE_UPLOADS_DIR, docKey);
      if (!resolved.startsWith(PRIVATE_UPLOADS_DIR + path.sep)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      if (fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }

      res.json({ deleted: true });
    },
  );

  // --- Phase 4: Protected Portal Uploads & Files (Teacher Photos, Parent Avatars, Homework & Query Attachments) ---
  app.post(
    '/api/portal-uploads/teacher-photo',
    requireAuthorizedStaff(['super_admin', 'school_admin', 'teacher']),
    handleUploadMulter,
    (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No photograph uploaded.' });
        return;
      }
      const detectedMime = detectMagicMime(file.buffer);
      if (!detectedMime || !['image/jpeg', 'image/png', 'image/webp'].includes(detectedMime)) {
        res.status(400).json({ error: 'Only JPG, PNG, or WebP images are permitted for teacher profiles.' });
        return;
      }
      const ext = ALLOWED_MIME_TO_EXT[detectedMime];
      const docKey = `tchphoto-${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
      const targetPath = path.resolve(PORTAL_UPLOADS_DIR, docKey);
      if (!targetPath.startsWith(PORTAL_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(targetPath, file.buffer);
      res.status(201).json({
        docKey,
        fileName: file.originalname.slice(0, 180),
        mimeType: detectedMime,
        sizeBytes: file.size,
        secureUrl: `/api/portal-files/${docKey}`,
      });
    },
  );

  app.post(
    '/api/portal-uploads/parent-photo',
    requireVerifiedPortalUser(),
    handleUploadMulter,
    (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No photograph uploaded.' });
        return;
      }
      const detectedMime = detectMagicMime(file.buffer);
      if (!detectedMime || !['image/jpeg', 'image/png', 'image/webp'].includes(detectedMime)) {
        res.status(400).json({ error: 'Only JPG, PNG, or WebP images are permitted for parent profiles.' });
        return;
      }
      const ext = ALLOWED_MIME_TO_EXT[detectedMime];
      const docKey = `parphoto-${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
      const targetPath = path.resolve(PORTAL_UPLOADS_DIR, docKey);
      if (!targetPath.startsWith(PORTAL_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(targetPath, file.buffer);
      res.status(201).json({
        docKey,
        fileName: file.originalname.slice(0, 180),
        mimeType: detectedMime,
        sizeBytes: file.size,
        secureUrl: `/api/portal-files/${docKey}`,
      });
    },
  );

  app.post(
    '/api/portal-uploads/academic-attachment',
    requireAuthorizedStaff(['super_admin', 'school_admin', 'teacher']),
    handleUploadMulter,
    (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No attachment uploaded.' });
        return;
      }
      const detectedMime = detectMagicMime(file.buffer);
      if (!detectedMime || !ALLOWED_MIME_TO_EXT[detectedMime]) {
        res.status(400).json({ error: 'Only JPG, PNG, WebP images and PDF files (max 10 MB) are permitted.' });
        return;
      }
      const ext = ALLOWED_MIME_TO_EXT[detectedMime];
      const docKey = `acad-${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
      const targetPath = path.resolve(PORTAL_UPLOADS_DIR, docKey);
      if (!targetPath.startsWith(PORTAL_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(targetPath, file.buffer);
      res.status(201).json({
        docKey,
        fileName: file.originalname.slice(0, 180),
        mimeType: detectedMime,
        sizeBytes: file.size,
        secureUrl: `/api/portal-files/${docKey}`,
      });
    },
  );

  app.post(
    '/api/portal-uploads/query-attachment',
    requireVerifiedPortalUser(),
    handleUploadMulter,
    (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No attachment uploaded.' });
        return;
      }
      const detectedMime = detectMagicMime(file.buffer);
      if (!detectedMime || !ALLOWED_MIME_TO_EXT[detectedMime]) {
        res.status(400).json({ error: 'Only JPG, PNG, WebP images and PDF files (max 10 MB) are permitted.' });
        return;
      }
      const ext = ALLOWED_MIME_TO_EXT[detectedMime];
      const docKey = `qry-${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
      const targetPath = path.resolve(PORTAL_UPLOADS_DIR, docKey);
      if (!targetPath.startsWith(PORTAL_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(targetPath, file.buffer);
      res.status(201).json({
        docKey,
        fileName: file.originalname.slice(0, 180),
        mimeType: detectedMime,
        sizeBytes: file.size,
        secureUrl: `/api/portal-files/${docKey}`,
      });
    },
  );

  app.get('/api/portal-files/:docKey', requireVerifiedPortalUser(), (req: AuthenticatedRequest, res: Response) => {
    const docKey = req.params.docKey;
    if (!docKey || !/^[a-zA-Z0-9._-]+$/.test(docKey)) {
      res.status(400).json({ error: 'Invalid portal document key.' });
      return;
    }

    const resolved = path.resolve(PORTAL_UPLOADS_DIR, docKey);
    if (!resolved.startsWith(PORTAL_UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Portal document not found.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.query.download === '1') {
      res.download(resolved);
      return;
    }
    res.sendFile(resolved);
  });

  app.delete(
    '/api/portal-files/:docKey',
    requireAuthorizedStaff(['super_admin', 'school_admin', 'teacher']),
    (req: AuthenticatedRequest, res: Response) => {
      const docKey = req.params.docKey;
      if (!docKey || !/^[a-zA-Z0-9._-]+$/.test(docKey)) {
        res.status(400).json({ error: 'Invalid portal document key.' });
        return;
      }
      const resolved = path.resolve(PORTAL_UPLOADS_DIR, docKey);
      if (!resolved.startsWith(PORTAL_UPLOADS_DIR + path.sep)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      if (fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
      res.json({ deleted: true });
    },
  );

  // Notification provider status & honest dispatch endpoint
  app.get(
    '/api/notifications/provider-status',
    requireVerifiedPortalUser(),
    (_req: Request, res: Response) => {
      const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL?.trim() || '';
      res.json({
        providerConfigured: Boolean(webhookUrl && isSafeWebhookUrl(webhookUrl)),
        requiredEnvVars: ['NOTIFICATION_WEBHOOK_URL', 'NOTIFICATION_WEBHOOK_TOKEN'],
      });
    },
  );

  app.post(
    '/api/notifications/dispatch',
    requireVerifiedPortalUser(),
    async (req: AuthenticatedRequest, res: Response) => {
      const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL?.trim() || '';
      if (!webhookUrl || !isSafeWebhookUrl(webhookUrl)) {
        res.json({
          providerConfigured: false,
          externalDelivered: false,
          message:
            'Stored in internal notification center. External Email/SMS webhook credentials are not configured.',
        });
        return;
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.slice(0, 160) : 'School Platform Alert';
      const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, 600) : '';
      const eventType = typeof req.body?.eventType === 'string' ? req.body.eventType.slice(0, 60) : 'general';

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (process.env.NOTIFICATION_WEBHOOK_TOKEN) {
          headers.Authorization = `Bearer ${process.env.NOTIFICATION_WEBHOOK_TOKEN}`;
        }
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            eventType,
            title,
            message,
            schoolId: req.staffEntry?.schoolId || req.parentEntry?.schoolId || DEFAULT_SCHOOL_ID,
            timestamp: new Date().toISOString(),
          }),
        });
        res.json({
          providerConfigured: true,
          externalDelivered: resp.ok,
          statusCode: resp.status,
        });
      } catch {
        res.status(502).json({
          providerConfigured: true,
          externalDelivered: false,
          message: 'External notification webhook delivery failed.',
        });
      }
    },
  );

  // --- Phase 3 & 4: Online Payment Gateway (Razorpay Test/Live Server Integration for Finance Staff + Linked Parents) ---
  app.get('/api/payments/gateway-status', requirePaymentAuthorizedUser(), (_req: AuthenticatedRequest, res: Response) => {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
    const gatewayConfigured = Boolean(keyId && keySecret);

    res.json({
      gatewayConfigured,
      provider: 'razorpay',
      keyId: gatewayConfigured ? keyId : '',
      testMode: keyId.startsWith('rzp_test_') || !gatewayConfigured,
      webhookConfigured: Boolean(webhookSecret),
      requiredEnvVars: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'],
    });
  });

  app.post('/api/payments/create-order', requirePaymentAuthorizedUser(), async (req: AuthenticatedRequest, res: Response) => {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
    if (!keyId || !keySecret) {
      res.status(503).json({
        error:
          'Online payment gateway is not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment variables to enable online checkout.',
        gatewayConfigured: false,
        requiredEnvVars: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'],
      });
      return;
    }

    const amountPaise = Number(req.body?.amountPaise);
    const assignmentId = typeof req.body?.assignmentId === 'string' ? req.body.assignmentId.trim() : '';
    const installmentId = typeof req.body?.installmentId === 'string' ? req.body.installmentId.trim() : undefined;
    const studentDocId = typeof req.body?.studentDocId === 'string' ? req.body.studentDocId.trim() : '';
    const studentName = typeof req.body?.studentName === 'string' ? req.body.studentName.trim().slice(0, 120) : 'Student';
    const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim().slice(0, 128) : '';
    const currency = 'INR';

    if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > 100000000) {
      res.status(400).json({ error: 'Invalid payment amount. Expected positive integer paise.' });
      return;
    }
    if (!assignmentId || !studentDocId || !idempotencyKey) {
      res.status(400).json({ error: 'Missing required fields: assignmentId, studentDocId, and idempotencyKey.' });
      return;
    }

    if (!req.staffEntry && req.parentEntry && !req.parentEntry.linkedStudentDocIds.includes(studentDocId)) {
      res.status(403).json({ error: 'Forbidden: Parents can only pay fees for their own linked children.' });
      return;
    }

    const orders = loadPaymentOrders();
    const existingByIdem = Object.values(orders).find(
      (o) => o.idempotencyKey === idempotencyKey && o.assignmentId === assignmentId,
    );
    if (existingByIdem) {
      res.json({
        orderCode: existingByIdem.orderCode,
        providerOrderId: existingByIdem.providerOrderId,
        amountPaise: existingByIdem.amountPaise,
        currency: existingByIdem.currency,
        keyId,
        idempotentReplay: true,
      });
      return;
    }

    const orderCode = `ORD-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    try {
      const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzResp = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency,
          receipt: orderCode,
          notes: {
            schoolId: req.staffEntry?.schoolId || DEFAULT_SCHOOL_ID,
            assignmentId,
            studentDocId,
            idempotencyKey,
          },
        }),
      });

      const rzData = (await rzResp.json()) as { id?: string; error?: { description?: string } };
      if (!rzResp.ok || !rzData.id) {
        res.status(502).json({
          error: rzData?.error?.description || 'Failed to create order with Razorpay API.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const record: PaymentOrderLedgerRecord = {
        orderCode,
        providerOrderId: rzData.id,
        provider: 'razorpay',
        schoolId: req.staffEntry?.schoolId || DEFAULT_SCHOOL_ID,
        assignmentId,
        installmentId,
        studentDocId,
        studentName,
        amountPaise,
        currency,
        status: 'created',
        idempotencyKey,
        createdByEmail: req.user?.email?.toLowerCase() || '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      orders[rzData.id] = record;
      savePaymentOrders(orders);

      res.status(201).json({
        orderCode,
        providerOrderId: rzData.id,
        amountPaise,
        currency,
        keyId,
        idempotentReplay: false,
      });
    } catch {
      res.status(502).json({ error: 'Network error connecting to Razorpay Orders API.' });
    }
  });

  app.post('/api/payments/verify', requirePaymentAuthorizedUser(), (req: AuthenticatedRequest, res: Response) => {
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
    if (!keySecret) {
      res.status(503).json({ error: 'Payment gateway secret is not configured on the server.' });
      return;
    }

    const providerOrderId = typeof req.body?.razorpay_order_id === 'string' ? req.body.razorpay_order_id.trim() : '';
    const providerPaymentId = typeof req.body?.razorpay_payment_id === 'string' ? req.body.razorpay_payment_id.trim() : '';
    const signature = typeof req.body?.razorpay_signature === 'string' ? req.body.razorpay_signature.trim() : '';
    const expectedAmountPaise = Number(req.body?.expectedAmountPaise);

    if (!providerOrderId || !providerPaymentId || !signature) {
      res.status(400).json({ error: 'Missing required payment verification fields.' });
      return;
    }

    const orders = loadPaymentOrders();
    const order = orders[providerOrderId];
    if (!order) {
      res.status(404).json({ error: 'Payment order not found on server.' });
      return;
    }

    if (
      !req.staffEntry &&
      req.parentEntry &&
      !req.parentEntry.linkedStudentDocIds.includes(order.studentDocId) &&
      order.createdByEmail !== (req.user?.email?.toLowerCase() || '')
    ) {
      res.status(403).json({ error: 'Forbidden: Payment order does not belong to your linked student records.' });
      return;
    }

    if (Number.isInteger(expectedAmountPaise) && expectedAmountPaise !== order.amountPaise) {
      res.status(400).json({ error: 'Payment amount mismatch against authoritative server order.' });
      return;
    }

    if (!verifyHmacHex(keySecret, `${providerOrderId}|${providerPaymentId}`, signature)) {
      order.status = 'failed';
      order.failureReason = 'HMAC-SHA256 signature verification failed';
      order.updatedAt = new Date().toISOString();
      orders[providerOrderId] = order;
      savePaymentOrders(orders);
      res.status(400).json({ error: 'Invalid payment signature. Verification rejected.' });
      return;
    }

    if (order.status === 'paid') {
      res.json({
        verified: true,
        alreadyProcessed: true,
        orderCode: order.orderCode,
        providerOrderId,
        providerPaymentId: order.providerPaymentId || providerPaymentId,
        amountPaise: order.amountPaise,
      });
      return;
    }

    order.status = 'paid';
    order.providerPaymentId = providerPaymentId;
    order.updatedAt = new Date().toISOString();
    orders[providerOrderId] = order;
    savePaymentOrders(orders);

    res.json({
      verified: true,
      alreadyProcessed: false,
      orderCode: order.orderCode,
      providerOrderId,
      providerPaymentId,
      amountPaise: order.amountPaise,
    });
  });

  app.post('/api/payments/webhook', (req: AuthenticatedRequest, res: Response) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
    if (!webhookSecret) {
      res.status(503).json({ error: 'Webhook verification secret is not configured.' });
      return;
    }

    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawPayload = req.rawBody ? req.rawBody : Buffer.from(JSON.stringify(req.body || {}), 'utf8');
    if (!verifyHmacHex(webhookSecret, rawPayload, signature)) {
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const eventId = String(req.headers['x-razorpay-event-id'] || req.body?.event_id || '').trim();
    const eventType = typeof req.body?.event === 'string' ? req.body.event : 'unknown';

    const events = loadProcessedWebhookEvents();
    if (eventId && events[eventId]) {
      res.json({ ok: true, idempotent: true });
      return;
    }

    const paymentEntity = req.body?.payload?.payment?.entity;
    const providerOrderId = typeof paymentEntity?.order_id === 'string' ? paymentEntity.order_id : '';
    const providerPaymentId = typeof paymentEntity?.id === 'string' ? paymentEntity.id : '';
    const orders = loadPaymentOrders();
    if (providerOrderId && orders[providerOrderId]) {
      const order = orders[providerOrderId];
      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        if (Number(paymentEntity?.amount) === order.amountPaise) {
          order.status = 'paid';
          order.providerPaymentId = providerPaymentId;
        }
      } else if (eventType === 'payment.failed') {
        if (order.status !== 'paid') {
          order.status = 'failed';
          order.failureReason = typeof paymentEntity?.error_description === 'string' ? paymentEntity.error_description : 'Gateway failure';
        }
      }
      order.updatedAt = new Date().toISOString();
      orders[providerOrderId] = order;
      savePaymentOrders(orders);
    }

    if (eventId) {
      events[eventId] = { eventType, processedAt: new Date().toISOString() };
      saveProcessedWebhookEvents(events);
    }

    res.json({ ok: true, eventType });
  });

  // Serve public uploaded CMS assets securely (NOT student/application documents)
  app.get('/uploads/:subpath(*)', (req: Request, res: Response) => {
    const relPath = req.params.subpath;
    if (!relPath || relPath.includes('..') || !/^[a-zA-Z0-9/._-]+$/.test(relPath)) {
      res.status(400).send('Invalid file path');
      return;
    }

    const resolved = path.resolve(UPLOADS_DIR, relPath);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).send('File not found');
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.query.download === '1') {
      res.download(resolved);
      return;
    }
    res.sendFile(resolved);
  });

  // SEO endpoints: robots.txt and XML sitemap
  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin/',
        'Disallow: /teacher/',
        'Disallow: /parent/',
        'Disallow: /portal/',
        'Disallow: /api/private-files/',
        'Disallow: /api/portal-files/',
        `Sitemap: ${baseUrl.replace(/\/$/, '')}/sitemap.xml`,
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const routes = [
      '/',
      '/about',
      '/vision-mission',
      '/chairman-message',
      '/principal-message',
      '/management-committee',
      '/academics',
      '/classes-offered',
      '/curriculum',
      '/academic-calendar',
      '/admissions',
      '/admission-application',
      '/admission-process',
      '/admission-guidelines',
      '/fee-structure',
      '/facilities',
      '/gallery',
      '/news-events',
      '/notices',
      '/achievements',
      '/mandatory-disclosure',
      '/downloads',
      '/contact',
    ];

    const today = new Date().toISOString().split('T')[0];
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...routes.map(
        (route) =>
          `  <url><loc>${baseUrl}${route}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>`,
      ),
      '</urlset>',
    ].join('\n');

    res.type('application/xml').send(xml);
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`School CMS & Admissions Platform running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
