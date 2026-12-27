const { Server } = require('socket.io');
const firebaseAdmin = require('./firebaseAdmin');
const logger = require('../utils/logger');

// In-memory cache for active rooms
// Format: { roomId: { code, language, stdin, activeUsers: [], lastSavedCode: string } }
const activeRooms = new Map();

function getUserRoleInRoom(roomData, uid) {
  if (!roomData || !uid) return 'viewer';
  if (roomData.createdBy === uid) return 'host';
  return roomData.roles?.[uid] || 'viewer';
}

async function fetchAuthoritativeRole(roomId, uid, fallbackRole) {
  if (!firebaseAdmin.db || !roomId || !uid) return fallbackRole;
  try {
    const roomSnap = await firebaseAdmin.db.collection('rooms').doc(roomId).get();
    if (!roomSnap.exists) return fallbackRole;
    return getUserRoleInRoom(roomSnap.data(), uid);
  } catch (err) {
    logger.warn(`[Socket] Failed to refresh role for ${uid} in ${roomId}: ${err.message}`);
    return fallbackRole;
  }
}

function initSocketServer(server, allowedOrigins) {
  const io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'OPTIONS'],
    },
  });

  // Verify Firebase ID token on Socket.IO handshake when Admin SDK is configured
  io.use(async (socket, next) => {
    if (!firebaseAdmin.isConfigured || !firebaseAdmin.auth) {
      return next();
    }

    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('Authentication required'));
    }

    try {
      const decoded = await firebaseAdmin.auth.verifyIdToken(token);
      socket.data.user = {
        uid: decoded.uid,
        displayName: decoded.name || decoded.email?.split('@')[0] || 'Guest',
        email: decoded.email || null,
      };
      return next();
    } catch {
      return next(new Error('Invalid or expired authentication token'));
    }
  });

  io.on('connection', (socket) => {
    let currentRoomId = null;
    let currentUser = null;
    let currentRole = 'viewer';

    logger.info(`[Socket] Client connected: ${socket.id}`);

    // Keep cached role fresh when a host broadcasts a role change in-room
    const syncMemberRole = (roomId, uid, role) => {
      if (currentRoomId === roomId && currentUser?.uid === uid && role) {
        currentRole = role;
      }
    };
    socket.data.syncMemberRole = syncMemberRole;

    // ─── Join Room ────────────────────────────────────────────────────────────
    socket.on('join-room', async ({ roomId, user, role }) => {
      const resolvedUser = socket.data.user || user;
      if (!roomId || typeof roomId !== 'string' || !resolvedUser?.uid) return;

      let initialCode = '';
      let initialLanguage = 'python';
      let initialStdin = '';
      let resolvedRole = role || 'viewer';

      try {
        if (firebaseAdmin.db) {
          const roomSnap = await firebaseAdmin.db.collection('rooms').doc(roomId).get();
          // Abort if socket disconnected while waiting for Firestore read
          if (!socket.connected) return;

          if (roomSnap.exists) {
            const data = roomSnap.data();
            const isCreator = data.createdBy === resolvedUser.uid;
            const isParticipant = Array.isArray(data.participantIds)
              ? data.participantIds.includes(resolvedUser.uid)
              : false;

            if ((data.passwordProtected || data.isPrivate) && !isCreator && !isParticipant) {
              socket.emit('room-error', { error: 'Not authorized to join this room.' });
              return;
            }

            initialCode = data.code || '';
            initialLanguage = data.language || 'python';
            initialStdin = data.stdinValue || '';
            resolvedRole = getUserRoleInRoom(data, resolvedUser.uid);
          } else if (firebaseAdmin.isConfigured) {
            socket.emit('room-error', { error: 'Room not found.' });
            return;
          }
        }
      } catch (err) {
        logger.error(`[Socket] Failed to fetch room state from Firestore for ${roomId}: ${err.message}`);
        if (firebaseAdmin.isConfigured) {
          socket.emit('room-error', { error: 'Failed to verify room access.' });
          return;
        }
      }

      if (!socket.connected) return;

      // Leave previous room if switching
      if (currentRoomId && currentRoomId !== roomId) {
        socket.leave(currentRoomId);
      }

      currentRoomId = roomId;
      currentUser = resolvedUser;
      currentRole = resolvedRole;
      socket.join(roomId);

      logger.info(`[Socket] User ${resolvedUser.displayName} (${resolvedUser.uid}) joined room ${roomId} as ${resolvedRole}`);

      if (!activeRooms.has(roomId)) {
        activeRooms.set(roomId, {
          code: initialCode,
          language: initialLanguage,
          stdin: initialStdin,
          activeUsers: [],
          lastSavedCode: initialCode,
        });
      }

      const room = activeRooms.get(roomId);

      const existingUserIdx = room.activeUsers.findIndex((u) => u.uid === resolvedUser.uid);
      const userData = {
        uid: resolvedUser.uid,
        socketId: socket.id,
        displayName: resolvedUser.displayName || resolvedUser.email?.split('@')[0] || 'Guest',
        role: resolvedRole,
        activeFile: room.language,
      };

      if (existingUserIdx === -1) {
        room.activeUsers.push(userData);
      } else {
        room.activeUsers[existingUserIdx] = userData;
      }

      io.to(roomId).emit('presence-update', room.activeUsers);

      socket.emit('room-state', {
        code: room.code,
        language: room.language,
        stdin: room.stdin,
        activeUsers: room.activeUsers,
        role: resolvedRole,
      });
    });

    // ─── Code Updates (editor/host only; refreshes role from Firestore if denied) ─
    socket.on('code-update', async ({ roomId, code, language }) => {
      if (!roomId || roomId !== currentRoomId || !activeRooms.has(roomId) || !currentUser) return;

      if (currentRole === 'viewer' && firebaseAdmin.db) {
        currentRole = await fetchAuthoritativeRole(roomId, currentUser.uid, currentRole);
        if (!socket.connected || roomId !== currentRoomId || !activeRooms.has(roomId)) return;
      }
      if (currentRole === 'viewer') return;

      const room = activeRooms.get(roomId);
      if (typeof code === 'string') room.code = code;
      if (typeof language === 'string' && language) room.language = language;

      socket.to(roomId).emit('code-update', { code: room.code, language: room.language });
    });

    // ─── Stdin Updates (editor/host only; refreshes role from Firestore if denied) ─
    socket.on('stdin-update', async ({ roomId, stdin }) => {
      if (!roomId || roomId !== currentRoomId || !activeRooms.has(roomId) || !currentUser) return;

      if (currentRole === 'viewer' && firebaseAdmin.db) {
        currentRole = await fetchAuthoritativeRole(roomId, currentUser.uid, currentRole);
        if (!socket.connected || roomId !== currentRoomId || !activeRooms.has(roomId)) return;
      }
      if (currentRole === 'viewer') return;

      const room = activeRooms.get(roomId);
      if (typeof stdin === 'string') room.stdin = stdin;

      socket.to(roomId).emit('stdin-update', { stdin: room.stdin });
    });

    // ─── Active File Updates ─────────────────────────────────────────────────
    socket.on('active-file-change', ({ roomId, language }) => {
      if (!roomId || roomId !== currentRoomId || !activeRooms.has(roomId) || !currentUser) return;

      const room = activeRooms.get(roomId);
      const u = room.activeUsers.find((user) => user.uid === currentUser.uid);
      if (u && u.activeFile !== language) {
        u.activeFile = language;
        io.to(roomId).emit('presence-update', room.activeUsers);
      }
    });

    // ─── Cursor movements ────────────────────────────────────────────────────
    socket.on('cursor-move', ({ roomId, line, col }) => {
      if (!roomId || roomId !== currentRoomId || !currentUser) return;
      socket.to(roomId).emit('cursor-move', { userId: currentUser.uid, line, col });
    });

    // ─── Roles / Access Updates (host only) ──────────────────────────────────
    socket.on('roles-update', async ({ roomId, roles }) => {
      if (!roomId || roomId !== currentRoomId || !activeRooms.has(roomId) || !currentUser) return;
      if (currentRole !== 'host' && firebaseAdmin.db) {
        currentRole = await fetchAuthoritativeRole(roomId, currentUser.uid, currentRole);
        if (!socket.connected || roomId !== currentRoomId || !activeRooms.has(roomId)) return;
      }
      if (currentRole !== 'host') return;
      if (!roles || typeof roles !== 'object') return;

      const room = activeRooms.get(roomId);
      room.activeUsers = room.activeUsers.map((u) => {
        const nextRole = roles[u.uid] || u.role;
        const targetSocket = io.sockets.sockets.get(u.socketId);
        if (targetSocket?.data?.syncMemberRole) {
          targetSocket.data.syncMemberRole(roomId, u.uid, nextRole);
        }
        return { ...u, role: nextRole };
      });
      io.to(roomId).emit('presence-update', room.activeUsers);
      socket.to(roomId).emit('roles-update', { roles });
    });

    // ─── Chat Messages ───────────────────────────────────────────────────────
    socket.on('chat-message', ({ roomId, message }) => {
      if (!roomId || roomId !== currentRoomId || !currentUser) return;
      socket.to(roomId).emit('chat-message', message);
    });

    // ─── Disconnection & Cleanup ─────────────────────────────────────────────
    socket.on('disconnect', async () => {
      logger.info(`[Socket] Client disconnected: ${socket.id}`);
      if (!currentRoomId || !currentUser) return;

      const roomId = currentRoomId;
      const user = currentUser;

      if (activeRooms.has(roomId)) {
        const room = activeRooms.get(roomId);
        // Only remove user if this socket is still their active socket
        room.activeUsers = room.activeUsers.filter(
          (u) => u.uid !== user.uid || (u.socketId && u.socketId !== socket.id)
        );

        io.to(roomId).emit('presence-update', room.activeUsers);

        if (room.activeUsers.length === 0) {
          logger.info(`[Socket] Room ${roomId} is empty. Persisting final state to Firestore...`);
          try {
            if (firebaseAdmin.db) {
              await firebaseAdmin.db.collection('rooms').doc(roomId).update({
                code: room.code,
                language: room.language,
                stdinValue: room.stdin,
              });
              logger.info(`[Socket] Room ${roomId} successfully saved to Firestore.`);
            }
          } catch (err) {
            logger.error(`[Socket] Failed to save empty room ${roomId} to Firestore: ${err.message}`);
          }
          activeRooms.delete(roomId);
        }
      }
    });
  });

  return io;
}

module.exports = { initSocketServer };
