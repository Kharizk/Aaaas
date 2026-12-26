// StoreFlow is the base/unified app. Small + capital data live in project
// gen-lang-client-0926356161 (different Firestore database ids); connect
// directly, no data migration, sources untouched.
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';

const rezoraApp = initializeApp(
  {
    apiKey: firebaseConfig.apiKey,
    authDomain: firebaseConfig.authDomain,
    projectId: firebaseConfig.projectId,
    storageBucket: firebaseConfig.storageBucket,
    messagingSenderId: firebaseConfig.messagingSenderId,
    appId: firebaseConfig.appId,
  },
  'rezora-sections'
);
export const rezoraAuth = getAuth(rezoraApp);
export const smallDb = getFirestore(rezoraApp, 'ai-studio-rezora-35e3343c-a74c-4953-ac77-9b9792c23bd9');
export const capitalDb = getFirestore(rezoraApp, 'ai-studio-daef197e-37b2-4629-9fa7-f9ca6a80acd8');
