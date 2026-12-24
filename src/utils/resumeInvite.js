import axios from 'axios';

const KEY = 'resumeInvite';
const apiUrl = () => (import.meta.env.VITE_APP_BASE_URL || '').replace(/\/$/, '');
const authConfig = () => {
  const token = localStorage.getItem('authToken');
  return { headers: token ? { Authorization: `Bearer ${token}` } : {}, withCredentials: true };
};

export const getResumeInvite = () => localStorage.getItem(KEY);
export const saveResumeInvite = (invite) => localStorage.setItem(KEY, invite);
export const clearResumeInvite = () => localStorage.removeItem(KEY);

export const fetchResumeLinked = async () => {
  const { data } = await axios.get(
    `${apiUrl()}/api/integrations/relationship-resume/status`, authConfig());
  return Boolean(data.resumeLinked);
};
