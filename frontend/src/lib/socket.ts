import { io, Socket } from 'socket.io-client';

// Replaces the Supabase Realtime channel subscription that used to power
// live order tracking. The backend (backend/src/sockets/io.ts) broadcasts
// an 'order:update' event to everyone who has joined that order's room
// whenever an admin changes its status or a payment gets verified.
const SOCKET_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });
  }
  return socket;
}
