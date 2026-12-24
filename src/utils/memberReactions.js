import axios from 'axios';

export const reactionChoices = [
  { value: 'date', deck: 'dates', label: 'Date', empty: 'Profiles you choose to date will appear here.' },
  { value: 'friend', deck: 'friends', label: 'Friend', empty: 'Profiles you choose as friends will appear here.' },
  { value: 'pass', deck: 'passes', label: 'Pass', empty: 'Profiles you pass on will appear here.' },
];

const reactionsUrl = () => (
  `${(import.meta.env.VITE_APP_BASE_URL || '').replace(/\/$/, '')}/api/members/reactions`
);

const authConfig = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('authToken')}` },
});

export const fetchMemberReactions = async () => {
  const { data } = await axios.get(reactionsUrl(), authConfig());
  if (!data || !reactionChoices.every(({ deck }) => Array.isArray(data[deck]))) {
    throw new Error('The reaction service needs an update. Please try again later.');
  }
  return data;
};

export const saveMemberReaction = async (targetId, reaction) => {
  const { data } = await axios.put(
      `${reactionsUrl()}/${encodeURIComponent(targetId)}`,
      { reaction },
      authConfig(),
  );
  return data;
};

export const clearMemberReaction = async (targetId) => {
  const { data } = await axios.delete(
      `${reactionsUrl()}/${encodeURIComponent(targetId)}`,
      authConfig(),
  );
  return data;
};
