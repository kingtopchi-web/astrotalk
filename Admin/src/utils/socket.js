import { io } from 'socket.io-client';
import { isLocalhost } from './apiConfig';

const SOCKET_URL = isLocalhost
  ? 'http://localhost:5000'
  : 'https://experthub.nextgoodtechnologies.in';

/**
 * Creates an authenticated Socket.IO connection for the Admin Panel
 * so payout requests, KYC/document uploads, and approvals stream in real time.
 */
export const createAdminSocket = () => {
  const token = typeof window !== 'undefined' ? (localStorage.getItem('adminToken') || localStorage.getItem('token')) : null;
  return io(SOCKET_URL, {
    auth: token ? { token } : {},
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 10000,
    timeout: 30000,
  });
};

export default SOCKET_URL;
