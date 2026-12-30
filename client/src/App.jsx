import React, { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { Plus, Users, Copy, Play, LogOut, ArrowDownToLine, ArrowUpFromLine, Shuffle, Trophy, Wifi, WifiOff } from "lucide-react";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:3001";
const socket = io(SERVER_URL, { autoConnect: true, transports: ["websocket", "polling"] });

function Card({ card, selected, onClick, small=false, back=false }) {
  if (back) return <div className={`playing-card card-back ${small ? "small" : ""}`}><span>♠</span></div>;
  const red = card.suit === "♥" || card.suit === "♦" || card.suit === "JOKER";
  return <button className={`playing-card ${red ? "red" : "black"} ${selected ? "selected" : ""} ${small ? "small" : ""}`} onClick={onClick} title="Select card">
    <span className="corner">{card.rank}<br/>{card.suit}</span>
    <span className="card-center">{card.suit === "JOKER" ? "★" : card.suit}</span>
    <span className="corner bottom">{card.rank}<br/>{card.suit}</span>
  </button>;
}

export default function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [screen, setScreen] = useState("home");
  const [name, setName] = useState(localStorage.getItem("rummy-name") || "");
  const [roomCode, setRoomCode] = useState("");
  const [room, setRoom] = useState(null);
  const [hand, setHand] = useState([]);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("Create a room or join your friend's room.");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onRoom = data => { setRoom(data); setScreen(data.phase === "playing" ? "game" : "lobby"); };
    const onHand = cards => { setHand(cards); setSelected(null); };
    const onError = msg => { setNotice(msg); setBusy(false); };
    const onNotice = msg => { setNotice(msg); setBusy(false); };
    socket.on("connect", onConnect); socket.on("disconnect", onDisconnect);
    socket.on("room:update", onRoom); socket.on("hand:update", onHand);
    socket.on("game:error", onError); socket.on("game:notice", onNotice);
    return () => { socket.off("connect", onConnect); socket.off("disconnect", onDisconnect); socket.off("room:update", onRoom); socket.off("hand:update", onHand); socket.off("game:error", onError); socket.off("game:notice", onNotice); };
  }, []);

  const me = room?.players?.find(p => p.id === socket.id);
  const isHost = !!me?.isHost;
  const isMyTurn = room?.currentTurn === socket.id;
  const selectedCard = hand.find(c => c.id === selected);

  function validName() {
    const n = name.trim();
    if (!n) { setNotice("Enter your nickname first."); return false; }
    if (n.length > 18) { setNotice("Nickname must be 18 characters or fewer."); return false; }
    localStorage.setItem("rummy-name", n); return true;
  }
  function createRoom() { if (!validName()) return; socket.emit("room:create", { name: name.trim() }); setNotice("Creating your room…"); }
  function joinRoom() { if (!validName()) return; if (!/^[A-Z0-9]{5,6}$/i.test(roomCode.trim())) { setNotice("Enter a valid 5–6 character room code."); return; } socket.emit("room:join", { name: name.trim(), code: roomCode.trim().toUpperCase() }); setNotice("Joining room…"); }
  function startGame() { socket.emit("game:start"); }
  function draw(source) { if (!isMyTurn) return; socket.emit("game:draw", { source }); }
  function discard() { if (!selected) { setNotice("Select a card to discard."); return; } socket.emit("game:discard", { cardId: selected }); }
  function declare() { socket.emit("game:declare"); }
  function leave() { socket.emit("room:leave"); setRoom(null); setHand([]); setScreen("home"); setNotice("You left the room."); }
  function copyCode() { navigator.clipboard?.writeText(room.code).then(() => setNotice("Room code copied!")).catch(() => setNotice(`Room code: ${room.code}`)); }

  const sortedHand = useMemo(() => [...hand].sort((a,b) => {
    const suits = {"♠":0,"♥":1,"♣":2,"♦":3,"JOKER":4};
    const ranks = {"A":1,"J":11,"Q":12,"K":13};
    return (suits[a.suit]-suits[b.suit]) || ((ranks[a.rank] || Number(a.rank))-(ranks[b.rank] || Number(b.rank)));
  }), [hand]);

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-mark">♥</div><div>FRIEND<span>RUMMY</span></div></div><div className={`connection ${connected ? "online" : "offline"}`}>{connected ? <Wifi size={15}/> : <WifiOff size={15}/>} {connected ? "Connected" : "Reconnecting"}</div></header>
    {screen === "home" && <main className="home">
      <section className="hero"><div className="eyebrow">♠ PRIVATE TABLES · FRIENDS ONLY</div><h1>Game night,<br/><em>your way.</em></h1><p>Bring your friends together for a classic game of 13-card Rummy. Create a private table and share the code.</p><div className="hero-chips"><span>13-card Indian Rummy</span><span>2–6 players</span><span>Live multiplayer</span></div></section>
      <section className="entry-card"><div className="card-heading"><span className="eyebrow">LET'S PLAY</span><h2>Take a seat.</h2><p>Choose a nickname to get started.</p></div>
        <label>YOUR NICKNAME</label><input value={name} onChange={e=>setName(e.target.value)} maxLength={18} placeholder="e.g. CardShark" onKeyDown={e=>e.key==="Enter"&&createRoom()}/>
        <button className="primary-btn" onClick={createRoom}><Plus size={18}/> Create a private room</button>
        <div className="or"><span/> OR <span/></div>
        <label>ROOM CODE</label><div className="join-row"><input value={roomCode} onChange={e=>setRoomCode(e.target.value.toUpperCase())} maxLength={6} placeholder="ENTER CODE"/><button onClick={joinRoom}>Join <ArrowUpFromLine size={16}/></button></div>
        <div className="notice">{notice}</div>
      </section>
      <div className="home-foot">A FRIENDLY TABLE. A LITTLE COMPETITION. A LOT OF FUN.</div>
    </main>}

    {screen === "lobby" && room && <main className="lobby">
      <div className="section-top"><div><div className="eyebrow">PRIVATE GAME ROOM</div><h1>Waiting room</h1><p>Invite your friends and get the table ready.</p></div><button className="ghost-btn" onClick={leave}><LogOut size={16}/> Leave</button></div>
      <div className="code-panel"><div><small>SHARE THIS ROOM CODE</small><strong>{room.code}</strong><span>Friends can enter this code to join.</span></div><button onClick={copyCode}><Copy size={17}/> Copy code</button></div>
      <div className="players-panel"><div className="panel-title"><Users size={18}/> Players <b>{room.players.length}/6</b></div><div className="player-grid">{room.players.map((p,i)=><div className="player-tile" key={p.id}><div className="avatar">{p.name.slice(0,1).toUpperCase()}</div><strong>{p.name} {p.id===socket.id?"(You)":""}</strong><span>{p.isHost?"ROOM HOST":"JOINED"}</span></div>)}{Array.from({length:Math.max(0,6-room.players.length)}).map((_,i)=><div className="player-tile empty" key={i}><div className="avatar">+</div><strong>Waiting for player</strong><span>SHARE THE CODE</span></div>)}</div></div>
      <div className="lobby-bottom"><div className="notice">{notice}</div>{isHost ? <button className="primary-btn" disabled={room.players.length<2} onClick={startGame}><Play size={18}/> Start game</button> : <div className="waiting"><span className="pulse"/> Waiting for the host to start…</div>}</div>
      <p className="fineprint">At least 2 players are required. The host can start when everyone has joined.</p>
    </main>}

    {screen === "game" && room && <main className="game-page">
      <div className="game-head"><div><div className="eyebrow">ROOM {room.code}</div><h2>Rummy table</h2></div><div className="game-head-actions"><span className={`turn-pill ${isMyTurn?"your-turn":""}`}>{isMyTurn?"YOUR TURN":"OPPONENT'S TURN"}</span><button className="ghost-btn" onClick={leave}><LogOut size={15}/></button></div></div>
      <div className="felt">
        <div className="opponents">{room.players.filter(p=>p.id!==socket.id).map(p=><div className={`opponent ${room.currentTurn===p.id?"active":""}`} key={p.id}><div className="avatar">{p.name.slice(0,1).toUpperCase()}</div><strong>{p.name}</strong><span>{p.cardCount} cards</span>{room.currentTurn===p.id&&<i>PLAYING</i>}</div>)}</div>
        <div className="table-center"><div className="deck-area"><div className="pile"><button className="deck-stack" onClick={()=>draw("closed")} disabled={!isMyTurn || room.deckCount===0}><span>♠</span><small>{room.deckCount}</small></button><label>CLOSED DECK</label></div><div className="pile"><div className="discard-slot">{room.discardTop?<Card card={room.discardTop} small/>:<span className="empty-pile">—</span>}</div><label>OPEN PILE</label></div></div>
          <div className="draw-action"><button disabled={!isMyTurn || !room.discardTop} onClick={()=>draw("open")}><ArrowDownToLine size={15}/> Draw open card</button><span>{isMyTurn?"Draw one card to begin your turn":"Waiting for the active player"}</span></div>
        </div>
        <div className="table-status">{room.status || "Good luck and have fun!"}</div>
      </div>
      <section className="hand-section"><div className="hand-top"><div><div className="eyebrow">YOUR HAND</div><h3>{hand.length} cards</h3></div><div className="hand-actions"><button className="subtle-btn" onClick={()=>setHand(sortedHand)}><Shuffle size={15}/> Sort</button><button className="declare-btn" disabled={!isMyTurn || hand.length!==13} onClick={declare}><Trophy size={15}/> Declare</button></div></div>
        <div className="hand-cards">{hand.map(card=><Card key={card.id} card={card} selected={selected===card.id} onClick={()=>setSelected(selected===card.id?null:card.id)}/>)}</div>
        <div className="discard-bar"><div className="selection-info">{selectedCard?<>Selected: <b>{selectedCard.rank} {selectedCard.suit}</b></>:"Select a card to discard"}</div><button className="discard-btn" disabled={!isMyTurn || !selected} onClick={discard}>Discard selected <ArrowUpFromLine size={16}/></button></div>
      </section>
      <div className="notice game-notice">{notice}</div>
      {room.winner && <div className="winner-banner">🏆 {room.winner} wins! <button onClick={leave}>Back to lobby</button></div>}
      <p className="fineprint">Draw one card, then discard one card. Declare is checked by the server.</p>
    </main>}
    <footer>FRIEND RUMMY <span>·</span> PLAY FAIR · HAVE FUN</footer>
  </div>;
}