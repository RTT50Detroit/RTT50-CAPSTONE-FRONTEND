import { useEffect, useState } from 'react';
import axios from 'axios';

const MemberReports = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const apiUrl = (import.meta.env.VITE_APP_BASE_URL || '').replace(/\/$/, '');
  const token = localStorage.getItem('authToken');

  useEffect(() => {
    let active = true;
    axios.get(`${apiUrl}/api/members/safety/reports`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(({ data }) => {
      if (!Array.isArray(data?.reports)) throw new Error('Invalid report list response.');
      if (active) setReports(data.reports);
    }).catch((requestError) => {
      console.error('Failed to load reports:', requestError.name, requestError.response?.status);
      if (active) setError('Reports could not be loaded.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [apiUrl, token]);

  const updateStatus = async (id, status) => {
    setBusy(id);
    setError('');
    try {
      const { data } = await axios.patch(`${apiUrl}/api/members/safety/reports/${id}`, { status }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setReports((current) => current.map((report) => report._id === id ? { ...report, ...data.report } : report));
    } catch (requestError) {
      console.error('Failed to update report:', requestError.name, requestError.response?.status);
      setError(requestError.response?.data?.message || 'The report could not be updated.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="page-content game-interface">
      <h1>Member Reports</h1>
      {error && <p role="alert">{error}</p>}
      {loading ? <p>Loading reports...</p> : reports.length === 0 ? <p>No reports yet.</p> :
        reports.map((report) => (
          <article key={report._id}>
            <h2>{report.status === 'open' ? 'Open Report' : 'Resolved Report'}</h2>
            <p>Reporter: {report.reporterName || 'Unavailable Member'} ({report.reporterId})</p>
            <p>Reported Member: {report.targetName || 'Unavailable Member'} ({report.targetId})</p>
            <p>{report.reason}</p>
            <time dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleString()}</time>
            <div>
              <button type="button" disabled={busy === report._id}
                  onClick={() => updateStatus(report._id, report.status === 'open' ? 'resolved' : 'open')}>
                {report.status === 'open' ? 'Mark Resolved' : 'Reopen Report'}
              </button>
            </div>
          </article>
        ))}
    </main>
  );
};

export default MemberReports;
