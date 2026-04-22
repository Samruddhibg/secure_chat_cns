require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const authRoutes = require('./auth');

const app = express();
app.use(cors());
app.use(express.json());

// Basic API routes
app.use('/api/auth', authRoutes);

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*', // For development
    methods: ['GET', 'POST']
  }
});

// In-memory store for connected users and their public keys
// Map of username -> { socketId, publicKey }
const connectedUsers = new Map();

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // When a user successfully authenticates and provides their public key
  socket.on('register', ({ username, publicKey }) => {
    connectedUsers.set(username, { socketId: socket.id, publicKey });
    console.log(`${username} registered with public key on socket ${socket.id}`);
    
    // Broadcast updated user list with public keys
    io.emit('users_list', Array.from(connectedUsers.entries()).map(([user, data]) => ({
      username: user,
      publicKey: data.publicKey
    })));
  });

  // Relay encrypted messages
  socket.on('send_message', ({ to, message, iv }) => {
    const recipient = connectedUsers.get(to);
    if (recipient) {
      // Find who the message is from based on the sender's socket ID
      let fromUsername = 'unknown';
      for (const [user, data] of connectedUsers.entries()) {
        if (data.socketId === socket.id) {
          fromUsername = user;
          break;
        }
      }
      
      console.log(`Relaying message from ${fromUsername} to ${to}`);
      // Server does not understand the message content
      io.to(recipient.socketId).emit('receive_message', {
        from: fromUsername,
        message,
        iv
      });
    } else {
      socket.emit('error', { message: 'User not online' });
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    for (const [username, data] of connectedUsers.entries()) {
      if (data.socketId === socket.id) {
        connectedUsers.delete(username);
        io.emit('users_list', Array.from(connectedUsers.entries()).map(([user, uData]) => ({
          username: user,
          publicKey: uData.publicKey
        })));
        break;
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
