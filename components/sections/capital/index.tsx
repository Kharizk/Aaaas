// Rezora capital (الكبير) sections for the unified app. Each takes the
// signed-in user's email; all data flows through capitalDb
// (../../lib/sourceDbs) under the unified Google login — no sign-in inside
// the section, no iframe.
export { PendingSection } from './PendingSection';
export { PayrollSection } from './PayrollSection';
export { AttendanceSection } from './AttendanceSection';
