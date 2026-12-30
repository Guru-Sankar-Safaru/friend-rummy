# Friend Rummy

A starter multiplayer Indian 13-card Rummy PWA. No real-money play.

## Requirements
- Node.js 20 or newer
- npm

## Run locally
1. Extract the ZIP.
2. Open a terminal in the `friend-rummy` folder.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open the Vite URL printed in the terminal (normally http://localhost:5173).

The server runs on port 3001. Local testing with multiple players:
- Open the site in multiple browser tabs, using different nicknames.
- Create a room in one tab and join with the room code in the others.
- The host starts the game when at least two players have joined.

## Make it available to friends over the internet
Localhost is only accessible on your computer. To let friends join from anywhere, deploy:
- `server/` as a Node web service (for example Render).
- `client/` as a static site (for example Vercel or Netlify).

Set the server environment variable `CLIENT_ORIGIN` to your deployed frontend URL.
Set the frontend environment variable `VITE_SERVER_URL` to your deployed server URL.
After changing environment variables, redeploy both services.

For a single-service deployment, build the client and configure the server to serve `client/dist` (additional server static hosting configuration is not included in this starter).

## Install as an app
After deploying the frontend with HTTPS, open it in Chrome on Android and choose:
Menu (⋮) -> Add to Home screen / Install app.
On desktop Chrome, use the install icon in the address bar when available.

## Important limitations
- Rooms and games are held in server memory. Restarting/redeploying the server clears them.
- This is a starter implementation, not a hardened production game. Add persistent storage, rate limits, reconnect handling, monitoring and security review before public use.
- The server is authoritative for turns and card ownership. Never trust client-submitted hands.
- Rummy rules differ by region/table. This starter uses two standard decks plus jokers and a basic declaration validator; review the rules with your group before relying on scores.
- No betting, deposits or cash prizes are included.
