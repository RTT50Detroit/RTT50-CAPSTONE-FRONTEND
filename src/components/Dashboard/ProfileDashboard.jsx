import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ProfileImage from './ProfileImage.jsx';
import MemberInfo from './MemberInfo.jsx';
import AboutMe from './aboutMe/AboutMe.jsx';
import MemberReactionDecks from './MemberReactionDecks.jsx';
import SafetyActions from '../SafetyActions.jsx';
import axios from 'axios';
import { getCurrentMemberId, isMasterUser } from '../../utils/auth.js';
import { getMemberId, getProfileImage, isMemberOnline } from '../../utils/member.js';
import { centimetersToFeetAndInches } from '../../utils/height.js';
import './Profile.css';
import '../../pages/css/game_interface.css';

const ProfileDashboard = () => {
  const [userData, setUserData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [visibleWidgets, setVisibleWidgets] = useState({
    details: true,
    about: true,
  });
  const [editRequested, setEditRequested] = useState(false);
  const [aboutEditRequested, setAboutEditRequested] = useState(false);
  const [photoEditRequested, setPhotoEditRequested] = useState(false);
  const profileHeaderRef = useRef(null);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const id = searchParams.get('id');
  const token = localStorage.getItem('authToken');
  const currentMemberId = getCurrentMemberId();

  useEffect(() => {
    document.body.classList.add('profile-page-active');
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.classList.remove('profile-page-active');
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    try {
      const savedWidgets = JSON.parse(localStorage.getItem(`profile-widgets-${id}`));
      if (savedWidgets && typeof savedWidgets === 'object') {
        setVisibleWidgets((current) => ({ ...current, ...savedWidgets }));
      }
    } catch {
      // Use the default layout when a saved preference is unavailable.
    }
  }, [id]);

  useEffect(() => {
    if (!isCustomizeOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!profileHeaderRef.current?.contains(event.target)) {
        setIsCustomizeOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsCustomizeOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCustomizeOpen]);

  const toggleWidget = (widget) => {
    setVisibleWidgets((current) => {
      const next = { ...current, [widget]: !current[widget] };
      localStorage.setItem(`profile-widgets-${id}`, JSON.stringify(next));
      return next;
    });
  };

  const requestPageEdit = () => {
    setIsCustomizeOpen(false);
    setEditRequested(true);
  };

  const requestAboutEdit = () => {
    setIsCustomizeOpen(false);
    setAboutEditRequested(true);
  };

  const requestPhotoEdit = () => {
    setIsCustomizeOpen(false);
    setPhotoEditRequested(true);
  };

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        if (!id) {
          setError('No profile ID provided.');
          return;
        }

        const apiUrl = import.meta.env.VITE_APP_BASE_URL.replace(/\/$/, '');
        const authConfig = {
          headers: { Authorization: `Bearer ${token}` },
        };
        const [memberResponse, aboutMeResponse] = await Promise.all([
          axios.get(`${apiUrl}/api/members/${id}`, authConfig),
          axios.get(`${apiUrl}/api/members/aboutme`, authConfig),
        ]);
        const profiles = Array.isArray(aboutMeResponse.data)
          ? aboutMeResponse.data
          : aboutMeResponse.data?.profiles || [];
        const persistedProfile = profiles.find((profile) => (
          String(getMemberId(profile)) === String(id)
        ));

        setUserData({
          ...memberResponse.data,
          ...(persistedProfile || {}),
          age: memberResponse.data.age ?? persistedProfile?.age,
          occupation: memberResponse.data.occupation ??
            persistedProfile?.occupation ?? '',
          hobbies: memberResponse.data.hobbies ??
            persistedProfile?.hobbies ?? [],
          links: memberResponse.data.links ??
            persistedProfile?.links ?? [],
          profileImage: memberResponse.data.profileImage ||
            persistedProfile?.profileImage ||
            memberResponse.data.photo,
        });
      } catch (requestError) {
        console.error('Error fetching user profile:', requestError);
        setError('Error fetching user profile.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserData();
  }, [id, token]);

  if (isLoading) return <p className="profile-status">Loading profile...</p>;
  if (error) return <p className="profile-status">{error}</p>;

  const profileId = getMemberId(userData) || id;
  const isOwnProfile = Boolean(currentMemberId && profileId &&
    currentMemberId === String(profileId));
  const canEdit = isMasterUser() || Boolean(currentMemberId && profileId &&
    currentMemberId === String(profileId));
  const isOnline = isMemberOnline(userData, currentMemberId);

  return (
      <main className="page-content profile-dashboard game-interface">
        {userData ? (
            <>
              <div className="profile-hero-wrap" ref={profileHeaderRef}>
              <header className="profile-detail-header profile-hero">
                <div className="page-header-copy profile-hero-copy">
                  <Link className="profile-back-link" to="/dashboard">
                    <span aria-hidden="true">&larr;</span> Back to profiles
                  </Link>
                  <p className="profile-detail-eyebrow">Community Profile</p>
                  <h1>{userData.name || 'Member profile'}</h1>
                  <p className="profile-hero-subtitle">
                    {userData.occupation || 'A closer look at the person behind the profile.'}
                  </p>
                </div>
                <div className="profile-hero-actions">
                  <p className={`profile-detail-status${isOnline ? ' profile-detail-status--online' : ''}`}>
                    <span className="profile-detail-status-dot" aria-hidden="true" />
                    {isOnline ? 'Online Now' : 'Offline'}
                  </p>
                </div>
                <button
                    type="button"
                    className="profile-customize-button"
                    onClick={() => setIsCustomizeOpen((current) => !current)}
                    aria-expanded={isCustomizeOpen}
                    aria-label={isCustomizeOpen ? 'Close Profile Settings' : 'Open Profile Settings'}
                    title={isCustomizeOpen ? 'Close Profile Settings' : 'Open Profile Settings'}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
                    <path d="M19.14 12.94a7.5 7.5 0 0 0 .05-.94 7.5 7.5 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.2 7.2 0 0 0-1.63-.94l-.36-2.54A.49.49 0 0 0 13.89 2h-3.78a.49.49 0 0 0-.49.42L9.26 4.96c-.6.23-1.15.55-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.48a.5.5 0 0 0 .12.64l2.03 1.58a7.5 7.5 0 0 0-.05.94c0 .32.02.63.05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.12.21.37.3.61.22l2.39-.96c.48.39 1.03.71 1.63.94l.36 2.54c.04.24.24.42.49.42h3.78c.25 0 .45-.18.49-.42l.36-2.54c.6-.23 1.15-.55 1.63-.94l2.39.96c.24.09.49-.01.61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z" />
                  </svg>
                </button>
              </header>
              {isCustomizeOpen && (
                <section className="profile-settings-menu" aria-label="Profile Page Settings">
                  <div className="profile-settings-heading">
                    <p className="profile-detail-label">Page Settings</p>
                    <h2>Customize Your Profile</h2>
                  </div>
                  <div className="profile-widget-toggles" aria-label="Widget Visibility">
                    <label>
                      <input
                          type="checkbox"
                          checked={visibleWidgets.details}
                          onChange={() => toggleWidget('details')}
                      />
                      Details
                    </label>
                    <label>
                      <input
                          type="checkbox"
                          checked={visibleWidgets.about}
                          onChange={() => toggleWidget('about')}
                      />
                      About Me
                    </label>
                  </div>
                  {canEdit && (
                    <div className="profile-settings-actions">
                      <button type="button" onClick={requestPhotoEdit}>
                        Change Picture
                      </button>
                      <button type="button" onClick={requestPageEdit}>
                        Edit Details
                      </button>
                      <button type="button" onClick={requestAboutEdit}>
                        Edit About Me
                      </button>
                    </div>
                  )}
                </section>
              )}
              </div>
              <div className="profile-detail-grid">
                <aside className="profile-sidebar profile-widget">
                  <ProfileImage
                      profileImageUrl={getProfileImage(userData)}
                      memberId={profileId}
                      canEdit={Boolean(currentMemberId && profileId &&
                        currentMemberId === String(profileId))}
                      editRequested={photoEditRequested}
                      onEditRequestHandled={() => setPhotoEditRequested(false)}
                  />
                  {visibleWidgets.details && (
                    <MemberInfo
                        user={userData}
                        memberId={profileId}
                        canEdit={canEdit}
                        editRequested={editRequested}
                        onEditRequestHandled={() => setEditRequested(false)}
                        onSaved={(profile) => setUserData((current) => ({
                          ...current,
                          ...profile,
                        }))}
                    />
                  )}
                </aside>
                {(visibleWidgets.about || isOwnProfile || userData.discoveryAnswers) && (
                  <section className="profile-main-content profile-widget">
                    {visibleWidgets.about && (
                      <AboutMe
                          user={userData.aboutMe ?? userData.aboutme}
                          memberId={profileId}
                          canEdit={canEdit}
                          editRequested={aboutEditRequested}
                          onEditRequestHandled={() => setAboutEditRequested(false)}
                      />
                    )}
                    {userData.discoveryAnswers && (
                      <section aria-labelledby="discovery-answers-heading">
                        <h2 id="discovery-answers-heading">Discovery Profile</h2>
                        <dl>
                          {[
                            ['heightCm', 'Height', (value) => {
                              const { feet, inches } = centimetersToFeetAndInches(value);
                              return `${feet} ft ${inches} in`;
                            }],
                            ['smoking', 'Smoking'],
                            ['marijuana', 'Marijuana'],
                            ['drinking', 'Drinking'],
                            ['religion', 'Religion'],
                            ['hasPets', 'Have Pets'],
                            ['wantsPets', 'Open to Pets in the Future'],
                            ['hasChildren', 'Have Children'],
                            ['wantsChildren', 'Want Children in the Future'],
                          ].map(([key, label, format]) => (
                            <div key={key}>
                              <dt>{label}</dt>
                              <dd>{format ? format(userData.discoveryAnswers[key]) :
                                String(userData.discoveryAnswers[key]).split('-')
                                    .map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    )}
                    {isOwnProfile && <MemberReactionDecks />}
                    {!isOwnProfile && profileId && (
                      <SafetyActions memberId={String(profileId)} onBlocked={() => navigate('/dashboard')} />
                    )}
                  </section>
                )}
              </div>
            </>
        ) : (
             <p className="profile-status">No user data found.</p>
         )}
      </main>
  );
};

export default ProfileDashboard;
