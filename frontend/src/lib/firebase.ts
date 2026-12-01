import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
  type Auth,
} from 'firebase/auth';

// Firebase configuration from environment variables
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.apiKey !== '' &&
  firebaseConfig.projectId &&
  firebaseConfig.projectId !== ''
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
  } catch (err) {
    console.error('Firebase initialization error:', err);
  }
}

/**
 * Initializes invisible reCAPTCHA for Phone Authentication
 */
export function getRecaptchaVerifier(containerId: string = 'recaptcha-container'): RecaptchaVerifier | null {
  if (!auth) return null;
  try {
    // Clear any existing instance on window
    if ((window as any).recaptchaVerifier) {
      try {
        (window as any).recaptchaVerifier.clear();
      } catch {}
    }
    const verifier = new RecaptchaVerifier(auth, containerId, {
      size: 'invisible',
      callback: () => {
        // reCAPTCHA solved — will proceed with submit
      },
      'expired-callback': () => {
        console.warn('reCAPTCHA expired. Please try again.');
      },
    });
    (window as any).recaptchaVerifier = verifier;
    return verifier;
  } catch (err) {
    console.error('Error creating RecaptchaVerifier:', err);
    return null;
  }
}

/**
 * Send real Google SMS OTP to Indian Mobile Number (+91 XXXXXXXXXX)
 */
export async function sendFirebasePhoneOtp(
  phone10Digits: string,
  containerId: string = 'recaptcha-container'
): Promise<ConfirmationResult | null> {
  if (!auth) {
    throw new Error('Firebase is not configured. Please add your Firebase credentials to frontend/.env.');
  }

  const cleanPhone = phone10Digits.replace(/\D/g, '').slice(-10);
  const formattedPhone = `+91${cleanPhone}`;

  const verifier = getRecaptchaVerifier(containerId);
  if (!verifier) {
    throw new Error('Failed to initialize SMS verification widget.');
  }

  return await signInWithPhoneNumber(auth, formattedPhone, verifier);
}

export { auth };
