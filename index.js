import express from "express";
import http from "http";
import { Server } from "socket.io";

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
  },
});

// In-memory store: roomId -> ChatMessage[]
// ChatMessage: { _id, roomId, senderId, text, createdAt, read }
const messagesByRoom = new Map();

const ensureRoom = (roomId) => {
  if (!messagesByRoom.has(roomId)) messagesByRoom.set(roomId, []);
  return messagesByRoom.get(roomId);
};

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

io.on("connection", (socket) => {
  console.log("Socket connected: ", socket.id);

  // Join a conversation room
  // payload: { roomId }
  socket.on("room:join", (payload = {}) => {
    const { roomId } = payload;
    if (!roomId) {
      socket.emit("error", {
        code: "BAD_ROOM_JOIN",
        message: "roomId is required",
      });
      return;
    }
    socket.join(`conversation:${roomId}`);
  });

  // Leave a conversation room
  // payload: { roomId }
  socket.on("room:leave", (payload = {}) => {
    const { roomId } = payload;
    if (!roomId) {
      socket.emit("error", {
        code: "BAD_ROOM_LEAVE",
        message: "roomId is required",
      });
      return;
    }
    socket.leave(`conversation:${roomId}`);
  });

  // Get history for a room
  // payload: { roomId }
  socket.on("history:get", (payload = {}) => {
    const { roomId } = payload;
    if (!roomId) {
      socket.emit("error", {
        code: "BAD_HISTORY",
        message: "roomId is required",
      });
      return;
    }
    const list = ensureRoom(roomId);
    socket.emit("history", { roomId, messages: list });
  });

  // Send a message
  // payload: { roomId, text, senderId? }
  // - If senderId is omitted, defaults to "admin"
  socket.on("message:send", (payload = {}) => {
    const { roomId, text, senderProfile, senderName } = payload;
    let { senderId } = payload;

    if (!roomId || !text || typeof text !== "string") {
      socket.emit("error", {
        code: "BAD_MESSAGE",
        message: "roomId and text are required",
      });
      return;
    }

    // Default sender to "admin" when not provided (fits your admin panel usage)
    if (!senderId) senderId = "admin";

    const message = {
      _id: newId(),
      roomId,
      senderId,
      text,
      senderProfile,
      senderName,
      createdAt: new Date().toISOString(),
      read: false,
    };

    const list = ensureRoom(roomId);
    list.push(message);

    // Broadcast to everyone in this conversation (admin + owner clients)
    io.to(`conversation:${roomId}`).emit("message:new", message);
  });

  socket.on("disconnect", () => {
    console.log("Socket disconnected: ", socket.id);
  });
});

const port = process.env.PORT || 8000;
server.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
