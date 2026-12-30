import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import { createDeck, shuffle, validateDeclaration } from "./rummy.js";

const PORT = process.env.PORT || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const app = express();
app.use(cors({ origin: CLIENT_ORIGIN.split(",").map(s => s.trim()) }));
app.get("/health", (_req,res) => res.json({ ok:true, service:"friend-rummy" }));
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_ORIGIN.split(",").map(s => s.trim()), methods:["GET","POST"] } });
const rooms = new Map();

function code() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = ""; for (let i=0;i<5;i++) out += chars[Math.floor(Math.random()*chars.length)];
  return out;
}
function cleanName(value) { return String(value || "").trim().slice(0,18) || "Player"; }
function publicRoom(room) {
  return {
    code: room.code, phase: room.phase, players: room.players.map(p => ({ id:p.id, name:p.name, isHost:p.id===room.hostId, cardCount:p.hand.length })),
    currentTurn: room.currentTurn, deckCount: room.deck.length, discardTop: room.discard.at(-1) || null,
    status: room.status, winner: room.winner || null
  };
}
function emitRoom(room) { io.to(room.code).emit("room:update", publicRoom(room)); }
function sendHand(socket, room) {
  const player = room.players.find(p => p.id === socket.id);
  if (player) socket.emit("hand:update", player.hand);
}
function roomFor(socket) {
  const room = [...rooms.values()].find(r => r.players.some(p => p.id===socket.id));
  if (!room) socket.emit("game:error","You are not in a room.");
  return room;
}
function nextPlayer(room) {
  const i = room.players.findIndex(p => p.id===room.currentTurn);
  room.currentTurn = room.players[(i+1)%room.players.length].id;
}
function broadcast(room, message) { room.status = message; emitRoom(room); }
function removePlayer(socket) {
  for (const [key, room] of rooms) {
    const index = room.players.findIndex(p => p.id===socket.id);
    if (index < 0) continue;
    room.players.splice(index,1);
    socket.leave(key);
    if (!room.players.length) { rooms.delete(key); return; }
    if (room.hostId===socket.id) room.hostId=room.players[0].id;
    if (room.phase==="playing") {
      room.phase="finished"; room.winner=null; room.status="A player left. This game has ended; start a new room.";
    }
    emitRoom(room); return;
  }
}
io.on("connection", socket => {
  socket.on("room:create", ({name}={}) => {
    let roomCode; do { roomCode=code(); } while(rooms.has(roomCode));
    const room={code:roomCode,phase:"lobby",hostId:socket.id,players:[{id:socket.id,name:cleanName(name),hand:[]}],deck:[],discard:[],currentTurn:null,status:"Waiting for friends to join."};
    rooms.set(roomCode,room); socket.join(roomCode); socket.emit("game:notice","Room created. Share the code with your friends."); emitRoom(room);
  });
  socket.on("room:join", ({name,code:roomCode}={}) => {
    const room=rooms.get(String(roomCode||"").toUpperCase());
    if (!room) return socket.emit("game:error","Room not found. Check the code.");
    if (room.phase!=="lobby") return socket.emit("game:error","This game has already started.");
    if (room.players.length>=6) return socket.emit("game:error","This room is full (maximum 6 players).");
    if (room.players.some(p=>p.name.toLowerCase()===cleanName(name).toLowerCase())) return socket.emit("game:error","That nickname is already in use in this room.");
    room.players.push({id:socket.id,name:cleanName(name),hand:[]}); socket.join(room.code);
    socket.emit("game:notice","You joined the room."); io.to(room.code).emit("game:notice",`${cleanName(name)} joined the room.`); emitRoom(room);
  });
  socket.on("room:leave",()=>removePlayer(socket));
  socket.on("game:start",()=>{
    const room=roomFor(socket); if(!room)return;
    if(socket.id!==room.hostId)return socket.emit("game:error","Only the room host can start the game.");
    if(room.phase!=="lobby")return socket.emit("game:error","The game has already started.");
    if(room.players.length<2)return socket.emit("game:error","At least two players are needed.");
    room.deck=shuffle(createDeck()); room.discard=[];
    for(const p of room.players){p.hand=room.deck.splice(0,13);}
    room.discard.push(room.deck.pop()); room.phase="playing"; room.currentTurn=room.players[0].id; room.status="Game started. Draw a card to begin your turn.";
    for(const p of room.players){const s=io.sockets.sockets.get(p.id);if(s)sendHand(s,room);}
    emitRoom(room);
  });
  socket.on("game:draw",({source}={})=>{
    const room=roomFor(socket);if(!room||room.phase!=="playing")return;
    if(room.currentTurn!==socket.id)return socket.emit("game:error","It is not your turn.");
    const p=room.players.find(x=>x.id===socket.id);
    if(p.hand.length!==13)return socket.emit("game:error","You must discard before drawing again.");
    let card;
    if(source==="open"){if(!room.discard.length)return socket.emit("game:error","The open pile is empty.");card=room.discard.pop();}
    else {if(!room.deck.length){if(room.discard.length<=1)return socket.emit("game:error","No cards remain to draw.");const top=room.discard.pop();room.deck=shuffle(room.discard);room.discard=[top];}card=room.deck.pop();}
    p.hand.push(card);sendHand(socket,room);broadcast(room,`${p.name} drew a card.`);
  });
  socket.on("game:discard",({cardId}={})=>{
    const room=roomFor(socket);if(!room||room.phase!=="playing")return;
    if(room.currentTurn!==socket.id)return socket.emit("game:error","It is not your turn.");
    const p=room.players.find(x=>x.id===socket.id);if(p.hand.length!==14)return socket.emit("game:error","Draw one card before discarding.");
    const i=p.hand.findIndex(c=>c.id===cardId);if(i<0)return socket.emit("game:error","That card is not in your hand.");
    const [card]=p.hand.splice(i,1);room.discard.push(card);nextPlayer(room);sendHand(socket,room);
    broadcast(room,`${p.name} discarded a card. ${room.players.find(x=>x.id===room.currentTurn).name}'s turn.`);
  });
  socket.on("game:declare",()=>{
    const room=roomFor(socket);if(!room||room.phase!=="playing")return;
    if(room.currentTurn!==socket.id)return socket.emit("game:error","You can declare only on your turn.");
    const p=room.players.find(x=>x.id===socket.id);
    if(p.hand.length!==13)return socket.emit("game:error","You must have exactly 13 cards to declare.");
    const result=validateDeclaration(p.hand);
    if(!result.valid)return socket.emit("game:error",result.reason);
    room.phase="finished";room.winner=p.name;room.status=`${p.name} declared a valid hand and won!`;emitRoom(room);
    io.to(room.code).emit("game:notice",`${p.name} wins!`);
  });
  socket.on("disconnect",()=>removePlayer(socket));
});
server.listen(PORT,()=>console.log(`Friend Rummy server listening on ${PORT}`));