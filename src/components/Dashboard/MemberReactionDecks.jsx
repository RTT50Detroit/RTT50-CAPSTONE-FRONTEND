import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  clearMemberReaction,
  fetchMemberReactions,
  reactionChoices,
  saveMemberReaction,
} from '../../utils/memberReactions.js';
import { getMemberId, getProfileImage, isMemberOnline } from '../../utils/member.js';

const MemberReactionDecks = () => {
  const [decks, setDecks] = useState({ dates: [], friends: [], passes: [] });
  const [selectedDeck, setSelectedDeck] = useState('date');
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState(null);
  const [busyTargetId, setBusyTargetId] = useState(null);

  useEffect(() => {
    let isActive = true;
    fetchMemberReactions()
        .then((data) => {
          if (isActive) setDecks({
            dates: data.dates,
            friends: data.friends,
            passes: data.passes,
          });
        })
        .catch((requestError) => {
          console.error('Failed to load your reaction decks:', requestError);
          if (isActive) {
            setLoadFailed(true);
            setError(
                requestError.response?.data?.message ||
                requestError.message || 'Your reaction decks could not be loaded.',
            );
          }
        })
        .finally(() => {
          if (isActive) setIsLoading(false);
        });

    return () => {
      isActive = false;
    };
  }, []);

  const updateReaction = async (targetId, reaction) => {
    setBusyTargetId(targetId);
    setError(null);
    try {
      if (reaction) {
        await saveMemberReaction(targetId, reaction);
      } else {
        await clearMemberReaction(targetId);
      }

      setDecks((current) => {
        const profile = Object.values(current).flat()
            .find((entry) => String(getMemberId(entry)) === String(targetId));
        const next = Object.fromEntries(reactionChoices.map(({ deck }) => [
          deck, current[deck].filter((entry) => String(getMemberId(entry)) !== String(targetId)),
        ]));
        if (profile && reaction) {
          const targetDeck = reactionChoices.find((choice) => choice.value === reaction).deck;
          next[targetDeck].unshift({ ...profile, reaction });
        }
        return next;
      });
    } catch (requestError) {
      console.error('Failed to update your reaction deck:', requestError);
      setError(
          requestError.response?.data?.message || 'Your deck could not be updated. Please try again.',
      );
    } finally {
      setBusyTargetId(null);
    }
  };

  const activeChoice = reactionChoices.find((choice) => choice.value === selectedDeck);
  const profiles = decks[activeChoice.deck];
  const apiUrl = (import.meta.env.VITE_APP_BASE_URL || '').replace(/\/$/, '');

  return (
    <section className="member-reaction-decks" aria-labelledby="reaction-decks-heading">
      <div className="reaction-decks-heading">
        <div>
          <p className="profile-detail-label">Your Private Decks</p>
          <h2 id="reaction-decks-heading">Date, Friend, and Pass</h2>
        </div>
        <div className="reaction-deck-tabs" role="tablist" aria-label="Reaction Decks">
          {reactionChoices.map(({ value, deck, label }) => (
            <button
                key={value}
                type="button"
                role="tab"
                id={`${value}-deck-tab`}
                aria-selected={selectedDeck === value}
                aria-controls="reaction-deck-content"
                className={selectedDeck === value ? 'is-active' : ''}
                onClick={() => setSelectedDeck(value)}
            >
              {label} <span>{decks[deck].length}</span>
            </button>
          ))}
        </div>
      </div>
      {error && <p className="reaction-deck-error" role="alert">{error}</p>}
      {isLoading ? (
        <p className="reaction-deck-empty">Loading your decks...</p>
      ) : !loadFailed && (
        <div
            className="reaction-deck-content"
            id="reaction-deck-content"
            role="tabpanel"
            aria-labelledby={`${selectedDeck}-deck-tab`}
            tabIndex={0}
        >
          {profiles.length === 0 ? (
            <p className="reaction-deck-empty">
              {activeChoice.empty}
            </p>
          ) : (
            <div className="reaction-deck-list">
              {profiles.map((profile) => {
                const profileId = getMemberId(profile);
                const name = profile.name || 'Unnamed Member';
                const image = getProfileImage(profile);
                const imageUrl = image?.startsWith('/') ? `${apiUrl}${image}` : image;
                const initials = name.split(/\s+/).filter(Boolean)
                    .map((part) => part[0]).slice(0, 2).join('').toUpperCase() || '?';

                return (
                  <article className="reaction-deck-card" key={profileId}>
                    <Link
                        className="reaction-deck-profile"
                        to={`/dashboard/profile?id=${profileId}`}
                    >
                      <span className="reaction-deck-photo">
                        {imageUrl ? (
                          <>
                            <img
                                src={imageUrl}
                                alt=""
                                onError={(event) => {
                                  event.currentTarget.hidden = true;
                                  event.currentTarget.nextElementSibling.hidden = false;
                                }}
                            />
                            <span hidden aria-hidden="true">{initials}</span>
                          </>
                        ) : (
                          <span aria-hidden="true">{initials}</span>
                        )}
                      </span>
                      <span className="reaction-deck-member">
                        <strong>{name}</strong>
                        <span>
                          {profile.age ? `${profile.age} Years` : 'Age Private'}
                          {profile.gender ? ` · ${profile.gender}` : ''}
                        </span>
                      </span>
                    </Link>
                    <span className={`reaction-deck-status${isMemberOnline(profile) ? ' is-online' : ''}`}>
                      {isMemberOnline(profile) ? 'Online' : 'Offline'}
                    </span>
                    <div className="reaction-deck-actions">
                      {reactionChoices.filter(({ value }) => value !== selectedDeck &&
                        (value === 'pass' || profile.compatibleIntents?.includes(value)))
                          .map(({ value, label }) => (
                            <button
                                key={value}
                                type="button"
                                disabled={busyTargetId === String(profileId)}
                                onClick={() => updateReaction(String(profileId), value)}
                            >
                              Move to {label}
                            </button>
                          ))}
                      <button
                          type="button"
                          className="reaction-deck-remove"
                          disabled={busyTargetId === String(profileId)}
                          onClick={() => updateReaction(String(profileId), null)}
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default MemberReactionDecks;
