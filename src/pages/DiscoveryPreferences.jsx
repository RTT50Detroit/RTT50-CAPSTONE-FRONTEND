import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './css/discovery_preferences.css';

const lifestyle = [
  ['never', 'Never'], ['sometimes', 'Sometimes'], ['regularly', 'Regularly'],
];
const yesNo = [['yes', 'Yes'], ['no', 'No']];
const religions = [
  ['agnostic', 'Agnostic'], ['atheist', 'Atheist'], ['buddhist', 'Buddhist'],
  ['christian', 'Christian'], ['hindu', 'Hindu'], ['jewish', 'Jewish'],
  ['muslim', 'Muslim'], ['sikh', 'Sikh'], ['spiritual', 'Spiritual'],
  ['no-religion', 'No Religion'], ['other', 'Other'],
];
const sexes = [['male', 'Male'], ['female', 'Female'], ['intersex', 'Intersex'], ['other', 'Other']];
const answerFields = [
  ['smoking', 'Smoking', lifestyle],
  ['marijuana', 'Marijuana', lifestyle],
  ['drinking', 'Drinking', lifestyle],
  ['religion', 'Religion', religions],
  ['hasPets', 'Have Pets', yesNo],
  ['wantsPets', 'Open to Pets in the Future', yesNo],
  ['hasChildren', 'Have Children', yesNo],
  ['wantsChildren', 'Want Children in the Future', yesNo],
];
const preferenceFields = [['gender', 'Sex', sexes], ...answerFields];
const emptyAnswers = Object.fromEntries(answerFields.map(([key]) => [key, '']));
const emptyChoices = Object.fromEntries(preferenceFields.map(([key]) => [key, []]));

const DiscoveryPreferences = () => {
  const navigate = useNavigate();
  const [answers, setAnswers] = useState({ ...emptyAnswers, heightCm: '' });
  const [choices, setChoices] = useState(emptyChoices);
  const [intents, setIntents] = useState([]);
  const [age, setAge] = useState({ min: 21, max: 120 });
  const [height, setHeight] = useState({ min: '', max: '' });
  const [anyHeight, setAnyHeight] = useState(false);
  const [dateParent, setDateParent] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const apiUrl = (import.meta.env.VITE_APP_BASE_URL || '').replace(/\/$/, '');
  const token = localStorage.getItem('authToken');

  useEffect(() => {
    let active = true;
    axios.get(`${apiUrl}/api/members/discovery/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(({ data }) => {
      if (!active) return;
      if (!data || !Object.hasOwn(data, 'profile')) throw new Error('Invalid discovery profile response.');
      if (data.profile === null) return;
      if (!data.profile || typeof data.profile !== 'object') throw new Error('Invalid discovery profile response.');
      const { answers: savedAnswers, preferences } = data.profile;
      if (!savedAnswers || typeof savedAnswers.heightCm !== 'number' ||
          !answerFields.every(([key]) => typeof savedAnswers[key] === 'string') ||
          !preferences || !Array.isArray(preferences.intents) ||
          !preferences.age || typeof preferences.age.min !== 'number' ||
          typeof preferences.age.max !== 'number' ||
          (preferences.heightCm !== null && (!preferences.heightCm ||
            typeof preferences.heightCm.min !== 'number' || typeof preferences.heightCm.max !== 'number')) ||
          typeof preferences.openToDatingParent !== 'boolean' ||
          !preferenceFields.every(([key]) => preferences[key] === null || Array.isArray(preferences[key]))) {
        throw new Error('Invalid discovery profile response.');
      }
      setAnswers(savedAnswers);
      setChoices(Object.fromEntries(preferenceFields.map(([key]) => [key, preferences[key]])));
      setIntents(preferences.intents);
      setAge(preferences.age);
      setHeight(preferences.heightCm || { min: '', max: '' });
      setAnyHeight(preferences.heightCm === null);
      setDateParent(preferences.openToDatingParent ? 'yes' : 'no');
    }).catch((requestError) => {
      console.error('Failed to load discovery preferences:', requestError.name, requestError.response?.status);
      if (active) {
        setLoadFailed(true);
        setError('Your discovery preferences could not be loaded.');
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [apiUrl, token]);

  const toggle = (current, value) => current.includes(value)
    ? current.filter((entry) => entry !== value)
    : [...current, value];

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!intents.length) {
      setError('Choose dating, friendship, or both.');
      return;
    }
    if (!anyHeight && (height.min === '' || height.max === '')) {
      setError('Enter both height limits or choose no height preference.');
      return;
    }
    if (preferenceFields.some(([key]) => choices[key] !== null && choices[key].length === 0)) {
      setError('Choose acceptable answers or No Preference for each category.');
      return;
    }
    setSaving(true);
    setError('');
    const preferences = {
      ...choices,
      intents,
      age: { min: Number(age.min), max: Number(age.max) },
      heightCm: anyHeight ? null : { min: Number(height.min), max: Number(height.max) },
      openToDatingParent: dateParent === 'yes',
    };
    try {
      await axios.put(`${apiUrl}/api/members/discovery/profile`, {
        answers: { ...answers, heightCm: Number(answers.heightCm) },
        preferences,
      }, { headers: { Authorization: `Bearer ${token}` } });
      navigate('/dashboard');
    } catch (requestError) {
      console.error('Failed to save discovery preferences:', requestError.name, requestError.response?.status);
      setError(requestError.response?.data?.message || 'Your preferences could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <main className="page-content"><p>Loading your preferences...</p></main>;
  return (
    <main className="page-content discovery-settings game-interface">
      <div>
        <Link to="/dashboard">Back to Roster</Link>
        <h1>Discovery Preferences</h1>
        <p>Complete your profile and choose whom you would like to meet. Your answers appear on compatible profiles.</p>
      </div>
      {error && <p role="alert">{error}</p>}
      {!loadFailed && <form onSubmit={handleSubmit}>
        <section>
          <h2>About You</h2>
          <p>All profile answers are required.</p>
          <label>
            Height in Centimeters
            <input type="number" min="50" max="275" required value={answers.heightCm}
                onChange={(event) => setAnswers({ ...answers, heightCm: event.target.value })} />
          </label>
          {answerFields.map(([key, label, options]) => (
            <label key={key}>
              {label}
              <select required value={answers[key]} onChange={(event) => setAnswers({
                ...answers, [key]: event.target.value,
              })}>
                <option value="">Choose an Answer</option>
                {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
          ))}
          <label>
            Open to Dating Someone With Children
            <select required value={dateParent} onChange={(event) => setDateParent(event.target.value)}>
              <option value="">Choose an Answer</option>
              {yesNo.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <p>“Other” is one religion category; it does not mean members share the same faith.</p>
        </section>
        <section>
          <h2>Who You Want to Meet</h2>
          <fieldset>
            <legend>Connection Type</legend>
            {[['date', 'Dating'], ['friend', 'Friendship']].map(([value, label]) => (
              <label key={value}>
                <input type="checkbox" checked={intents.includes(value)}
                    onChange={() => setIntents(toggle(intents, value))} /> {label}
              </label>
            ))}
          </fieldset>
          <div className="discovery-range">
            <label>Minimum Age<input required type="number" min="21" max="120" value={age.min}
                onChange={(event) => setAge({ ...age, min: event.target.value })} /></label>
            <label>Maximum Age<input required type="number" min="21" max="120" value={age.max}
                onChange={(event) => setAge({ ...age, max: event.target.value })} /></label>
            <label>Minimum Height in Centimeters<input type="number" min="50" max="275" disabled={anyHeight} value={height.min}
                onChange={(event) => setHeight({ ...height, min: event.target.value })} /></label>
            <label>Maximum Height in Centimeters<input type="number" min="50" max="275" disabled={anyHeight} value={height.max}
                onChange={(event) => setHeight({ ...height, max: event.target.value })} /></label>
            <label><input type="checkbox" checked={anyHeight}
                onChange={(event) => setAnyHeight(event.target.checked)} /> No Height Preference</label>
          </div>
          <p>For each category below, select acceptable answers or choose No Preference.</p>
          {preferenceFields.map(([key, label, options]) => (
            <fieldset key={key}>
              <legend>{label}</legend>
              <label>
                <input type="checkbox" checked={choices[key] === null}
                    onChange={(event) => setChoices({
                      ...choices, [key]: event.target.checked ? null : [],
                    })} /> No Preference
              </label>
              {options.map(([value, name]) => (
                <label key={value}>
                  <input type="checkbox" checked={choices[key]?.includes(value) || false}
                      onChange={() => setChoices({
                        ...choices, [key]: toggle(choices[key] || [], value),
                      })} /> {name}
                </label>
              ))}
            </fieldset>
          ))}
        </section>
        <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Preferences'}</button>
      </form>}
    </main>
  );
};

export default DiscoveryPreferences;
