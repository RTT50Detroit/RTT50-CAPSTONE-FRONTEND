import { useEffect, useState } from 'react';
import axios from 'axios';
import PropTypes from 'prop-types';
import { getAuthToken, isMasterUser } from '../../utils/auth.js';
import { MINIMUM_AGE } from '../../utils/age.js';

const normalizeHobbies = (hobbies) => (
  Array.isArray(hobbies) ? hobbies : hobbies ? [hobbies] : []
);

const getResumeUrl = (url) => {
  const trimmedUrl = url.trim();
  return trimmedUrl.replace(
      /^https?:\/\/relationshipresume\.tigerhost\.domains(?=\/|$)/i,
      'https://relationshipresume.tigerhost.domains',
  );
};

const MemberInfo = ({
  user, memberId, canEdit, onSaved, editRequested, onEditRequestHandled,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    age: '',
    gender: '',
    occupation: '',
    hobbies: '',
  });

  useEffect(() => {
    setForm({
      age: user?.age ?? '',
      gender: user?.gender || '',
      occupation: user?.occupation || '',
      hobbies: normalizeHobbies(user?.hobbies).join(', '),
    });
  }, [user]);

  useEffect(() => {
    if (!editRequested || !canEdit) return;
    setIsEditing(true);
    onEditRequestHandled?.();
  }, [canEdit, editRequested, onEditRequestHandled]);

  if (!user) return <p>No member information found.</p>;

  const relationshipResume = user.links?.find((link) => (
    ['relationship resume', 'the relationship resume'].includes(
        String(link.label || '').trim().toLowerCase(),
    ) && typeof link.url === 'string' && link.url.trim()
  ));

  const handleSave = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    const age = Number(form.age);
    if (!Number.isInteger(age) || age < MINIMUM_AGE || age > 120) {
      setError(`Age must be a whole number between ${MINIMUM_AGE} and 120.`);
      setIsSaving(false);
      return;
    }
    if (!form.gender.trim()) {
      setError('Please select a gender.');
      setIsSaving(false);
      return;
    }

    try {
      const apiUrl = (import.meta.env.VITE_APP_BASE_URL || '').replace(/\/$/, '');
      const isMasterEditingMember = isMasterUser() && memberId;
      const saveUrl = isMasterEditingMember
        ? `${apiUrl}/api/members/${memberId}`
        : `${apiUrl}/api/members/aboutme`;
      const saveMethod = isMasterEditingMember ? 'put' : 'patch';
      const payload = {
        age,
        gender: form.gender.trim(),
        aboutMe: user.aboutMe ?? user.aboutme ?? '',
        occupation: form.occupation.trim(),
        hobbies: form.hobbies.split(',').map((hobby) => hobby.trim()).filter(Boolean),
      };
      const { data } = await axios[saveMethod](
          saveUrl,
          payload,
          { headers: { Authorization: `Bearer ${getAuthToken()}` } },
      );
      onSaved({
        ...user,
        ...(data.profile || data.member || {}),
        age,
        gender: form.gender.trim(),
        occupation: form.occupation.trim(),
        hobbies: form.hobbies.split(',').map((hobby) => hobby.trim()).filter(Boolean),
      });
      setIsEditing(false);
    } catch (requestError) {
      console.error('Error updating profile details:', requestError);
      setError(requestError.response?.data?.message ||
        'Unable to update your profile details. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
      <section className="user-info-container">
        <p className="profile-detail-label">Member Details</p>
        <h2>{user.name || 'Unnamed member'}</h2>
        <form className={isEditing ? 'profile-details-form' : ''} onSubmit={handleSave}>
          <div className="additional-info">
            <label>
              <strong>Age:</strong>
              {isEditing ? (
                <input
                    type="number"
                    min={MINIMUM_AGE}
                    max="120"
                    step="1"
                    value={form.age}
                    onChange={(event) => setForm((current) => ({
                      ...current, age: event.target.value,
                    }))}
                    required
                    autoComplete="bday"
                />
              ) : user.age || 'Not provided'}
            </label>
            <label>
              <strong>Gender:</strong>
              {isEditing ? (
                <select
                    value={form.gender}
                    onChange={(event) => setForm((current) => ({
                      ...current, gender: event.target.value,
                    }))}
                    required
                >
                  <option value="">Select Gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="non-binary">Non-Binary</option>
                  <option value="prefer-not-to-say">Prefer Not to Say</option>
                </select>
              ) : user.gender || 'Not provided'}
            </label>
            <label>
              <strong>Occupation:</strong>
              {isEditing ? (
                <input
                    value={form.occupation}
                    onChange={(event) => setForm((current) => ({
                      ...current, occupation: event.target.value,
                    }))}
                    maxLength="120"
                    autoComplete="organization-title"
                />
              ) : user.occupation || 'Not provided'}
            </label>
            <label>
              <strong>Hobbies:</strong>
              {isEditing ? (
                <input
                    value={form.hobbies}
                    onChange={(event) => setForm((current) => ({
                      ...current, hobbies: event.target.value,
                    }))}
                    placeholder="Reading, hiking, cooking"
                    autoComplete="off"
                />
              ) : normalizeHobbies(user.hobbies).join(', ') || 'Not provided'}
            </label>
          </div>
          {relationshipResume && (
            <a
                className="profile-details-resume-badge"
                href={getResumeUrl(relationshipResume.url)}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${user.name || 'member'}'s Relationship Resume`}
                title="Open Relationship Resume"
            >
              <span className="profile-details-resume-mark" aria-hidden="true">RR</span>
              <span>The Relationship Resume</span>
              <span className="profile-details-resume-arrow" aria-hidden="true">↗</span>
            </a>
          )}
          {isEditing && (
            <p className="profile-links-editor">
              Your Relationship Resume link is added automatically when you send your resume from
              The Relationship Resume. It cannot be edited here.
            </p>
          )}
          {isEditing && (
            <>
              <div className="profile-details-actions">
                <button type="submit" disabled={isSaving}>
                  {isSaving ? 'Saving...' : 'Save Details'}
                </button>
                <button type="button" onClick={() => setIsEditing(false)}>Cancel</button>
              </div>
              {error && <p className="profile-edit-error">{error}</p>}
            </>
          )}
        </form>
      </section>
  );
};

export default MemberInfo;

MemberInfo.propTypes = {
  user: PropTypes.shape({
    name: PropTypes.string,
    username: PropTypes.string,
    loginName: PropTypes.string,
    age: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    gender: PropTypes.string,
    aboutMe: PropTypes.string,
    aboutme: PropTypes.string,
    occupation: PropTypes.string,
    hobbies: PropTypes.arrayOf(PropTypes.string),
    links: PropTypes.arrayOf(PropTypes.shape({
      label: PropTypes.string,
      url: PropTypes.string,
    })),
  }),
  canEdit: PropTypes.bool,
  memberId: PropTypes.string,
  onSaved: PropTypes.func,
  editRequested: PropTypes.bool,
  onEditRequestHandled: PropTypes.func,
};