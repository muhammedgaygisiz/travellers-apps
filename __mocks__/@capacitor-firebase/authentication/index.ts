export const FirebaseAuthentication = {
  getCurrentUser: vi.fn(),
  addListener: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  signInWithGoogle: vi.fn(),
  signInWithApple: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  sendEmailVerification: vi.fn(),
  setLanguageCode: vi.fn(),
};
