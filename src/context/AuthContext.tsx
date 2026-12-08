import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  db,
  DEFAULT_SCHOOL_ID,
  googleAuthProvider,
} from '../lib/firebase';
import {
  OperatorTaskPermission,
  ParentAccount,
  StaffRoleType,
  TeacherProfile,
  UserRole,
} from '../types/cms';

const VALID_STAFF_ROLES: StaffRoleType[] = [
  'super_admin',
  'school_admin',
  'accountant',
  'teacher',
  'attendance_officer',
  'admission_officer',
  'data_entry_operator',
  'content_editor',
];

interface AuthContextValue {
  user: User | null;
  role: UserRole;
  assignedClasses: string[];
  taskPermissions: OperatorTaskPermission[];
  schoolId: string;
  authReady: boolean;
  isStaff: boolean;
  isParent: boolean;
  isSuperAdmin: boolean;
  isSchoolAdmin: boolean;
  isAccountant: boolean;
  isAttendanceOfficer: boolean;
  isAdmissionOfficer: boolean;
  isTeacher: boolean;
  isDataEntryOperator: boolean;
  isContentEditor: boolean;
  parentAccount: ParentAccount | null;
  teacherProfile: TeacherProfile | null;
  canAccessAdmissions: boolean;
  canEditStudents: boolean;
  canViewStudents: boolean;
  canManageCms: boolean;
  canMarkAttendance: boolean;
  canManageAttendance: boolean;
  canCorrectAttendance: boolean;
  canAccessFees: boolean;
  canManageFeesMaster: boolean;
  canCollectFees: boolean;
  canApproveConcessions: boolean;
  canModifyPaymentSettings: boolean;
  canAccessTeacherPortal: boolean;
  canAccessParentPortal: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmailPassword: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  role: 'viewer',
  assignedClasses: [],
  taskPermissions: [],
  schoolId: DEFAULT_SCHOOL_ID,
  authReady: false,
  isStaff: false,
  isParent: false,
  isSuperAdmin: false,
  isSchoolAdmin: false,
  isAccountant: false,
  isAttendanceOfficer: false,
  isAdmissionOfficer: false,
  isTeacher: false,
  isDataEntryOperator: false,
  isContentEditor: false,
  parentAccount: null,
  teacherProfile: null,
  canAccessAdmissions: false,
  canEditStudents: false,
  canViewStudents: false,
  canManageCms: false,
  canMarkAttendance: false,
  canManageAttendance: false,
  canCorrectAttendance: false,
  canAccessFees: false,
  canManageFeesMaster: false,
  canCollectFees: false,
  canApproveConcessions: false,
  canModifyPaymentSettings: false,
  canAccessTeacherPortal: false,
  canAccessParentPortal: false,
  authError: null,
  signInWithGoogle: async () => {},
  signInWithEmailPassword: async () => {},
  sendPasswordReset: async () => {},
  signOut: async () => {},
  refreshRole: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('viewer');
  const [assignedClasses, setAssignedClasses] = useState<string[]>([]);
  const [taskPermissions, setTaskPermissions] = useState<OperatorTaskPermission[]>([]);
  const [schoolId, setSchoolId] = useState<string>(DEFAULT_SCHOOL_ID);
  const [parentAccount, setParentAccount] = useState<ParentAccount | null>(null);
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const resolveUserRole = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser || !firebaseUser.email || !firebaseUser.emailVerified) {
      setRole('viewer');
      setAssignedClasses([]);
      setTaskPermissions([]);
      setSchoolId(DEFAULT_SCHOOL_ID);
      setParentAccount(null);
      setTeacherProfile(null);
      return;
    }

    const email = firebaseUser.email.toLowerCase();
    let resolvedRole: UserRole = 'viewer';
    let resolvedClasses: string[] = [];
    let resolvedTasks: OperatorTaskPermission[] = [];
    let resolvedSchoolId = DEFAULT_SCHOOL_ID;
    let resolvedParentAcc: ParentAccount | null = null;
    let resolvedTeacherProf: TeacherProfile | null = null;

    if (email === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()) {
      resolvedRole = 'super_admin';
      resolvedTasks = ['attendance', 'fees'];
    } else {
      try {
        const inviteSnap = await getDoc(doc(db, 'staffInvites', email));
        if (inviteSnap.exists()) {
          const inviteData = inviteSnap.data();
          if (
            inviteData.active === true &&
            VALID_STAFF_ROLES.includes(inviteData.role as StaffRoleType)
          ) {
            resolvedRole = inviteData.role as UserRole;
            resolvedSchoolId =
              typeof inviteData.schoolId === 'string' && inviteData.schoolId
                ? inviteData.schoolId
                : DEFAULT_SCHOOL_ID;
            if (Array.isArray(inviteData.assignedClasses)) {
              resolvedClasses = inviteData.assignedClasses.filter(
                (c: unknown): c is string => typeof c === 'string' && c.trim().length > 0,
              );
            }
            if (Array.isArray(inviteData.taskPermissions)) {
              resolvedTasks = inviteData.taskPermissions.filter(
                (t: unknown): t is OperatorTaskPermission => t === 'attendance' || t === 'fees',
              );
            }
          }
        }
      } catch {
        resolvedRole = 'viewer';
      }

      if (resolvedRole === 'teacher') {
        try {
          const tSnap = await getDocs(
            query(
              collection(db, 'teachers'),
              where('schoolId', '==', resolvedSchoolId),
              where('email', '==', email),
            ),
          );
          if (!tSnap.empty) {
            const d = tSnap.docs[0];
            const data = d.data() as Omit<TeacherProfile, 'id'>;
            resolvedTeacherProf = { id: d.id, ...data };
            if (Array.isArray(data.assignedClasses) && data.assignedClasses.length > 0) {
              resolvedClasses = Array.from(new Set([...resolvedClasses, ...data.assignedClasses]));
            }
          }
        } catch {
          // Non-fatal if teacher profile lookup fails
        }
      }

      if (resolvedRole === 'viewer') {
        try {
          const parentSnap = await getDoc(doc(db, 'parentAccounts', email));
          if (parentSnap.exists()) {
            const pData = parentSnap.data() as ParentAccount;
            if (pData.accountStatus === 'active') {
              resolvedRole = 'parent';
              resolvedSchoolId = pData.schoolId || DEFAULT_SCHOOL_ID;
              resolvedParentAcc = { ...pData, id: parentSnap.id };
            }
          }
        } catch {
          // Non-fatal if user is not an active parent
        }
      }
    }

    setRole(resolvedRole);
    setAssignedClasses(resolvedClasses);
    setTaskPermissions(resolvedTasks);
    setSchoolId(resolvedSchoolId);
    setParentAccount(resolvedParentAcc);
    setTeacherProfile(resolvedTeacherProf);

    try {
      const userRef = doc(db, 'users', firebaseUser.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: firebaseUser.uid,
          email,
          displayName: (firebaseUser.displayName || email.split('@')[0]).slice(0, 120),
          schoolId: resolvedSchoolId,
          role: resolvedRole,
          assignedClasses: resolvedClasses,
          taskPermissions: resolvedTasks,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal if profile sync is restricted for non-super-admins
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await resolveUserRole(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [resolveUserRole]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await resolveUserRole(cred.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
      throw err;
    }
  };

  const signInWithEmailPassword = async (email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!cred.user.emailVerified) {
        const err = new Error('Please verify your email address before accessing school portals.');
        setAuthError(err.message);
        await firebaseSignOut(auth);
        throw err;
      }
      await resolveUserRole(cred.user);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg =
        code === 'auth/operation-not-allowed'
          ? 'Email/Password sign-in is not enabled on Firebase Auth. Please use Google Sign-In or ask your Super Admin to enable Email/Password in Firebase Console.'
          : err instanceof Error
            ? err.message
            : 'Unable to sign in with email and password.';
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const sendPasswordReset = async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg =
        code === 'auth/operation-not-allowed'
          ? 'Email/Password provider is not enabled in Firebase Authentication Console. Users sign in using Google Sign-In.'
          : err instanceof Error
            ? err.message
            : 'Failed to send password reset email.';
      throw new Error(msg);
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setRole('viewer');
    setAssignedClasses([]);
    setTaskPermissions([]);
    setSchoolId(DEFAULT_SCHOOL_ID);
    setParentAccount(null);
    setTeacherProfile(null);
  };

  const refreshRole = async () => {
    await resolveUserRole(auth.currentUser);
  };

  const isSuperAdmin = role === 'super_admin';
  const isSchoolAdmin = role === 'super_admin' || role === 'school_admin';
  const isAccountant = role === 'accountant';
  const isAttendanceOfficer = role === 'attendance_officer';
  const isAdmissionOfficer = role === 'admission_officer';
  const isTeacher = role === 'teacher';
  const isDataEntryOperator = role === 'data_entry_operator';
  const isContentEditor = role === 'content_editor';
  const isParent = role === 'parent' && parentAccount?.accountStatus === 'active';

  const hasOperatorAttendance = isDataEntryOperator && taskPermissions.includes('attendance');
  const hasOperatorFees = isDataEntryOperator && taskPermissions.includes('fees');

  const canAccessAdmissions = isSchoolAdmin || isAdmissionOfficer;
  const canEditStudents = isSchoolAdmin || isDataEntryOperator;
  const canViewStudents =
    isSchoolAdmin ||
    isAdmissionOfficer ||
    isDataEntryOperator ||
    isTeacher ||
    isAttendanceOfficer ||
    isAccountant;
  const canManageCms = isSchoolAdmin || isContentEditor;

  const canManageAttendance = isSchoolAdmin || isAttendanceOfficer || hasOperatorAttendance;
  const canMarkAttendance = canManageAttendance || isTeacher;
  const canCorrectAttendance = isSchoolAdmin || isAttendanceOfficer;

  const canAccessFees = isSchoolAdmin || isAccountant || hasOperatorFees;
  const canManageFeesMaster = isSchoolAdmin || isAccountant;
  const canCollectFees = isSchoolAdmin || isAccountant || hasOperatorFees;
  const canApproveConcessions = isSchoolAdmin || isAccountant;
  const canModifyPaymentSettings = isSchoolAdmin;
  const canAccessTeacherPortal = isTeacher || isSchoolAdmin;
  const canAccessParentPortal = isParent;
  const isStaff = role !== 'viewer' && role !== 'parent';

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        assignedClasses,
        taskPermissions,
        schoolId,
        authReady,
        isStaff,
        isParent,
        isSuperAdmin,
        isSchoolAdmin,
        isAccountant,
        isAttendanceOfficer,
        isAdmissionOfficer,
        isTeacher,
        isDataEntryOperator,
        isContentEditor,
        parentAccount,
        teacherProfile,
        canAccessAdmissions,
        canEditStudents,
        canViewStudents,
        canManageCms,
        canMarkAttendance,
        canManageAttendance,
        canCorrectAttendance,
        canAccessFees,
        canManageFeesMaster,
        canCollectFees,
        canApproveConcessions,
        canModifyPaymentSettings,
        canAccessTeacherPortal,
        canAccessParentPortal,
        authError,
        signInWithGoogle,
        signInWithEmailPassword,
        sendPasswordReset,
        signOut,
        refreshRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
