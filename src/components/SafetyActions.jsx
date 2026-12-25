import { useState } from 'react';
import axios from 'axios';
import PropTypes from 'prop-types';

const SafetyActions = ({ memberId, onBlocked }) => {
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const apiUrl = (import.meta.env.VITE_APP_BASE_URL || '').replace(/\/$/, '');
  const auth = { headers: { Authorization: `Bearer ${localStorage.getItem('authToken')}` } };

  const block = async () => {
    if (!window.confirm('Block this member? You will no longer be able to message each other.')) return;
    setBusy(true);
    setError('');
    try {
      await axios.put(`${apiUrl}/api/members/safety/blocks/${encodeURIComponent(memberId)}`, null, auth);
      onBlocked();
    } catch (requestError) {
      console.error('Failed to block member:', requestError.name, requestError.response?.status);
      setError(requestError.response?.data?.message || 'The member could not be blocked.');
    } finally {
      setBusy(false);
    }
  };

  const report = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await axios.post(`${apiUrl}/api/members/safety/reports/${encodeURIComponent(memberId)}`, {
        reason,
      }, auth);
      onBlocked();
    } catch (requestError) {
      console.error('Failed to report member:', requestError.name, requestError.response?.status);
      setError(requestError.response?.data?.message || 'The report could not be submitted.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="member-safety-actions">
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={busy} onClick={block}>Block Member</button>
      <button type="button" disabled={busy} aria-expanded={reporting}
          onClick={() => setReporting((open) => !open)}>Report Member</button>
      {reporting && (
        <form onSubmit={report}>
          <label>
            Report Details
            <textarea required maxLength={1000} value={reason}
                onChange={(event) => setReason(event.target.value)} />
          </label>
          <p>Submitting this report also blocks the member.</p>
          <button type="submit" disabled={busy || !reason.trim()}>Report and Block</button>
        </form>
      )}
    </div>
  );
};

SafetyActions.propTypes = {
  memberId: PropTypes.string.isRequired,
  onBlocked: PropTypes.func.isRequired,
};

export default SafetyActions;
