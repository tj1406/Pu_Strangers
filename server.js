const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

let waitingUser = null;

function broadcastOnlineCount() {
  io.emit('online_count', io.engine.clientsCount);
}

function removeFromWaitingQueue(socket) {
  if (waitingUser && waitingUser.id === socket.id) {
    waitingUser = null;
  }
}

function leavePartner(socket) {
  removeFromWaitingQueue(socket);

  if (!socket.partnerId) return;

  const partner = io.sockets.sockets.get(socket.partnerId);
  socket.partnerId = null;

  if (partner) {
    partner.partnerId = null;
    partner.emit('partner_left', {
      message: 'Stranger has left the chat.'
    });
  }
}

function pairUser(socket) {
  // Discard a disconnected or stale waiting socket.
  if (waitingUser && !waitingUser.connected) {
    waitingUser = null;
  }

  if (waitingUser && waitingUser.id !== socket.id) {
    const partner = waitingUser;
    waitingUser = null;

    socket.partnerId = partner.id;
    partner.partnerId = socket.id;

    socket.emit('matched', {
      message: 'Connected to a Presidency Stranger! Say hi 👋'
    });
    partner.emit('matched', {
      message: 'Connected to a Presidency Stranger! Say hi 👋'
    });
  } else {
    waitingUser = socket;
    socket.emit('waiting', {
      message: 'Looking for another student...'
    });
  }
}

io.on('connection', (socket) => {
  broadcastOnlineCount();

  socket.on('find_stranger', () => {
    leavePartner(socket);
    pairUser(socket);
  });

  socket.on('message', (text) => {
    if (!socket.partnerId || typeof text !== 'string') return;

    const cleanText = text.trim().slice(0, 500);
    if (!cleanText) return;

    const partner = io.sockets.sockets.get(socket.partnerId);
    if (partner) {
      partner.emit('message', { text: cleanText });
    } else {
      socket.partnerId = null;
      socket.emit('partner_left', {
        message: 'Stranger has left the chat.'
      });
    }
  });

  socket.on('typing', () => {
    if (!socket.partnerId) return;

    const partner = io.sockets.sockets.get(socket.partnerId);
    if (partner) partner.emit('typing');
  });

  socket.on('stop_chat', () => {
    leavePartner(socket);
  });

  socket.on('disconnect', () => {
    leavePartner(socket);
    setTimeout(broadcastOnlineCount, 100);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
