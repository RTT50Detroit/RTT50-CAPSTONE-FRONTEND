import { useEffect, useState } from 'react';
import axios from 'axios';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getCurrentMemberId, hasValidAuthToken } from '../utils/auth.js';
import { POLICY_VERSION, saveCompletion } from '../utils/profileCompletion.js';
import { clearResumeInvite, getResumeInvite } from '../utils/resumeInvite.js';
import { RESUME_URL } from '../content/status.js';
import './css/Policy.css';

const api = (import.meta.env.VITE_APP_BASE_URL || '').replace(/\/$/, '');

export default function ResumeConfirm() {
  const navigate = useNavigate();
  const invite = getResumeInvite();
  const [identity, setIdentity] = useState(null);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [adult, setAdult] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!invite || !hasValidAuthToken()) return;
    const token = localStorage.getItem('authToken');
    axios.post(`${api}/api/integrations/relationship-resume/preview`, { invite }, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then(({ data }) => setIdentity(data)).catch((err) => {
      setError(err.response?.data?.message || 'We could not check your resume. Please try again.');
    });
  }, [invite]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const token = localStorage.getItem('authToken');
      const { data } = await axios.post(`${api}/api/integrations/relationship-resume/claim`, {
        invite, confirmsIdentity: confirmed, confirmsAdult: adult, acceptsPolicies: accepted,
      }, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      localStorage.removeItem('authToken');
      localStorage.setItem('authUser', JSON.stringify(data.user));
      saveCompletion(getCurrentMemberId(), {
        ageVerified: true, policyVersion: POLICY_VERSION, policiesAcceptedAt: new Date().toISOString(),
      });
      clearResumeInvite();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'We could not link your resume. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!hasValidAuthToken()) return <Navigate to="/login" replace />;
  if (!invite) return <Navigate to="/resume-required" replace />;

  return (
    <main className="page-content complete-profile-page">
      <section className="complete-profile-card" aria-labelledby="resume-confirm-title">
        <p className="auth-panel-eyebrow">Relationship Resume</p>
        <h2 id="resume-confirm-title">Confirm Your Information</h2>
        <p>Your information comes from your Relationship Resume. To correct it, return there and send a new invite.</p>
        {error && <p className="error-message" role="alert">{error}</p>}
        {identity && (
          <form onSubmit={submit} className="login-form complete-profile-form">
            <dl>
              <dt>Name</dt><dd>{identity.name}</dd>
              <dt>Date of Birth</dt><dd>{identity.dateOfBirth}</dd>
              <dt>Sex</dt><dd>{identity.sex.charAt(0).toUpperCase() + identity.sex.slice(1)}</dd>
            </dl>
            <label className="policy-check"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} required /><span>I confirm this information is accurate.</span></label>
            <label className="policy-check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} required /><span>I am at least 21 years old.</span></label>
            <label className="policy-check"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required /><span>I agree to the <Link to="/policies/terms" target="_blank">Terms of Service</Link>, <Link to="/policies/privacy" target="_blank">Privacy Policy</Link>, <Link to="/policies/community-guidelines" target="_blank">Community Guidelines</Link>, and <Link to="/policies/age-policy" target="_blank">Age Policy</Link>.</span></label>
            <button type="submit" className="submit-button" disabled={busy}>{busy ? 'Saving...' : 'Confirm and Continue'}</button>
          </form>
        )}
        <p><a href={`${RESUME_URL}account`}>Return to Relationship Resume</a></p>
        {error && <p><Link to="/login">Sign In With Another Account</Link></p>}
      </section>
    </main>
  );
}
