import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { centimetersToFeetAndInches, centimetersToInches, inchesToCentimeters } from '../utils/height.js';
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
const emptyHeight = () => ({ feet: '', inches: '' });
const totalInches = (height) => Number((Number(height.feet) * 12 + Number(height.inches)).toFixed(2));
const validHeight = (height) => height.feet !== '' && height.inches !== '' &&
  Number.isInteger(Number(height.feet)) && Number(height.feet) >= 0 &&
  Number(height.inches) >= 0 && Number(height.inches) < 12 &&
  totalInches(height) >= 19.69 && totalInches(height) <= 108.27;

const DiscoveryPreferences = () => {
  const navigate = useNavigate();
  const [answers, setAnswers] = useState({ ...emptyAnswers, height: emptyHeight() });
  const [choices, setChoices] = useState(emptyChoices);
  const [intents, setIntents] = useState([]);
  const [age, setAge] = useState({ min: 21, max: 120 });
  const [height, setHeight] = useState({ min: emptyHeight(), max: emptyHeight() });
  const [savedHeightCm, setSavedHeightCm] = useState(null);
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
      const { heightCm, ...otherAnswers } = savedAnswers;
      setAnswers({ ...otherAnswers, height: centimetersToFeetAndInches(heightCm) });
      setChoices(Object.fromEntries(preferenceFields.map(([key]) => [key, preferences[key]])));
      setIntents(preferences.intents);
      setAge(preferences.age);
      setHeight(preferences.heightCm ? {
        min: centimetersToFeetAndInches(preferences.heightCm.min),
        max: centimetersToFeetAndInches(preferences.heightCm.max),
      } : { min: emptyHeight(), max: emptyHeight() });
      setSavedHeightCm(preferences.heightCm);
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
    if (!validHeight(answers.height)) {
      setError('Enter a valid height in feet and inches.');
      return;
    }
    if (!anyHeight && (!validHeight(height.min) || !validHeight(height.max))) {
      setError('Enter valid height limits in feet and inches or choose no height preference.');
      return;
    }
    if (preferenceFields.some(([key]) => choices[key] !== null && choices[key].length === 0)) {
      setError('Choose acceptable answers or No Preference for each category.');
      return;
    }
    const heightBoundary = (value, boundary) => {
      if (savedHeightCm && totalInches(value) === centimetersToInches(savedHeightCm[boundary])) {
        return savedHeightCm[boundary];
      }
      const centimeters = totalInches(value) * 2.54;
      return boundary === 'min' ? Math.ceil(centimeters - 1e-9) : Math.floor(centimeters + 1e-9);
    };
    const heightCm = anyHeight ? null : {
      min: heightBoundary(height.min, 'min'),
      max: heightBoundary(height.max, 'max'),
    };
    if (heightCm && (totalInches(height.min) > totalInches(height.max) || heightCm.min > heightCm.max)) {
      setError('Choose a valid height range. Ranges are enforced in whole centimeters.');
      return;
    }
    setSaving(true);
    setError('');
    const preferences = {
      ...choices,
      intents,
      age: { min: Number(age.min), max: Number(age.max) },
      heightCm,
      openToDatingParent: dateParent === 'yes',
    };
    try {
      const { height: answerHeight, ...otherAnswers } = answers;
      await axios.put(`${apiUrl}/api/members/discovery/profile`, {
        answers: { ...otherAnswers, heightCm: inchesToCentimeters(totalInches(answerHeight)) },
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
      <header className="discovery-hero">
        <Link className="discovery-back" to="/dashboard"><span aria-hidden="true">&larr;</span> Back to Roster</Link>
        <p className="discovery-eyebrow">Your Discovery Profile</p>
        <h1>Discovery Preferences</h1>
        <p className="discovery-intro">Tell us about yourself and the people you want to meet.
          Both members&apos; preferences are respected before a profile appears.</p>
        <div className="discovery-hero-note">
          <span aria-hidden="true">&#10022;</span>
          <span>Your answers appear on compatible profiles. Your preferences stay private.</span>
        </div>
      </header>
      {error && <p className="discovery-error" role="alert">{error}</p>}
      {!loadFailed && (
        <form className="discovery-form" onSubmit={handleSubmit}>
          <nav className="discovery-section-nav" aria-label="Discovery Sections">
            <p className="discovery-nav-heading">On This Page</p>
            <a href="#discovery-about"><span>01</span> About You</a>
            <a href="#discovery-connection"><span>02</span> Connection</a>
            <a href="#discovery-preferences"><span>03</span> Preferences</a>
          </nav>

          <section className="discovery-panel" id="discovery-about" aria-labelledby="discovery-about-heading">
            <div className="discovery-panel-heading">
              <span className="discovery-step" aria-hidden="true">01</span>
              <div>
                <p className="discovery-eyebrow">Your Profile</p>
                <h2 id="discovery-about-heading">About You</h2>
                <p>All profile answers are required and visible on your compatible profile.</p>
              </div>
            </div>
            <div className="discovery-answer-grid">
              <fieldset className="discovery-height-input">
                <legend>Your Height</legend>
                <div className="discovery-height-fields">
                  <label>Feet<input type="number" min="0" max="9" step="1" required value={answers.height.feet}
                      onChange={(event) => setAnswers({
                        ...answers, height: { ...answers.height, feet: event.target.value },
                      })} /></label>
                  <label>Inches<input type="number" min="0" max="11.99" step="0.01" required value={answers.height.inches}
                      onChange={(event) => setAnswers({
                        ...answers, height: { ...answers.height, inches: event.target.value },
                      })} /></label>
                </div>
              </fieldset>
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
            </div>
            <p className="discovery-hint">“Other” is one religion category; it does not mean members share the same faith.
              Your answer about dating someone with children applies only to dating.
              Heights are stored to the nearest centimeter.</p>
          </section>

          <section className="discovery-panel" id="discovery-connection" aria-labelledby="discovery-connection-heading">
            <div className="discovery-panel-heading">
              <span className="discovery-step" aria-hidden="true">02</span>
              <div>
                <p className="discovery-eyebrow">Set Your Range</p>
                <h2 id="discovery-connection-heading">Your Connection</h2>
                <p>Choose the connections and ranges that feel right for you.</p>
              </div>
            </div>
            <fieldset className="discovery-connection-types">
              <legend>Connection Type</legend>
              <p>Choose at least one.</p>
              <div className="discovery-options">
                {[['date', 'Dating'], ['friend', 'Friendship']].map(([value, label]) => (
                  <label className={`discovery-choice${intents.includes(value) ? ' is-selected' : ''}`} key={value}>
                    <input type="checkbox" checked={intents.includes(value)}
                        onChange={() => setIntents(toggle(intents, value))} />
                    <span className="discovery-choice-indicator" aria-hidden="true">{intents.includes(value) ? '✓' : '+'}</span>
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="discovery-ranges">
              <div className="discovery-range">
                <h3>Age Range</h3>
                <div className="discovery-range-fields">
                  <label>Minimum Age<input required type="number" min="21" max="120" value={age.min}
                      onChange={(event) => setAge({ ...age, min: event.target.value })} /></label>
                  <label>Maximum Age<input required type="number" min="21" max="120" value={age.max}
                      onChange={(event) => setAge({ ...age, max: event.target.value })} /></label>
                </div>
              </div>
              <div className="discovery-range">
                <h3>Height Range</h3>
                <div className="discovery-range-fields discovery-height-range-fields">
                  {['min', 'max'].map((boundary) => (
                    <fieldset className="discovery-height-input" key={boundary}>
                      <legend>{boundary === 'min' ? 'Minimum Height' : 'Maximum Height'}</legend>
                      <div className="discovery-height-fields">
                        <label>Feet<input type="number" min="0" max="9" step="1" disabled={anyHeight}
                            value={height[boundary].feet} onChange={(event) => setHeight({
                              ...height, [boundary]: { ...height[boundary], feet: event.target.value },
                            })} /></label>
                        <label>Inches<input type="number" min="0" max="11.99" step="0.01" disabled={anyHeight}
                            value={height[boundary].inches} onChange={(event) => setHeight({
                              ...height, [boundary]: { ...height[boundary], inches: event.target.value },
                            })} /></label>
                      </div>
                    </fieldset>
                  ))}
                </div>
                <p className="discovery-hint">Height ranges are enforced in whole centimeters.</p>
                <label className={`discovery-choice discovery-any-height${anyHeight ? ' is-selected' : ''}`}>
                  <input type="checkbox" checked={anyHeight}
                      onChange={(event) => setAnyHeight(event.target.checked)} />
                  <span className="discovery-choice-indicator" aria-hidden="true">{anyHeight ? '✓' : '+'}</span>
                  No Height Preference
                </label>
              </div>
            </div>
          </section>

          <section className="discovery-panel" id="discovery-preferences" aria-labelledby="discovery-preferences-heading">
            <div className="discovery-panel-heading">
              <span className="discovery-step" aria-hidden="true">03</span>
              <div>
                <p className="discovery-eyebrow">Your Filters</p>
                <h2 id="discovery-preferences-heading">Who You Want to Meet</h2>
                <p>For each category, select acceptable answers or choose No Preference.</p>
              </div>
            </div>
            <div className="discovery-preference-grid">
              {preferenceFields.map(([key, label, options]) => (
                <fieldset className="discovery-preference" key={key}>
                  <legend>{label}</legend>
                  <div className="discovery-options">
                    <label className={`discovery-choice${choices[key] === null ? ' is-selected' : ''}`}>
                      <input type="checkbox" checked={choices[key] === null}
                          onChange={(event) => setChoices({
                            ...choices, [key]: event.target.checked ? null : [],
                          })} />
                      <span className="discovery-choice-indicator" aria-hidden="true">{choices[key] === null ? '✓' : '+'}</span>
                      No Preference
                    </label>
                    {options.map(([value, name]) => (
                      <label className={`discovery-choice${choices[key]?.includes(value) ? ' is-selected' : ''}`} key={value}>
                        <input type="checkbox" checked={choices[key]?.includes(value) || false}
                            onChange={() => setChoices({
                              ...choices, [key]: toggle(choices[key] || [], value),
                            })} />
                        <span className="discovery-choice-indicator" aria-hidden="true">
                          {choices[key]?.includes(value) ? '✓' : '+'}
                        </span>
                        {name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          </section>
          <div className="discovery-save">
            <p>Your changes apply to future discovery. Existing matches stay connected.</p>
            <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Preferences'}</button>
          </div>
        </form>
      )}
    </main>
  );
};

export default DiscoveryPreferences;
