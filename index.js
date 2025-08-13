const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require("socket.io"); // For Socket.IO v3/v4

const PORT = process.env.PORT || 3000; // Correctly uses environment variable

// --- CORS Configuration for Socket.IO ---
const io = new Server(server, {
  cors: {
    origin: "*", // Allows all origins. For production, you might restrict this.
    methods: ["GET", "POST"]
  }
});

app.get('/', (req, res) => {
  res.status(200).send('<h1>Yapping Hub Chat Server is Running!</h1><p>Socket.IO is waiting for connections.</p>');
});

io.on('connection', (socket) => {
  const clientIp = socket.request.connection.remoteAddress;
  console.log(`[CONNECTION] A user connected. Socket ID: ${socket.id}, IP: ${clientIp}`);

  socket.emit('welcome_message', 'Welcome to the Yapping Hub! Please set your nickname.');

  socket.on('user_joined_with_nickname', (nickname) => {
    if (typeof nickname === 'string' && nickname.trim() !== '') {
      const oldNickname = socket.nickname;
      socket.nickname = nickname.trim();
      console.log(`[NICKNAME SET] User ${socket.id} is now known as: ${socket.nickname}`);

      if (oldNickname && oldNickname !== socket.nickname) {
        socket.broadcast.emit('message_from_server', {
          senderName: 'System',
          message: `${oldNickname} is now known as ${socket.nickname}.`
        });
      } else if (!oldNickname) {
        socket.broadcast.emit('message_from_server', {
          senderName: 'System',
          message: `${socket.nickname} has joined the chat.`
        });
      }
    } else {
      console.log(`[NICKNAME SET] User ${socket.id} sent an invalid/empty nickname.`);
      if (!socket.hasJoinedMessageSent) {
        socket.broadcast.emit('message_from_server', {
          senderName: 'System',
          message: `User ${socket.id.substring(0, 5)} has joined the chat.`
        });
        socket.hasJoinedMessageSent = true;
      }
    }
  });

  socket.on('user_changed_nickname', (newNickname) => {
    if (typeof newNickname === 'string' && newNickname.trim() !== '') {
      const oldNicknameDisplay = socket.nickname || `User ${socket.id.substring(0,5)}`;
      socket.nickname = newNickname.trim();
      console.log(`[NICKNAME CHANGE] User ${socket.id} changed nickname from '${oldNicknameDisplay}' to: '${socket.nickname}'`);
      socket.broadcast.emit('message_from_server', {
        senderName: 'System',
        message: `${oldNicknameDisplay} is now known as ${socket.nickname}.`
      });
    }
  });

  setTimeout(() => {
    if (!socket.nickname && !socket.hasJoinedMessageSent) {
      console.log(`[CONNECTION] Fallback: User ${socket.id} did not provide a nickname in time. Announcing generic join.`);
      socket.broadcast.emit('message_from_server', {
        senderName: 'System',
        message: `User ${socket.id.substring(0, 5)} has joined the chat.`
      });
      socket.hasJoinedMessageSent = true;
    }
  }, 2000);

  socket.on('new_chat_message', (data) => {
    console.log(`----------------------------------------------------`);
    console.log(`[SERVER LOG] Event 'new_chat_message' TRIGGERED from ${socket.id}`);
    console.log(`[SERVER LOG] Raw data received:`, JSON.stringify(data, null, 2));

    let messageContent = '';
    let senderDisplayName = `User-${socket.id.substring(0, 5)}`;

    if (data && typeof data.senderName === 'string' && data.senderName.trim() !== '') {
        senderDisplayName = data.senderName.trim();
        if (!socket.nickname || socket.nickname !== senderDisplayName) {
            console.log(`[NICKNAME SYNC] Adopting/Updating nickname for ${socket.id} to '${senderDisplayName}' from message.`);
            socket.nickname = senderDisplayName;
        }
    } else if (socket.nickname) {
        senderDisplayName = socket.nickname;
    }

    if (typeof data === 'string') {
        messageContent = data;
    } else if (data && typeof data.message === 'string') {
        messageContent = data.message;
    } else {
        console.log(`[SERVER LOG] Malformed data structure for message. Bailing.`);
        console.log(`----------------------------------------------------`);
        return;
    }

    if (!messageContent.trim()) {
        console.log(`[SERVER LOG] messageContent is empty or whitespace after trim from ${senderDisplayName}. Bailing.`);
        console.log(`----------------------------------------------------`);
        return;
    }

    console.log(`[SERVER LOG] Attempting to broadcast: Sender='${senderDisplayName}', Msg='${messageContent}'`);
    socket.broadcast.emit('message_from_server', {
      senderName: senderDisplayName,
      message: messageContent
    });
    console.log(`[SERVER LOG] Broadcast successful.`);
    console.log(`----------------------------------------------------`);
  });

  socket.on('disconnect', (reason) => {
    const userIdentifier = socket.nickname ? socket.nickname : `User ${socket.id.substring(0, 5)}`;
    console.log(`[DISCONNECT] User ${userIdentifier} (Socket ID: ${socket.id}) disconnected. Reason: ${reason}`);
    socket.broadcast.emit('message_from_server', {
      senderName: 'System',
      message: `${userIdentifier} has left the chat.`
    });
  });

  socket.on('error', (err) => {
    const userIdentifier = socket.nickname || socket.id;
    console.error(`[SOCKET ERROR] Error from ${userIdentifier}:`, err);
  });
});

// Explicitly listen on '0.0.0.0' for compatibility with containers/cloud platforms
server.listen(PORT, '0.0.0.0', () => {
  console.log(`-----------------------------------------`);
  console.log(`  Yapping Hub Server listening on port ${PORT}`);
  console.log(`  Access http://localhost:${PORT} in browser to check (if running locally).`);
  console.log(`  On a deployment platform, access via its public URL.`);
  console.log(`  Waiting for Socket.IO connections...`);
  console.log(`-----------------------------------------`);
});

