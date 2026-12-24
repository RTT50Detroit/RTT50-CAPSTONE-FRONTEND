import { Navigate } from 'react-router-dom';
import { hasValidAuthToken } from '../utils/auth.js';
import { getResumeInvite } from '../utils/resumeInvite.js';
import { RESUME_URL } from '../content/status.js';
import './css/Policy.css';

export default function CompleteProfile() {
  if (!hasValidAuthToken()) return <Navigate to="/login" replace />;
  if (getResumeInvite()) return <Navigate to="/resume-confirm" replace />;
  return (
    <main className="page-content complete-profile-page">
      <section className="complete-profile-card">
        <h2>Start With Your Relationship Resume</h2>
        <p>Enter your information on Relationship Resume, then send your resume here to confirm it and accept our policies.</p>
        <a className="submit-button" href={RESUME_URL}>Go to Relationship Resume</a>
      </section>
    </main>
  );
}
